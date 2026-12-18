import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { normalizeUrl } from "./normalize";
import { SEED_DROPS } from "./seedData";

const categoryValidator = v.union(
  v.literal("llm"),
  v.literal("media"),
  v.literal("tool"),
  v.literal("hackathon"),
  v.literal("other"),
);

const dropFields = {
  title: v.string(),
  product: v.string(),
  amount: v.string(),
  conditions: v.string(),
  cardRequired: v.boolean(),
  cardKnown: v.boolean(),
  category: v.optional(categoryValidator),
  deadline: v.optional(v.number()),
  officialUrl: v.string(),
  sourceUrl: v.optional(v.string()),
};

/** Live feed: all drops with community vote counts, newest verification first. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const drops = await ctx.db.query("drops").collect();
    const votes = await ctx.db.query("votes").collect();
    const counts = new Map<string, { works: number; expired: number }>();
    for (const vote of votes) {
      const entry = counts.get(vote.dropId) ?? { works: 0, expired: 0 };
      entry[vote.kind as "works" | "expired"] += 1;
      counts.set(vote.dropId, entry);
    }
    return drops
      .map((drop) => ({
        ...drop,
        worksVotes: counts.get(drop._id)?.works ?? 0,
        expiredVotes: counts.get(drop._id)?.expired ?? 0,
      }))
      .sort((a, b) => b.verifiedAt - a.verifiedAt);
  },
});

export const vote = mutation({
  args: {
    dropId: v.id("drops"),
    kind: v.union(v.literal("works"), v.literal("expired")),
    voterKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const drop = await ctx.db.get(args.dropId);
    if (!drop) throw new Error("Drop not found");
    if (args.voterKey) {
      const mine = await ctx.db
        .query("votes")
        .withIndex("by_voter", (q) => q.eq("voterKey", args.voterKey))
        .collect();
      // One vote per drop per browser, and a simple hourly rate cap.
      if (mine.some((entry) => entry.dropId === args.dropId)) {
        return { ok: false as const, reason: "already-voted" as const };
      }
      const hourAgo = Date.now() - 60 * 60 * 1000;
      if (mine.filter((entry) => entry.createdAt > hourAgo).length >= 30) {
        return { ok: false as const, reason: "rate-limited" as const };
      }
    }
    await ctx.db.insert("votes", {
      dropId: args.dropId,
      kind: args.kind,
      ...(args.voterKey ? { voterKey: args.voterKey } : {}),
      createdAt: Date.now(),
    });
    return { ok: true as const };
  },
});

/**
 * Manual entry fallback. Returns a duplicate result instead of throwing so
 * the UI can show a friendly warning with the existing card's title.
 */
export const addManual = mutation({
  args: dropFields,
  handler: async (ctx, args) => {
    const normalizedUrl = normalizeUrl(args.officialUrl);
    if (!normalizedUrl) {
      return { status: "error" as const, message: "That official URL does not look valid." };
    }
    const existing = await ctx.db
      .query("drops")
      .withIndex("by_normalizedUrl", (q) => q.eq("normalizedUrl", normalizedUrl))
      .first();
    if (existing) {
      return {
        status: "duplicate" as const,
        message: `Already on the radar: "${existing.title}" (${existing.product}).`,
      };
    }
    const now = Date.now();
    const id = await ctx.db.insert("drops", {
      ...args,
      normalizedUrl,
      status: "live",
      origin: "manual",
      createdAt: now,
      verifiedAt: now,
    });
    return { status: "added" as const, id };
  },
});

/** Idempotent seed: safe to run repeatedly, only inserts missing offers. */
export const seed = mutation({
  args: {},
  handler: async (ctx) => {
    let inserted = 0;
    let skipped = 0;
    for (const seed of SEED_DROPS) {
      const normalizedUrl = normalizeUrl(seed.officialUrl);
      if (!normalizedUrl) {
        skipped += 1;
        continue;
      }
      const existing = await ctx.db
        .query("drops")
        .withIndex("by_normalizedUrl", (q) => q.eq("normalizedUrl", normalizedUrl))
        .first();
      if (existing) {
        skipped += 1;
        continue;
      }
      const now = Date.now();
      await ctx.db.insert("drops", {
        ...seed,
        normalizedUrl,
        status: "live",
        origin: "seed",
        createdAt: now,
        verifiedAt: now,
      });
      inserted += 1;
    }
    return { inserted, skipped };
  },
});

export const findByNormalizedUrl = internalQuery({
  args: { normalizedUrl: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("drops")
      .withIndex("by_normalizedUrl", (q) => q.eq("normalizedUrl", args.normalizedUrl))
      .first();
  },
});

export const insertVerified = internalMutation({
  args: dropFields,
  handler: async (ctx, args) => {
    const normalizedUrl = normalizeUrl(args.officialUrl);
    if (!normalizedUrl) {
      return { status: "error" as const, message: "Invalid official URL." };
    }
    const existing = await ctx.db
      .query("drops")
      .withIndex("by_normalizedUrl", (q) => q.eq("normalizedUrl", normalizedUrl))
      .first();
    if (existing) {
      return {
        status: "duplicate" as const,
        message: `Already on the radar: "${existing.title}" (${existing.product}).`,
      };
    }
    const now = Date.now();
    const id = await ctx.db.insert("drops", {
      ...args,
      normalizedUrl,
      status: "live",
      origin: "firecrawl",
      createdAt: now,
      verifiedAt: now,
    });
    return { status: "added" as const, id };
  },
});

/** One-off backfill: assign categories to cards created before categories existed. */
export const backfillCategories = internalMutation({
  args: {},
  handler: async (ctx) => {
    const byProduct: Record<string, "llm" | "media" | "tool" | "hackathon" | "other"> = {
      "Xmax AI": "media",
      "CodeRouter / TokenWatt": "llm",
      Novagentum: "tool",
      "MuseVideo2.tv": "media",
      "HitPaw Edimakor": "media",
      "Convex BUILD BREAK": "hackathon",
      Hookbird: "media",
      "Creame AI": "media",
      "Kindred Voice AI": "tool",
    };
    let updated = 0;
    for (const drop of await ctx.db.query("drops").collect()) {
      if (drop.category) continue;
      await ctx.db.patch(drop._id, { category: byProduct[drop.product] ?? "other" });
      updated += 1;
    }
    return { updated };
  },
});
