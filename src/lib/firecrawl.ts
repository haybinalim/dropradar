import { z } from "zod";

/**
 * Structured shape Firecrawl extracts from an official offer page.
 * The same schema is sent to Firecrawl as JSON Schema (via z.toJSONSchema)
 * and used to validate what comes back — in the Mastra workflow and in tests.
 * The Convex action carries an equivalent inline schema because Convex
 * bundles only the convex/ directory.
 */
export const extractedDropSchema = z.object({
  hasOffer: z
    .boolean()
    .describe(
      "True only if the page actually describes a claimable free-credit, free-trial or promotional offer. False for changelogs, plain pricing pages, or pages with no claimable offer.",
    ),
  title: z.string().min(1).describe("Short headline of the free-credit / promo offer."),
  product: z.string().min(1).describe("Product or company name offering the credits."),
  amount: z.string().min(1).describe("What you get, e.g. '600 credits' or '1,000 credits / month'."),
  conditions: z
    .string()
    .min(1)
    .describe("Conditions in 1-3 sentences. Only facts stated on the page."),
  cardRequired: z
    .boolean()
    .describe("True only if the page explicitly says a payment card is required to claim."),
  cardKnown: z
    .boolean()
    .describe("True if the page states the card requirement either way."),
  category: z
    .enum(["llm", "media", "tool", "hackathon", "other"])
    .describe(
      "Offer category: llm = LLM/model API credits, media = image/video/audio generation, tool = other tools and APIs, hackathon = hackathons and competitions, other = anything else.",
    ),
  deadline: z
    .string()
    .nullable()
    .describe("Offer end date as ISO 8601 if stated on the page, otherwise null."),
});

export type ExtractedDrop = z.infer<typeof extractedDropSchema>;

const EXTRACTION_PROMPT =
  "Extract the free-credit or promotional offer described on this page. " +
  "Only use facts stated on the page; do not invent amounts, deadlines or conditions. " +
  "Set hasOffer to false if the page describes no claimable free-credit/promo offer.";

/**
 * Scrape one official offer page with Firecrawl's JSON extraction.
 * Throws with a human-readable message on any failure; callers decide
 * how to surface it. The API key is passed in, never read from the bundle.
 */
export async function extractDropFromUrl(url: string, apiKey: string): Promise<ExtractedDrop> {
  const response = await fetch("https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      url,
      onlyMainContent: true,
      formats: [
        {
          type: "json",
          schema: z.toJSONSchema(extractedDropSchema),
          prompt: EXTRACTION_PROMPT,
        },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error(`Firecrawl could not read that page (HTTP ${response.status}).`);
  }
  const payload = (await response.json()) as {
    data?: { json?: unknown; extract?: unknown };
  };
  const raw = payload.data?.json ?? payload.data?.extract;
  const parsed = extractedDropSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("No clear free-credit offer could be extracted from that page.");
  }
  if (!parsed.data.hasOffer || /^(n\/a|none|no offer|not stated|unknown|-)$/i.test(parsed.data.amount.trim())) {
    throw new Error("That page does not describe a claimable free-credit offer.");
  }
  return parsed.data;
}
