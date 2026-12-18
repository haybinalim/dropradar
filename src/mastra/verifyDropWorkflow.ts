import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { extractedDropSchema, extractDropFromUrl } from "../lib/firecrawl";
import { normalizeUrl } from "../../convex/normalize";

/**
 * DropRadar verification pipeline as a Mastra workflow:
 *
 *   scrape (Firecrawl JSON extraction)
 *     -> validate (Zod schema)
 *     -> dedup (normalized official URL against the known archive)
 *     -> publish (emit the drop record ready for the Convex mutation)
 *
 * The live site runs the same pipeline inside a Convex action
 * (convex/verify.ts) so the Firecrawl key stays server-side; this workflow
 * is the runnable, inspectable definition of the pipeline and can be driven
 * from the Mastra playground / a worker with FIRECRAWL_API_KEY set.
 */

const workflowInput = z.object({
  url: z.string().url(),
  /** Official URLs already on the radar, for the duplicate check. */
  existingUrls: z.array(z.string()).default([]),
});

const scrapedSchema = z.object({
  url: z.string(),
  existingUrls: z.array(z.string()),
  extracted: z.unknown(),
});

const validatedSchema = z.object({
  url: z.string(),
  existingUrls: z.array(z.string()),
  drop: extractedDropSchema,
});

const dedupedSchema = validatedSchema.extend({
  normalizedUrl: z.string(),
  duplicate: z.boolean(),
});

const publishOutput = z.object({
  status: z.enum(["ready-to-publish", "duplicate"]),
  normalizedUrl: z.string(),
  drop: z.object({
    title: z.string(),
    product: z.string(),
    amount: z.string(),
    conditions: z.string(),
    cardRequired: z.boolean(),
    cardKnown: z.boolean(),
    category: z.enum(["llm", "media", "tool", "hackathon", "other"]),
    deadline: z.number().optional(),
    officialUrl: z.string(),
  }),
});

const scrapeStep = createStep({
  id: "scrape",
  description: "Fetch the official offer page and extract structured fields with Firecrawl.",
  inputSchema: workflowInput,
  outputSchema: scrapedSchema,
  execute: async ({ inputData }) => {
    const apiKey = (globalThis as { process?: { env: Record<string, string | undefined> } })
      .process?.env.FIRECRAWL_API_KEY;
    if (!apiKey) {
      throw new Error("FIRECRAWL_API_KEY is not set; cannot run the scrape step.");
    }
    const extracted = await extractDropFromUrl(inputData.url, apiKey);
    return { url: inputData.url, existingUrls: inputData.existingUrls, extracted };
  },
});

const validateStep = createStep({
  id: "validate",
  description: "Validate the extraction against the Zod drop schema; reject anything malformed.",
  inputSchema: scrapedSchema,
  outputSchema: validatedSchema,
  execute: async ({ inputData }) => {
    const drop = extractedDropSchema.parse(inputData.extracted);
    return { url: inputData.url, existingUrls: inputData.existingUrls, drop };
  },
});

const dedupStep = createStep({
  id: "dedup",
  description: "Normalize the official URL and check it against the known archive.",
  inputSchema: validatedSchema,
  outputSchema: dedupedSchema,
  execute: async ({ inputData }) => {
    const normalizedUrl = normalizeUrl(inputData.url);
    if (!normalizedUrl) {
      throw new Error(`Not a valid http(s) URL: ${inputData.url}`);
    }
    const known = new Set(
      inputData.existingUrls
        .map((u) => normalizeUrl(u))
        .filter((u): u is string => u !== null),
    );
    return { ...inputData, normalizedUrl, duplicate: known.has(normalizedUrl) };
  },
});

const publishStep = createStep({
  id: "publish",
  description:
    "Emit the drop record for the Convex insertVerified mutation, or flag it as a duplicate.",
  inputSchema: dedupedSchema,
  outputSchema: publishOutput,
  execute: async ({ inputData }) => {
    const deadlineMs = inputData.drop.deadline ? Date.parse(inputData.drop.deadline) : NaN;
    return {
      status: inputData.duplicate ? ("duplicate" as const) : ("ready-to-publish" as const),
      normalizedUrl: inputData.normalizedUrl,
      drop: {
        title: inputData.drop.title,
        product: inputData.drop.product,
        amount: inputData.drop.amount,
        conditions: inputData.drop.conditions,
        cardRequired: inputData.drop.cardRequired,
        cardKnown: inputData.drop.cardKnown,
        category: inputData.drop.category,
        ...(Number.isFinite(deadlineMs) ? { deadline: deadlineMs } : {}),
        officialUrl: inputData.url,
      },
    };
  },
});

export const verifyDropWorkflow = createWorkflow({
  id: "verify-drop",
  description:
    "Verify a free-credit offer URL: Firecrawl scrape -> Zod validate -> dedup -> publish.",
  inputSchema: workflowInput,
  outputSchema: publishOutput,
})
  .then(scrapeStep)
  .then(validateStep)
  .then(dedupStep)
  .then(publishStep)
  .commit();
