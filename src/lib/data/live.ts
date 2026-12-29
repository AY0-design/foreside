import { FPL, FPL_HEADERS, eventFields, fixtureFields, historyRows, playerFields, type FplBootstrap, type FplElement, type FplFixture, type FplLiveElement, type HistoryRow } from "./fpl-api";
import type { Snapshot } from "./fpl";

/**
 * Live FPL on top of the synced snapshot. The snapshot carries the slow-moving Understat work
 * (zones, xG history); FPL's own data (deadlines, availability, prices, ownership, fixtures,
 * results and newly finished gameweeks) is fetched fresh and laid over it.
 */
export interface LiveFpl {
  fetchedAt: string;
  bootstrap: FplBootstrap;
  fixtures: FplFixture[];
  /** History rows for finished gameweeks the snapshot doesn't have yet, by gameweek then player. */
  newGameweeks: Record<number, Record<number, HistoryRow>>;
}

const TIMEOUT_MS = 6000;

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: FPL_HEADERS, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`FPL ${res.status} ${url}`);
  return (await res.json()) as T;
}

/** Gameweeks the snapshot already has per-player history for. */
const syncedGameweeks = (snapshot: Snapshot) => new Set(snapshot.players.flatMap((p) => p.history.map((h) => h.gw)));

const ELEMENT_KEYS = [
  "id", "code", "web_name", "first_name", "second_name", "known_name", "team", "element_type", "now_cost", "selected_by_percent", "status",
  "chance_of_playing_next_round", "news", "minutes", "starts", "expected_goals", "expected_assists", "yellow_cards", "penalties_order",
  "corners_and_indirect_freekicks_order", "direct_freekicks_order", "total_points", "form", "can_select", "transfers_in_event", "transfers_out_event",
] as const satisfies readonly (keyof FplElement)[];
const FIXTURE_KEYS = ["id", "event", "team_h", "team_a", "kickoff_time", "finished", "team_h_score", "team_a_score"] as const satisfies readonly (keyof FplFixture)[];

const pick = <T extends object>(from: T, keys: readonly (keyof T)[]) => Object.fromEntries(keys.filter((k) => k in from).map((k) => [k, from[k]])) as T;

/** Players, gameweeks and fixtures, cut down to the fields we read: the raw payloads are too big to cache. */
export async function fetchCore(): Promise<Pick<LiveFpl, "bootstrap" | "fixtures">> {
  const [bootstrap, fixtures] = await Promise.all([get<FplBootstrap>(`${FPL}/bootstrap-static/`), get<FplFixture[]>(`${FPL}/fixtures/`)]);
  return {
    bootstrap: { events: bootstrap.events, teams: bootstrap.teams, elements: bootstrap.elements.map((el) => pick(el, ELEMENT_KEYS)) },
    fixtures: fixtures.map((f) => pick(f, FIXTURE_KEYS)),
  };
}

/** One finished gameweek's history rows, by player. */
export async function fetchGameweek(gw: number): Promise<Record<number, HistoryRow>> {
  return Object.fromEntries(historyRows(gw, (await get<{ elements: FplLiveElement[] }>(`${FPL}/event/${gw}/live/`)).elements));
}

/** The two fetchers are passed in so the app can put a shared cache in front of them (see source.ts). */
export async function fetchLive(snapshot: Snapshot, core = fetchCore, gameweek = fetchGameweek): Promise<LiveFpl> {
  const { bootstrap, fixtures } = await core();
  const synced = syncedGameweeks(snapshot);
  const missing = bootstrap.events.filter((e) => e.finished && !synced.has(e.id)).map((e) => e.id);
  const rounds = await Promise.all(missing.map(async (gw) => [gw, await gameweek(gw)] as const));
  return {
    fetchedAt: new Date().toISOString(),
    bootstrap,
    fixtures,
    newGameweeks: Object.fromEntries(rounds),
  };
}

/** The snapshot with live FPL laid over it. Pure, so it can be tested without the network. */
export function overlayLive(snapshot: Snapshot, live: LiveFpl): Snapshot {
  const synced = new Map(snapshot.players.map((p) => [p.id, p]));
  const newGws = Object.keys(live.newGameweeks).map(Number);
  const players = live.bootstrap.elements
    .filter((el) => el.status !== "u")
    .map((el) => {
      const base = synced.get(el.id);
      const added = newGws.map((gw) => live.newGameweeks[gw][el.id]).filter((r): r is HistoryRow => Boolean(r));
      const history = [...(base?.history ?? []).filter((h) => !newGws.includes(h.gw)), ...added].sort((a, b) => a.gw - b.gw);
      // New signings have no Understat profile until the next full sync; the model estimates their zones.
      return { ...(base ?? { understat: null }), ...playerFields(el), history } as Snapshot["players"][number];
    });
  return {
    ...snapshot,
    fetchedAt: live.fetchedAt,
    events: live.bootstrap.events.map(eventFields),
    fixtures: fixtureFields(live.fixtures),
    players,
  };
}
