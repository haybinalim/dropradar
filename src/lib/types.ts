export type DropCategory = "llm" | "media" | "tool" | "hackathon" | "other";

export const CATEGORY_LABELS: Record<DropCategory, string> = {
  llm: "LLM credits",
  media: "Image & video",
  tool: "Tools & APIs",
  hackathon: "Hackathons",
  other: "Other",
};

export interface Drop {
  _id: string;
  title: string;
  product: string;
  amount: string;
  conditions: string;
  cardRequired: boolean;
  cardKnown: boolean;
  category?: DropCategory;
  deadline?: number;
  officialUrl: string;
  sourceUrl?: string;
  status: "live" | "expired" | "pending";
  origin: "seed" | "firecrawl" | "manual";
  createdAt: number;
  verifiedAt: number;
  worksVotes: number;
  expiredVotes: number;
}

export type VerifyResult =
  | { status: "added"; id?: string }
  | { status: "duplicate"; message: string }
  | { status: "error"; message: string };

export interface ManualDropInput {
  title: string;
  product: string;
  amount: string;
  conditions: string;
  cardRequired: boolean;
  cardKnown: boolean;
  category?: DropCategory;
  deadline?: number;
  officialUrl: string;
  sourceUrl?: string;
}
