import { useEffect, useState } from "react";
import { useHa } from "../../ha/HaProvider";
import type { StatePoint } from "../home/useStateHistory";

export const DAY_MS = 86400000;
/** Away stretches shorter than this are Wi-Fi drops or tracker blips, not
 * trips: they're counted as home. */
const BLIP_MS = 10 * 60 * 1000;
const UNKNOWN = new Set(["unavailable", "unknown", ""]);

export const isKnown = (s: string) => !UNKNOWN.has(s);

/** A run of one state, [start, end). */
export interface Seg {
  start: number;
  end: number;
  state: string;
}

export interface Trip {
  /** When they left home (undefined if they were already out when the data starts). */
  left?: number;
  /** When they got back (undefined if still out). */
  back?: number;
  /** Named zones visited on the way (HA zone names; "not_home" left out). */
  places: string[];
}

export type History = Record<string, StatePoint[]>;

type Compressed = { s: string; lc?: number; lu: number };

/** Past ranges don't change, so keep them for the session: paging back and
 * forth between weeks doesn't refetch. */
const cache = new Map<string, History>();

/**
 * Raw state changes for some entities between `start` and `end` (epoch ms),
 * including the state they were already in at `start`. Ranges that end in
 * the past are cached; a range that reaches now refetches every
 * `refreshMs`.
 */
export function useHistoryRange(ids: string[], start: number, end: number, refreshMs?: number) {
  const { sendMessage } = useHa();
  const key = `${ids.join(",")}|${start}|${end}`;
  const [state, setState] = useState<{ key: string; data: History } | null>(() =>
    cache.has(key) ? { key, data: cache.get(key)! } : null,
  );

  useEffect(() => {
    if (!ids.length) return;
    const past = end < Date.now() - 60_000;
    if (past && cache.has(key)) {
      setState({ key, data: cache.get(key)! });
      return;
    }
    let cancelled = false;
    function load() {
      sendMessage<Record<string, Compressed[]>>({
        type: "history/history_during_period",
        start_time: new Date(start).toISOString(),
        end_time: new Date(Math.min(end, Date.now())).toISOString(),
        entity_ids: key.split("|")[0].split(","),
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      })
        .then((res) => {
          if (cancelled) return;
          const out: History = {};
          for (const [id, points] of Object.entries(res)) {
            out[id] = points.map((p) => ({ state: p.s, t: (p.lc ?? p.lu) * 1000 }));
          }
          if (past) cache.set(key, out);
          setState({ key, data: out });
        })
        .catch(() => {
          if (!cancelled) setState({ key, data: {} });
        });
    }
    load();
    const timer = !past && refreshMs ? setInterval(load, refreshMs) : undefined;
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refreshMs, sendMessage]);

  return state?.key === key ? state.data : null;
}

/** State runs clipped to from..to. unavailable/unknown (an HA restart, a
 * tracker dropping out) carries on the last real state instead of counting
 * as a change; time before the first real state is left out (unknown). */
export function segments(points: StatePoint[], from: number, to: number): Seg[] {
  const out: Seg[] = [];
  let current: string | null = null;
  points.forEach((p, i) => {
    if (isKnown(p.state)) current = p.state;
    if (current === null) return;
    const start = Math.max(p.t, from);
    const end = Math.min(i + 1 < points.length ? points[i + 1].t : to, to);
    if (end <= start) return;
    const last = out[out.length - 1];
    if (last && last.state === current && last.end === start) last.end = end;
    else out.push({ start, end, state: current });
  });
  return out;
}

/** Home spans with away stretches shorter than BLIP_MS bridged over. */
export function homeSpans(segs: Seg[]) {
  const out: { start: number; end: number }[] = [];
  for (const s of segs) {
    if (s.state !== "home") continue;
    const last = out[out.length - 1];
    if (last && s.start - last.end < BLIP_MS) last.end = s.end;
    else out.push({ start: s.start, end: s.end });
  }
  return out;
}

/** Trips away from home within the recorded segments (blips bridged).
 * `left` is missing when they were already out where the data starts,
 * `back` when they're still out where it ends. */
export function trips(segs: Seg[]): Trip[] {
  if (!segs.length) return [];
  const from = segs[0].start;
  const to = segs[segs.length - 1].end;
  const gaps: { start: number; end: number }[] = [];
  let cursor = from;
  for (const h of homeSpans(segs)) {
    if (h.start > cursor) gaps.push({ start: cursor, end: h.start });
    cursor = Math.max(cursor, h.end);
  }
  if (to > cursor) gaps.push({ start: cursor, end: to });
  return gaps.map((g) => ({
    left: g.start > from ? g.start : undefined,
    back: g.end < to ? g.end : undefined,
    places: [
      ...new Set(
        segs
          .filter((s) => s.state !== "home" && s.state !== "not_home" && s.end > g.start && s.start < g.end)
          .map((s) => s.state),
      ),
    ],
  }));
}

/** Overlap of a list of spans with [a, b), in ms. */
export function overlap(spans: { start: number; end: number }[], a: number, b: number) {
  let ms = 0;
  for (const s of spans) ms += Math.max(0, Math.min(s.end, b) - Math.max(s.start, a));
  return ms;
}

/** Intersection of two sorted span lists. */
export function intersect(a: { start: number; end: number }[], b: { start: number; end: number }[]) {
  const out: { start: number; end: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const start = Math.max(a[i].start, b[j].start);
    const end = Math.min(a[i].end, b[j].end);
    if (end > start) out.push({ start, end });
    if (a[i].end < b[j].end) i++;
    else j++;
  }
  return out;
}

/** Local midnight `n` days after `t`'s midnight (DST-safe). */
export function addDays(t: number, n: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

/** Local midnights from `start` up to (not including) `end`. */
export function daysBetween(start: number, end: number) {
  const out: number[] = [];
  for (let d = start; d < end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Minutes since local midnight, for "typical time" medians. */
export function minuteOfDay(t: number) {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
}

export function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** 452 -> "7:32 AM". */
export function clockFromMinutes(mins: number) {
  const d = new Date(2000, 0, 1, Math.floor(mins / 60), Math.round(mins % 60));
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function clock(t: number) {
  return new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** "not_home" -> "Away", zone names as-is. */
export function placeLabel(state: string) {
  return state === "not_home" ? "Away" : state === "home" ? "Home" : state;
}

/**
 * When the current home/away stretch began, with the same cleanup as the
 * history view: an HA restart or a short Wi-Fi drop doesn't restart it.
 * Null when the history doesn't end in `state` (it changed since the fetch).
 */
export function runStart(points: StatePoint[], state: string, now: number): number | null {
  const segs = segments(points, 0, now);
  if (!segs.length) return null;
  const last = segs[segs.length - 1];
  const isHome = state === "home";
  if ((last.state === "home") !== isHome) return null;
  if (isHome) {
    const spans = homeSpans(segs);
    return spans[spans.length - 1].start;
  }
  let i = segs.length - 1;
  while (i > 0 && segs[i - 1].state !== "home") i--;
  return segs[i].start;
}
