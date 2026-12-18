# DropRadar

**Free AI credits, verified before they expire.**

DropRadar is a live feed of free AI credit drops. Paste an official offer
page and the pipeline extracts the amount, conditions and deadline, checks
the offer against the archive for duplicates, and publishes it to the feed —
where the community keeps every drop honest with “still works / expired”
votes and deadline countdowns.

Built for **BUILD BREAK Week 1** (Convex + partners), 18–20 Dec 2026.
The app is new: it was started on 18 Dec 2026 for this hackathon.

**Live:** https://dropradar-lemon.vercel.app

![DropRadar demo](public/demo.gif)

## Partner usage

- **Convex** — the realtime backend. `drops` and `votes` tables
  (`convex/schema.ts`), live feed query with vote counts, vote / manual-add /
  idempotent seed mutations (`convex/drops.ts`), and the `verifyDrop` action
  (`convex/verify.ts`) that runs the verification pipeline server-side so the
  Firecrawl key never reaches the browser.
- **Firecrawl** — official-page extraction. The `verifyDrop` action calls the
  Firecrawl scrape API with a JSON extraction schema (title, product, amount,
  conditions, card requirement, deadline). Duplicates are rejected *before*
  scraping, so no credit is spent on a known drop. Any failure (missing key,
  blocked page, unparseable offer) returns a structured error and the UI
  falls back to manual entry.
- **Mastra** — the pipeline as a typed workflow
  (`src/mastra/verifyDropWorkflow.ts`):
  `scrape → Zod-validate → dedup → publish`, registered in
  `src/mastra/index.ts`. It mirrors the Convex action and can be driven from
  a worker or the Mastra playground with `FIRECRAWL_API_KEY` set.
- **Sentry** — frontend error monitoring (`src/main.tsx`), enabled when
  `VITE_SENTRY_DSN` is set in the deploy environment.

Drops carry a category (LLM credits / Image & video / Tools & APIs /
Hackathons / Other) extracted by the pipeline and filterable in the feed;
offers whose deadline has passed move to an archived section at the bottom.

Seed cards were verified against their official pages during the 17–18 Dec
2026 promo scans. Card requirements are only claimed when the official page
states them — otherwise the card says “Card: not stated”.

## Run locally

```bash
npm install
npm run dev          # demo mode: verified seed feed, local votes
```

Demo mode (no `VITE_CONVEX_URL`) renders the seed feed so the app is never a
blank page. To switch on the live feed:

```bash
npx convex dev       # link/create the Convex deployment, writes .env.local
                     # and regenerates convex/_generated with real types
```

Then, in the Convex dashboard (Settings → Environment Variables) add:

```
FIRECRAWL_API_KEY=<your Firecrawl key>
```

Seed the live feed once (idempotent — safe to re-run):

```bash
npx convex run drops:seed
```

## Build

```bash
npm run build        # tsc --noEmit && vite build
```

## Layout

```
convex/            schema, queries/mutations, verifyDrop action, seed data
src/App.tsx        live + demo app shells, feed, cards, verify panel
src/lib/           shared types, Firecrawl extraction helper (Zod schema)
src/mastra/        Mastra workflow definition of the verification pipeline
hackathon.md       BUILD BREAK build log
```
