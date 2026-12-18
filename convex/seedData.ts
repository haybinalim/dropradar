/**
 * Seed offers for DropRadar.
 *
 * Every entry was verified against the official page during the 17-18 Dec 2026
 * promo scans (see the scan reports); officialUrl is the exact page that was
 * checked, sourceUrl is where the offer was first spotted. Nothing here is
 * invented: amounts, deadlines and card requirements come from those reports.
 * cardKnown=false means the official page did not state a card requirement,
 * so the UI shows "Card: not stated" instead of claiming "no card".
 */
export type DropCategory = "llm" | "media" | "tool" | "hackathon" | "other";

export interface SeedDrop {
  title: string;
  product: string;
  amount: string;
  conditions: string;
  cardRequired: boolean;
  cardKnown: boolean;
  category: DropCategory;
  deadline?: number; // epoch ms
  officialUrl: string;
  sourceUrl?: string;
}

export const SEED_DROPS: SeedDrop[] = [
  {
    title: "600 free credits for new accounts",
    product: "Xmax AI",
    category: "media",
    amount: "600 credits",
    conditions:
      "Evaluation credits for new accounts on the real-time interactive AI video API (X2.2). Confirmed in the official FAQ; no end date stated. Card requirement not stated on the official page.",
    cardRequired: false,
    cardKnown: false,
    officialUrl: "https://open-platform.xmax.ai/docs/resources/faq",
    sourceUrl: "https://x.com/ethan_walker_ai/status/2133773142447489263",
  },
  {
    title: "5 Qwen coding models free until Jan 6",
    product: "CodeRouter / TokenWatt",
    category: "llm",
    amount: "Free model calls",
    conditions:
      "Call the tokenwatt Qwen models by name from coding agents (Claude Code / Cursor / Cline) and pay $0 until 6 Jan 2027 00:00 UTC. 100 requests/day per account, one concurrent; smart routing does not pick these models, the model name is required. No promo code. Card requirement not stated on the official page.",
    cardRequired: false,
    cardKnown: false,
    deadline: Date.UTC(2027, 0, 6, 0, 0, 0),
    officialUrl: "https://www.coderouter.io/blog/free-open-models-qwen38-qwen36-pi-claude-code",
    sourceUrl: "https://that.promo/coderouter-qwen-coding-models-free",
  },
  {
    title: "1,000 free credits every month, no card",
    product: "Novagentum",
    category: "tool",
    amount: "1,000 credits / month",
    conditions:
      "Free account includes 1,000 monthly credits for Crawl / Scrape / Map (MCP + API). No card required, renews monthly, no end date stated.",
    cardRequired: false,
    cardKnown: true,
    officialUrl: "https://www.novagentum.ai/pricing",
    sourceUrl: "https://www.producthunt.com/products/novagentum",
  },
  {
    title: "40 free credits for new accounts",
    product: "MuseVideo2.tv",
    category: "media",
    amount: "40 credits",
    conditions:
      "Text/image/voice to 4-30s AI video with sound. No promo code, no end date stated; free credits carry no commercial licence and failed generations are refunded. Card requirement not stated on the official page.",
    cardRequired: false,
    cardKnown: false,
    officialUrl: "https://musevideo2.tv/",
    sourceUrl: "https://microlaunch.net/p/musevideo2",
  },
  {
    title: "60 free AI credits a day for sharing a video",
    product: "HitPaw Edimakor",
    category: "media",
    amount: "60 credits / day",
    conditions:
      "Publish a public New Year video made with Edimakor with the #EdimakorChristmas hashtag to claim 60 credits once a day (valid 30 days), until 11 Jan 2027 16:00 GMT+8. Card requirement not stated on the official page.",
    cardRequired: false,
    cardKnown: false,
    deadline: Date.UTC(2027, 0, 11, 8, 0, 0), // 16:00 GMT+8
    officialUrl: "https://edimakor.hitpaw.kr/sales-promotion.html",
    sourceUrl: "http://www.kfm.co.kr/news/2026121874849",
  },
  {
    title: "BUILD BREAK hackathon: $20k+ in prizes and partner credits",
    product: "Convex BUILD BREAK",
    category: "hackathon",
    amount: "$20,000+ prize pool",
    conditions:
      "Five-week virtual hackathon by Convex and 12 partners, open worldwide, solo or teams of two, 18+. A new prize box opens every Monday; credits are awarded as prizes, not as a participant code. Final submission 16 Jan 2027 04:00 Istanbul time. Free to enter, no card.",
    cardRequired: false,
    cardKnown: true,
    deadline: Date.UTC(2027, 0, 16, 1, 0, 0), // 04:00 Europe/Istanbul
    officialUrl: "https://buildbreak.sh/",
    sourceUrl: "https://luma.com/convex-h7da",
  },
];
