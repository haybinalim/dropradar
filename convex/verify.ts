import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { normalizeUrl } from "./normalize";

/**
 * Verify-a-drop pipeline (production path):
 *   URL -> Firecrawl scrape with JSON extraction -> duplicate check -> publish.
 *
 * The Firecrawl key lives in the Convex deployment environment
 * (FIRECRAWL_API_KEY), never in the frontend bundle. Every failure mode
 * returns a structured result so the UI can fall back to manual entry.
 */

const EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    hasOffer: {
      type: "boolean",
      description:
        "True only if the page actually describes a free-credit, free-trial or promotional offer a visitor can claim. False for changelogs, pricing pages without a promo, blog posts, or pages with no claimable offer.",
    },
    title: {
      type: "string",
      description: "Short headline of the free-credit / promo offer, e.g. '600 free credits for new accounts'.",
    },
    product: { type: "string", description: "Product or company name offering the credits." },
    amount: {
      type: "string",
      description: "What you get, e.g. '600 credits', '$20 credit', '1,000 credits / month'.",
    },
    conditions: {
      type: "string",
      description:
        "Conditions in 1-3 sentences: who is eligible, promo code if any, limits, renewal. Only facts stated on the page.",
    },
    cardRequired: {
      type: "boolean",
      description: "True only if the page explicitly says a payment card is required to claim.",
    },
    cardKnown: {
      type: "boolean",
      description: "True if the page states the card requirement either way (required or not required).",
    },
    category: {
      type: "string",
      enum: ["llm", "media", "tool", "hackathon", "other"],
      description:
        "Offer category: llm = LLM/model API credits, media = image/video/audio generation, tool = other tools and APIs, hackathon = hackathons and competitions, other = anything else.",
    },
    deadline: {
      type: ["string", "null"],
      description: "Offer end date as ISO 8601 if stated on the page, otherwise null.",
    },
  },
  required: ["hasOffer", "title", "product", "amount", "conditions", "cardRequired", "cardKnown", "category", "deadline"],
} as const;

interface ExtractedDrop {
  hasOffer: boolean;
  title: string;
  product: string;
  amount: string;
  conditions: string;
  cardRequired: boolean;
  cardKnown: boolean;
  category: "llm" | "media" | "tool" | "hackathon" | "other";
  deadline: string | null;
}

function isExtractedDrop(value: unknown): value is ExtractedDrop {
  if (typeof value !== "object" || value === null) return false;
  const d = value as Record<string, unknown>;
  return (
    typeof d.hasOffer === "boolean" &&
    typeof d.title === "string" &&
    typeof d.product === "string" &&
    typeof d.amount === "string" &&
    typeof d.conditions === "string" &&
    typeof d.cardRequired === "boolean" &&
    typeof d.cardKnown === "boolean" &&
    (d.category === "llm" || d.category === "media" || d.category === "tool" || d.category === "hackathon" || d.category === "other") &&
    (typeof d.deadline === "string" || d.deadline === null)
  );
}

export const verifyDrop = action({
  args: { url: v.string() },
  handler: async (
    ctx,
    args,
  ): Promise<
    | { status: "error"; message: string }
    | { status: "duplicate"; message: string }
    | { status: "added"; id: string }
  > => {
    const normalizedUrl = normalizeUrl(args.url);
    if (!normalizedUrl) {
      return {
        status: "error" as const,
        message: "That does not look like a valid URL. Paste the official offer page link.",
      };
    }

    // Duplicate check first: never spend a Firecrawl credit on a known drop.
    const existing = await ctx.runQuery(internal.drops.findByNormalizedUrl, { normalizedUrl });
    if (existing) {
      return {
        status: "duplicate" as const,
        message: `Already on the radar: "${existing.title}" (${existing.product}).`,
      };
    }

    const apiKey = (globalThis as { process?: { env: Record<string, string | undefined> } })
      .process?.env.FIRECRAWL_API_KEY;
    if (!apiKey) {
      return {
        status: "error" as const,
        message:
          "Automatic verification is not configured yet (missing Firecrawl key). Add the drop manually below.",
      };
    }

    let extracted: unknown;
    try {
      const response = await fetch("https://api.firecrawl.dev/v2/scrape", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          url: args.url,
          onlyMainContent: true,
          formats: [
            {
              type: "json",
              schema: EXTRACTION_SCHEMA,
              prompt:
                "Extract the free-credit or promotional offer described on this page. " +
                "Only use facts stated on the page; do not invent amounts, deadlines or conditions. " +
                "Set hasOffer to false if the page describes no claimable free-credit/promo offer.",
            },
          ],
        }),
      });
      if (!response.ok) {
        return {
          status: "error" as const,
          message: `Firecrawl could not read that page (HTTP ${response.status}). Add the drop manually below.`,
        };
      }
      const payload = (await response.json()) as {
        data?: { json?: unknown; extract?: unknown };
      };
      extracted = payload.data?.json ?? payload.data?.extract;
    } catch {
      return {
        status: "error" as const,
        message: "Could not reach Firecrawl to verify that page. Add the drop manually below.",
      };
    }

    if (!isExtractedDrop(extracted)) {
      return {
        status: "error" as const,
        message: "No clear free-credit offer could be extracted from that page. Add it manually below.",
      };
    }

    const amountLooksEmpty = /^(n\/a|none|no offer|not stated|unknown|-)$/i.test(
      extracted.amount.trim(),
    );
    if (!extracted.hasOffer || amountLooksEmpty) {
      return {
        status: "error" as const,
        message:
          "That page does not describe a claimable free-credit offer, so nothing was added. Paste the official offer page, or add the drop manually below.",
      };
    }

    const deadlineMs = extracted.deadline ? Date.parse(extracted.deadline) : NaN;

    return await ctx.runMutation(internal.drops.insertVerified, {
      title: extracted.title,
      product: extracted.product,
      amount: extracted.amount,
      conditions: extracted.conditions,
      cardRequired: extracted.cardRequired,
      cardKnown: extracted.cardKnown,
      category: extracted.category,
      ...(Number.isFinite(deadlineMs) ? { deadline: deadlineMs } : {}),
      officialUrl: args.url,
    });
  },
});
