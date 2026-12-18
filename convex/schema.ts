import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  drops: defineTable({
    title: v.string(),
    product: v.string(),
    amount: v.string(),
    conditions: v.string(),
    cardRequired: v.boolean(),
    // false = the official page did not state a card requirement either way.
    cardKnown: v.boolean(),
    category: v.optional(
      v.union(
        v.literal("llm"),
        v.literal("media"),
        v.literal("tool"),
        v.literal("hackathon"),
        v.literal("other"),
      ),
    ),
    deadline: v.optional(v.number()), // epoch ms
    officialUrl: v.string(),
    normalizedUrl: v.string(),
    sourceUrl: v.optional(v.string()),
    status: v.union(v.literal("live"), v.literal("expired"), v.literal("pending")),
    origin: v.union(v.literal("seed"), v.literal("firecrawl"), v.literal("manual")),
    createdAt: v.number(),
    verifiedAt: v.number(),
  })
    .index("by_normalizedUrl", ["normalizedUrl"])
    .index("by_status", ["status"]),

  votes: defineTable({
    dropId: v.id("drops"),
    kind: v.union(v.literal("works"), v.literal("expired")),
    // Anonymous per-browser voter id (localStorage) for duplicate/rate checks.
    voterKey: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_drop", ["dropId"])
    .index("by_voter", ["voterKey", "createdAt"]),
});
