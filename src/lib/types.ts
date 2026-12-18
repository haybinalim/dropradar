export interface Drop {
  _id: string;
  title: string;
  product: string;
  amount: string;
  conditions: string;
  cardRequired: boolean;
  cardKnown: boolean;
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
  deadline?: number;
  officialUrl: string;
  sourceUrl?: string;
}
