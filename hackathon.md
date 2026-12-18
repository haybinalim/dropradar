# DropRadar — BUILD BREAK build log

## 18 Dec 2026

- Registered for BUILD BREAK on Luma and signed in at buildbreak.sh
  (Google, Kavanoz Ymir).
- Checked the Week 1 prize box and the gallery (17 projects; no free-credit
  tracker, education or voting app yet). Chose **DropRadar**: a live,
  community-verified feed of free AI credit drops — it productizes the
  promo-scanning work I already do three times a day, as a brand-new app
  (per the “your app has to be new” rule, no pre-14-Dec code is reused).
- Verified the risk points before building: Firecrawl free tier is
  1,000 credits/month with no card, JSON extraction is ~5 credits/page, so
  extraction needs no separate LLM API key. Convex free tier covers the
  realtime feed and votes.
- Built the skeleton:
  - Convex schema (`drops`, `votes`) with normalized-URL duplicate index.
  - Live feed query with vote counts, vote mutation, manual-add mutation
    with duplicate check, idempotent seed mutation.
  - `verifyDrop` Convex action: duplicate check first, then Firecrawl scrape
    with JSON extraction schema, then publish; structured errors fall back
    to manual entry. Key read from the Convex environment only.
  - Mastra workflow (`scrape → Zod-validate → dedup → publish`) mirroring
    the pipeline, using the installed @mastra/core 1.91 APIs.
  - React/Vite frontend: dark radar theme, verify panel, manual-entry
    fallback, live cards with countdowns and works/expired votes, filters
    (all / closing soon / no card), search. Renders the verified seed feed
    in demo mode when `VITE_CONVEX_URL` is unset, so an early deploy works
    before Convex linking.
  - Seed data: 6 offers verified against official pages in the 17–18 Dec
    promo scans (Xmax AI, CodeRouter/TokenWatt, Novagentum, MuseVideo2.tv,
    HitPaw Edimakor, BUILD BREAK itself). Card requirements are only
    claimed where the official page states them.
- Next: link the Convex deployment, add the Firecrawl key to the Convex
  environment, seed the live feed, deploy, test the demo URL end-to-end,
  share on X tagging @convex and partners, submit before the Week 1
  deadline (20 Dec 23:59 PT).
- Later the same day: Convex production deployment linked and seeded with
  the 6 verified drops, Firecrawl key placed in the Convex environment
  (dev + prod), verify pipeline tested live — duplicate URLs are rejected
  before spending a scrape credit, and pages with no claimable offer are
  refused instead of published. Deployed to Vercel:
  https://dropradar-lemon.vercel.app
- Same evening: 3 fresh drops added through the live pipeline (Hookbird
  300 credits, Creame AI 15 credits, Kindred Voice free start — all
  confirmed no-card on their official pages), vote duplicate + hourly
  rate-limit guard, Open Graph/Twitter card image, Sentry error
  monitoring wired behind `VITE_SENTRY_DSN`.
- Later: category filter (pipeline extracts the category, manual entry
  picks it, existing cards backfilled) and an archived section for
  drops whose deadline has passed; stats count live drops only.
