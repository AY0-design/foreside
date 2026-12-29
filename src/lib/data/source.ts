import "server-only";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { unstable_cache } from "next/cache";
import type { Model } from "@/lib/types";
import { buildModel } from "@/lib/engine/project";
import { fromSnapshot, type Snapshot } from "./fpl";
import { fetchCore, fetchGameweek, fetchLive, overlayLive, type LiveFpl } from "./live";
import { generateDemoData } from "./demo";

const SNAPSHOT = path.join(process.cwd(), "data", "snapshot.json");
/** How long live FPL data is reused before fetching it again. */
const LIVE_TTL_MS = 5 * 60_000;
/** How long a page is cached. Must match `revalidate` in app/layout.tsx, which has to be a literal. */
const PAGE_LIFE_S = 900;
/** After a failed refresh, wait this long before trying FPL again. */
const RETRY_MS = 60_000;
/** The longest a render waits on FPL before going ahead with what it has. */
const WAIT_MS = 6000;

let base: { mtime: number; snapshot: Snapshot } | null = null;
let live: LiveFpl | null = null;
let lastAttempt = 0;
let nextAttempt = 0;
let refreshing: Promise<void> | null = null;
let failed = false;
let built: { key: string; model: Model } | null = null;
/** What `built` was made from, and the deadline it stops being right at. */
let modelFrom: LiveFpl | null = null;
let modelUntil = 0;

/** Shared by every server instance, so a cold start doesn't download and parse FPL again. */
const cachedCore = (window: number) => unstable_cache(fetchCore, ["fpl-core", String(window)], { revalidate: PAGE_LIFE_S });
/** Finished gameweeks barely change; a day picks up any late points correction. */
const cachedGameweek = unstable_cache(fetchGameweek, ["fpl-gameweek"], { revalidate: 86_400 });

function loadSnapshot(): typeof base {
  let mtime: number;
  try {
    mtime = statSync(SNAPSHOT).mtimeMs;
  } catch {
    return null;
  }
  if (base?.mtime !== mtime) {
    base = { mtime, snapshot: JSON.parse(readFileSync(SNAPSHOT, "utf8")) as Snapshot };
    live = null; // a fresh sync supersedes whatever was overlaid
    modelUntil = 0;
    nextAttempt = 0;
  }
  return base;
}

function refresh(snapshot: Snapshot): Promise<void> {
  refreshing ??= (async () => {
    lastAttempt = Date.now();
    try {
      const window = Math.floor(lastAttempt / LIVE_TTL_MS);
      live = await fetchLive(snapshot, cachedCore(window), cachedGameweek);
      nextAttempt = (window + 1) * LIVE_TTL_MS;
      failed = false;
    } catch (err) {
      console.error("[foreside] live FPL refresh failed; serving the last good data", err);
      nextAttempt = Date.now() + RETRY_MS;
      failed = true;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

const within = (p: Promise<void>, ms: number) => Promise.race([p, new Promise<void>((r) => setTimeout(r, ms))]);

function currentModel({ snapshot }: { snapshot: Snapshot }): Model {
  // Plan against the clock, not the fetch time, so the model moves on as soon as a deadline passes.
  const fetchedAt = new Date(Math.max(Date.now(), Date.parse(snapshot.fetchedAt))).toISOString();
  const source = fromSnapshot({ ...(live ? overlayLive(snapshot, live) : snapshot), fetchedAt });
  // Building simulates every player, by far the most expensive step: only redo it when something changed.
  const key = JSON.stringify({ ...source, fetchedAt: null });
  if (built?.key !== key) built = { key, model: buildModel(source) };
  return built.model;
}

/**
 * Cached pages live for the layout's `revalidate`. This shortens that for the page being rendered:
 * Next takes the lowest lifetime of any cached call a page makes.
 */
async function capPageLife(seconds: number) {
  if (seconds < PAGE_LIFE_S) await unstable_cache(async () => true, ["page-life", String(seconds)], { revalidate: seconds })();
}

/**
 * The model for this render: the synced snapshot (Understat zones and history, refreshed by
 * `npm run sync` or the scheduled sync) with live FPL laid over it. Pages are cached and
 * re-rendered in the background, so a render waits for fresh FPL data rather than caching old
 * data. If FPL is down the last good data is used and the page is re-rendered sooner. No page
 * outlives the deadline it counts down to.
 */
export async function getModel(): Promise<Model> {
  const snapshot = loadSnapshot();
  if (!snapshot) {
    built ??= { key: "demo", model: buildModel(generateDemoData()) };
    return built.model;
  }

  if (Date.now() >= nextAttempt) await within(refresh(snapshot.snapshot), WAIT_MS);
  // Rebuild only for new live data, a new snapshot or a passed deadline.
  if (!built || Date.now() >= modelUntil || modelFrom !== live) {
    const model = currentModel(snapshot);
    modelFrom = live;
    modelUntil = model.deadline ? Date.parse(model.deadline) : Infinity;
  }
  const { model } = built!;
  const untilDeadline = model.deadline ? Math.ceil((Date.parse(model.deadline) - Date.now()) / 1000) : Infinity;
  // Still due for a refresh: FPL was too slow for this render, so the page has old data.
  const outdated = failed || !live || Date.now() >= nextAttempt;
  await capPageLife(Math.max(1, Math.min(untilDeadline, outdated ? RETRY_MS / 1000 : Infinity)));
  return model;
}

/** Where the data being served came from, for /api/status. */
export async function dataStatus() {
  const model = await getModel();
  return {
    source: live ? ("live" as const) : base ? ("snapshot" as const) : ("demo" as const),
    gameweek: model.currentGw,
    deadline: model.deadline,
    liveFetchedAt: live?.fetchedAt ?? null,
    snapshotSyncedAt: base?.snapshot.fetchedAt ?? null,
    lastFplAttempt: lastAttempt ? new Date(lastAttempt).toISOString() : null,
  };
}
