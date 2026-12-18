import { useEffect, useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { SEED_DROPS } from "../convex/seedData";
import { normalizeUrl } from "../convex/normalize";
import { CATEGORY_LABELS, type Drop, type DropCategory, type ManualDropInput, type VerifyResult } from "./lib/types";

const CLOSING_SOON_MS = 30 * 24 * 60 * 60 * 1000;
const URGENT_MS = 72 * 60 * 60 * 1000;

type Filter = "all" | "closing" | "nocard";
type Notice = { kind: "success" | "warn" | "error" | "info"; text: string } | null;

interface Handlers {
  verify: (url: string) => Promise<VerifyResult>;
  addManual: (input: ManualDropInput) => Promise<VerifyResult>;
  vote: (dropId: string, kind: "works" | "expired") => Promise<void>;
}

/** Anonymous per-browser voter id, used server-side for duplicate/rate checks. */
function voterKey(): string {
  const KEY = "dropradar-voter";
  let value = localStorage.getItem(KEY);
  if (!value) {
    value = crypto.randomUUID();
    localStorage.setItem(KEY, value);
  }
  return value;
}

/* ------------------------------- live mode ------------------------------- */

export function LiveApp() {
  const drops = useQuery(api.drops.list) as Drop[] | undefined;
  const verifyAction = useAction(api.verify.verifyDrop);
  const addManualMutation = useMutation(api.drops.addManual);
  const voteMutation = useMutation(api.drops.vote);

  const handlers: Handlers = {
    verify: (url) => verifyAction({ url }),
    addManual: (input) => addManualMutation(input),
    vote: async (dropId, kind) => {
      await voteMutation({ dropId: dropId as Id<"drops">, kind, voterKey: voterKey() });
    },
  };

  return <Shell drops={drops} handlers={handlers} demo={false} />;
}

/* ------------------------------- demo mode ------------------------------- */
/* Rendered when VITE_CONVEX_URL is unset, so an early deploy still shows the
 * real seed feed instead of a blank page. Votes/manual adds are local only. */

function demoDrops(): Drop[] {
  const now = Date.now();
  return SEED_DROPS.map((seed, i) => ({
    _id: `demo-${i}`,
    ...seed,
    status: "live" as const,
    origin: "seed" as const,
    createdAt: now,
    verifiedAt: now,
    worksVotes: 0,
    expiredVotes: 0,
  }));
}

export function DemoApp() {
  const [drops, setDrops] = useState<Drop[]>(demoDrops);

  const handlers: Handlers = {
    verify: async () => ({
      status: "error",
      message:
        "Demo mode: automatic verification needs the Convex deployment linked. Add the drop manually below — it will appear in the feed.",
    }),
    addManual: async (input) => {
      const normalized = normalizeUrl(input.officialUrl);
      if (!normalized) return { status: "error", message: "That official URL does not look valid." };
      const existing = drops.find((d) => normalizeUrl(d.officialUrl) === normalized);
      if (existing) {
        return {
          status: "duplicate",
          message: `Already on the radar: "${existing.title}" (${existing.product}).`,
        };
      }
      const now = Date.now();
      setDrops((prev) => [
        {
          _id: `demo-${now}`,
          ...input,
          status: "live",
          origin: "manual",
          createdAt: now,
          verifiedAt: now,
          worksVotes: 0,
          expiredVotes: 0,
        },
        ...prev,
      ]);
      return { status: "added" };
    },
    vote: async (dropId, kind) => {
      setDrops((prev) =>
        prev.map((d) =>
          d._id === dropId
            ? {
                ...d,
                worksVotes: d.worksVotes + (kind === "works" ? 1 : 0),
                expiredVotes: d.expiredVotes + (kind === "expired" ? 1 : 0),
              }
            : d,
        ),
      );
    },
  };

  return <Shell drops={drops} handlers={handlers} demo />;
}

/* --------------------------------- shell --------------------------------- */

function Shell({
  drops,
  handlers,
  demo,
}: {
  drops: Drop[] | undefined;
  handlers: Handlers;
  demo: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [category, setCategory] = useState<DropCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const live = useMemo(
    () => (drops ?? []).filter((d) => !(d.deadline && d.deadline <= now)),
    [drops, now],
  );
  const archived = useMemo(
    () => (drops ?? []).filter((d) => d.deadline && d.deadline <= now),
    [drops, now],
  );

  const visible = useMemo(() => {
    return live.filter((d) => {
      if (category !== "all" && (d.category ?? "other") !== category) return false;
      if (filter === "closing" && !(d.deadline && d.deadline > now && d.deadline - now <= CLOSING_SOON_MS))
        return false;
      if (filter === "nocard" && !(d.cardKnown && !d.cardRequired)) return false;
      if (search) {
        const hay = `${d.title} ${d.product} ${d.amount} ${d.conditions}`.toLowerCase();
        if (!hay.includes(search.toLowerCase())) return false;
      }
      return true;
    });
  }, [live, filter, category, search, now]);

  const closingCount = drops
    ? live.filter((d) => d.deadline && d.deadline - now <= CLOSING_SOON_MS).length
    : undefined;
  const noCardCount = drops ? live.filter((d) => d.cardKnown && !d.cardRequired).length : undefined;

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden />
          DropRadar
        </div>
        <div className="topbar-meta">
          <span className={demo ? "pill pill-demo" : "pill pill-live"}>
            {demo ? "DEMO FEED" : "● LIVE"}
          </span>
          <span className="topbar-note">Convex · Firecrawl · Mastra</span>
        </div>
      </header>

      <section className="hero">
        <div className="radar" aria-hidden>
          <div className="radar-ring r1" />
          <div className="radar-ring r2" />
          <div className="radar-ring r3" />
          <div className="radar-sweep" />
          <div className="radar-blip b1" />
          <div className="radar-blip b2" />
          <div className="radar-blip b3" />
        </div>
        <p className="eyebrow">FREE AI CREDITS · COMMUNITY-VERIFIED</p>
        <h1>
          Free AI credits,
          <br />
          <span className="accent">verified before they expire.</span>
        </h1>
        <p className="lede">
          Paste an official offer page. Firecrawl reads it, the pipeline extracts the amount,
          conditions and deadline, checks it against the archive, and publishes it to this live
          feed — where the community keeps every drop honest with “still works” votes.
        </p>
        <div className="stats">
          <div>
            <strong>{drops ? live.length : "—"}</strong>
            <span>drops on radar</span>
          </div>
          <div>
            <strong>{closingCount ?? "—"}</strong>
            <span>closing ≤30 days</span>
          </div>
          <div>
            <strong>{noCardCount ?? "—"}</strong>
            <span>confirmed no-card</span>
          </div>
        </div>
      </section>

      {demo && (
        <div className="notice notice-info" role="status">
          Demo mode — showing the verified seed feed. Link the Convex deployment
          (<code>VITE_CONVEX_URL</code>) to switch on the live feed, realtime votes and
          Firecrawl verification.
        </div>
      )}

      <VerifyPanel handlers={handlers} setNotice={setNotice} />

      {notice && (
        <div className={`notice notice-${notice.kind}`} role="status">
          {notice.text}
          <button className="notice-close" onClick={() => setNotice(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      <section className="feed-head">
        <h2>Live drops</h2>
        <div className="feed-controls">
          <div className="filters" role="tablist" aria-label="Filter drops">
            {(
              [
                ["all", "All"],
                ["closing", "Closing soon"],
                ["nocard", "No card"],
              ] as [Filter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={filter === key}
                className={filter === key ? "chip chip-active" : "chip"}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="filters" role="tablist" aria-label="Filter by category">
            <button
              role="tab"
              aria-selected={category === "all"}
              className={category === "all" ? "chip chip-active" : "chip"}
              onClick={() => setCategory("all")}
            >
              All categories
            </button>
            {(Object.keys(CATEGORY_LABELS) as DropCategory[]).map((key) => (
              <button
                key={key}
                role="tab"
                aria-selected={category === key}
                className={category === key ? "chip chip-active" : "chip"}
                onClick={() => setCategory(key)}
              >
                {CATEGORY_LABELS[key]}
              </button>
            ))}
          </div>
          <input
            className="search"
            type="search"
            placeholder="Search product, amount…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search drops"
          />
        </div>
      </section>

      {drops === undefined ? (
        <p className="empty">Sweeping the radar…</p>
      ) : visible.length === 0 ? (
        <p className="empty">
          Nothing on this sweep. Try another filter — or verify a new drop above.
        </p>
      ) : (
        <main className="grid">
          {visible.map((drop) => (
            <DropCard key={drop._id} drop={drop} now={now} handlers={handlers} setNotice={setNotice} />
          ))}
        </main>
      )}

      {archived.length > 0 && (
        <details className="archive">
          <summary>Archived — expired drops ({archived.length})</summary>
          <main className="grid">
            {archived.map((drop) => (
              <DropCard key={drop._id} drop={drop} now={now} handlers={handlers} setNotice={setNotice} />
            ))}
          </main>
        </details>
      )}

      <footer className="footer">
        <p>
          Built for BUILD BREAK Week 1 with Convex (live feed + votes), Firecrawl (official-page
          extraction) and Mastra (scrape → validate → dedup → publish workflow). Every seed card
          was checked against its official page; card requirements are only claimed when the
          official page states them.
        </p>
      </footer>
    </div>
  );
}

/* ------------------------------ verify panel ------------------------------ */

function VerifyPanel({
  handlers,
  setNotice,
}: {
  handlers: Handlers;
  setNotice: (n: Notice) => void;
}) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  async function onVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim() || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await handlers.verify(url.trim());
      if (result.status === "added") {
        setNotice({ kind: "success", text: "Verified and published to the live feed below." });
        setUrl("");
      } else if (result.status === "duplicate") {
        setNotice({ kind: "warn", text: result.message });
      } else {
        setNotice({ kind: "error", text: result.message });
        setManualOpen(true);
      }
    } catch {
      setNotice({
        kind: "error",
        text: "Verification failed unexpectedly. Add the drop manually below.",
      });
      setManualOpen(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <form onSubmit={onVerify} className="verify-form">
        <label htmlFor="verify-url">Verify a drop</label>
        <div className="verify-row">
          <input
            id="verify-url"
            type="url"
            inputMode="url"
            placeholder="Paste the official offer page URL…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? "Scanning…" : "Verify a drop"}
          </button>
        </div>
        <p className="hint">
          Firecrawl extracts amount, conditions and deadline from the official page; duplicates
          are rejected before a credit is spent.{" "}
          <button type="button" className="linklike" onClick={() => setManualOpen((o) => !o)}>
            {manualOpen ? "Hide manual entry" : "Add manually instead"}
          </button>
        </p>
      </form>
      {manualOpen && (
        <ManualForm
          initialUrl={url}
          handlers={handlers}
          setNotice={setNotice}
          onDone={() => setManualOpen(false)}
        />
      )}
    </section>
  );
}

function ManualForm({
  initialUrl,
  handlers,
  setNotice,
  onDone,
}: {
  initialUrl: string;
  handlers: Handlers;
  setNotice: (n: Notice) => void;
  onDone: () => void;
}) {
  const [form, setForm] = useState({
    title: "",
    product: "",
    amount: "",
    conditions: "",
    officialUrl: initialUrl,
    deadline: "",
    card: "unknown" as "unknown" | "nocard" | "card",
    category: "other" as DropCategory,
  });
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const deadlineMs = form.deadline ? Date.parse(form.deadline) : NaN;
      const result = await handlers.addManual({
        title: form.title.trim(),
        product: form.product.trim(),
        amount: form.amount.trim(),
        conditions: form.conditions.trim(),
        cardRequired: form.card === "card",
        cardKnown: form.card !== "unknown",
        category: form.category,
        ...(Number.isFinite(deadlineMs) ? { deadline: deadlineMs } : {}),
        officialUrl: form.officialUrl.trim(),
      });
      if (result.status === "added") {
        setNotice({ kind: "success", text: "Drop added to the live feed below." });
        onDone();
      } else if (result.status === "duplicate") {
        setNotice({ kind: "warn", text: result.message });
      } else {
        setNotice({ kind: "error", text: result.message });
      }
    } catch {
      setNotice({ kind: "error", text: "Could not add that drop. Check the fields and retry." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="manual-form">
      <div className="form-grid">
        <label>
          Product
          <input required value={form.product} onChange={set("product")} placeholder="e.g. Xmax AI" />
        </label>
        <label>
          Amount
          <input required value={form.amount} onChange={set("amount")} placeholder="e.g. 600 credits" />
        </label>
        <label className="span2">
          Headline
          <input
            required
            value={form.title}
            onChange={set("title")}
            placeholder="e.g. 600 free credits for new accounts"
          />
        </label>
        <label className="span2">
          Official URL
          <input required type="url" value={form.officialUrl} onChange={set("officialUrl")} placeholder="https://…" />
        </label>
        <label className="span2">
          Conditions (only facts from the official page)
          <textarea required rows={3} value={form.conditions} onChange={set("conditions")} />
        </label>
        <label>
          Deadline (optional)
          <input type="date" value={form.deadline} onChange={set("deadline")} />
        </label>
        <label>
          Category
          <select value={form.category} onChange={set("category")}>
            {(Object.keys(CATEGORY_LABELS) as DropCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Card requirement
          <select value={form.card} onChange={set("card")}>
            <option value="unknown">Not stated on official page</option>
            <option value="nocard">No card required</option>
            <option value="card">Card required</option>
          </select>
        </label>
      </div>
      <button type="submit" className="btn-primary" disabled={busy}>
        {busy ? "Adding…" : "Publish drop"}
      </button>
    </form>
  );
}

/* -------------------------------- drop card ------------------------------- */

function countdown(deadline: number, now: number): { text: string; tone: "urgent" | "soon" | "calm" } {
  const diff = deadline - now;
  if (diff <= 0) return { text: "Expired", tone: "urgent" };
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const text = days > 0 ? `${days}d ${hours}h left` : `${hours}h left`;
  return { text, tone: diff <= URGENT_MS ? "urgent" : diff <= CLOSING_SOON_MS ? "soon" : "calm" };
}

function DropCard({
  drop,
  now,
  handlers,
  setNotice,
}: {
  drop: Drop;
  now: number;
  handlers: Handlers;
  setNotice: (n: Notice) => void;
}) {
  const [voted, setVoted] = useState<"works" | "expired" | null>(null);
  const [voting, setVoting] = useState(false);
  const cd = drop.deadline ? countdown(drop.deadline, now) : null;

  async function onVote(kind: "works" | "expired") {
    if (voted || voting) return;
    setVoting(true);
    try {
      await handlers.vote(drop._id, kind);
      setVoted(kind);
    } catch {
      setNotice({ kind: "error", text: "Vote could not be recorded. Try again." });
    } finally {
      setVoting(false);
    }
  }

  return (
    <article className="card">
      <div className="card-top">
        <span className="product">{drop.product}</span>
        {cd ? (
          <span className={`countdown tone-${cd.tone}`}>{cd.text}</span>
        ) : (
          <span className="countdown tone-calm">No deadline stated</span>
        )}
      </div>
      <div className="amount">{drop.amount}</div>
      <h3>{drop.title}</h3>
      <p className="conditions">{drop.conditions}</p>
      <div className="badges">
        <span className="badge badge-category">{CATEGORY_LABELS[drop.category ?? "other"]}</span>
        {drop.deadline && drop.deadline <= now && <span className="badge badge-expired">Expired</span>}
        {drop.cardRequired ? (
          <span className="badge badge-card">Card required</span>
        ) : drop.cardKnown ? (
          <span className="badge badge-nocard">No card</span>
        ) : (
          <span className="badge">Card: not stated</span>
        )}
        <span className="badge">
          {drop.origin === "seed"
            ? "Seed · official page checked"
            : drop.origin === "firecrawl"
              ? "Firecrawl-verified"
              : "Community-added"}
        </span>
        {drop.deadline && (
          <span className="badge">
            Ends{" "}
            {new Date(drop.deadline).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
        )}
      </div>
      <div className="card-actions">
        <a className="btn-ghost" href={drop.officialUrl} target="_blank" rel="noreferrer">
          Official page ↗
        </a>
        <div className="votes">
          <button
            className={voted === "works" ? "vote vote-on" : "vote"}
            onClick={() => onVote("works")}
            disabled={!!voted || voting}
            aria-pressed={voted === "works"}
          >
            ✓ Still works · {drop.worksVotes}
          </button>
          <button
            className={voted === "expired" ? "vote vote-on-expired" : "vote"}
            onClick={() => onVote("expired")}
            disabled={!!voted || voting}
            aria-pressed={voted === "expired"}
          >
            ✕ Expired · {drop.expiredVotes}
          </button>
        </div>
      </div>
    </article>
  );
}
