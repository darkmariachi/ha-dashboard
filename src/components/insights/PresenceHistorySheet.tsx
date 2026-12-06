import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { HOUSEHOLD_PEOPLE } from "../../config/curatedHome";
import { INSIGHTS_REFRESH_MS } from "../../config/insights";
import { useHa } from "../../ha/HaProvider";
import { useNow } from "../../lib/useNow";
import { hm, mondayStart } from "../devices/screenTime";
import { Sheet, SheetSection } from "../home/Sheet";
import {
  addDays,
  clock,
  clockFromMinutes,
  DAY_MS,
  daysBetween,
  homeSpans,
  intersect,
  median,
  minuteOfDay,
  overlap,
  placeLabel,
  segments,
  trips,
  useHistoryRange,
  type History,
  type Seg,
  type Trip,
} from "./presenceHistory";

const HOME_GREEN = "#2fbf78";
/** Per-person colours where both share a chart (trend, timeline). */
const PERSON_COLORS = ["#2fbf78", "#5b8def", "#e0a03a", "#d96bb0"];
const HOUR_TICKS = [
  [0, "12a"],
  [6, "6a"],
  [12, "12p"],
  [18, "6p"],
] as const;
const TREND_WEEKS = 12;

type Span = { start: number; end: number };
type Mode = "week" | "month";

interface Person {
  id: string;
  name: string;
  picture?: string;
  color: string;
}

/** Everything worked out for one person over one range. */
interface Analysis {
  segs: Seg[];
  known: Span[];
  home: Span[];
  trips: Trip[];
}

function analyse(points: History[string] | undefined, from: number, to: number): Analysis {
  const segs = segments(points ?? [], from, to);
  return {
    segs,
    known: segs.map((s) => ({ start: s.start, end: s.end })),
    home: homeSpans(segs),
    trips: trips(segs),
  };
}

const hours = (ms: number) => hm(ms / 60000);

function shortDate(t: number, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  return new Date(t).toLocaleDateString(undefined, opts);
}

/** Range of the period `offset` steps back from the current one. */
function periodRange(mode: Mode, offset: number, now: Date) {
  if (mode === "week") {
    const start = addDays(mondayStart(now), -7 * offset);
    return { start, end: addDays(start, 7) };
  }
  const start = new Date(now.getFullYear(), now.getMonth() - offset, 1).getTime();
  const end = new Date(now.getFullYear(), now.getMonth() - offset + 1, 1).getTime();
  return { start, end };
}

/** Which period offset contains day `d`. */
function offsetFor(mode: Mode, d: number, now: Date) {
  if (mode === "week") return Math.round((mondayStart(now) - mondayStart(new Date(d))) / (7 * DAY_MS));
  const x = new Date(d);
  return (now.getFullYear() - x.getFullYear()) * 12 + now.getMonth() - x.getMonth();
}

function periodLabel(mode: Mode, offset: number, start: number, end: number) {
  if (mode === "month") return shortDate(start, { month: "long", year: "numeric" });
  if (offset === 0) return "This week";
  if (offset === 1) return "Last week";
  return `${shortDate(start)} – ${shortDate(addDays(end, -1))}`;
}

function Avatar({ person, hassUrl, size = 28 }: { person: Person; hassUrl?: string | null; size?: number }) {
  return person.picture ? (
    <img src={`${hassUrl ?? ""}${person.picture}`} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <div
      className="flex shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
      style={{ width: size, height: size, background: person.color }}
    >
      {person.name.charAt(0)}
    </div>
  );
}

/** 24 h strip: green where home, dim where away, blank where unknown. */
function Strip({ a, dayStart, now, tall }: { a: Analysis; dayStart: number; now: number; tall?: boolean }) {
  const dayEnd = addDays(dayStart, 1);
  const len = dayEnd - dayStart;
  const pct = (t: number) => ((t - dayStart) / len) * 100;
  const piece = (s: Span, color: string, key: string) => {
    if (s.end <= dayStart || s.start >= dayEnd) return null;
    const l = pct(Math.max(s.start, dayStart));
    const r = pct(Math.min(s.end, dayEnd));
    return <div key={key} className="absolute inset-y-0" style={{ left: `${l}%`, width: `${r - l}%`, background: color }} />;
  };
  return (
    <div
      className={clsx("relative flex-1 overflow-hidden rounded-full", tall ? "h-5" : "h-3")}
      style={{ background: "repeating-linear-gradient(135deg, transparent 0 4px, rgba(127,127,127,0.12) 4px 8px)" }}
    >
      {a.known.map((s) => piece(s, "var(--chip-off)", `k${s.start}`))}
      {a.home.map((s) => piece(s, HOME_GREEN, `h${s.start}`))}
      {now > dayStart && now < dayEnd && (
        <div className="absolute inset-y-0 w-[2px] bg-text" style={{ left: `${pct(now)}%` }} />
      )}
    </div>
  );
}

function Ticks({ indent }: { indent: string }) {
  return (
    <div className={clsx("relative h-3 text-[10px] text-text-dim", indent)}>
      {HOUR_TICKS.map(([h, label]) => (
        <span key={h} className="absolute" style={{ left: `${(h / 24) * 100}%` }}>
          {label}
        </span>
      ))}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col rounded-2xl bg-chip px-3 py-2">
      <span className="text-[11px] text-text-dim">{label}</span>
      <span className="text-[15px] font-semibold tabular-nums text-text">{value}</span>
    </div>
  );
}

/** Stats for one person over the visible days. */
function personStats(a: Analysis, days: number[], now: number) {
  let homeMs = 0;
  let knownMs = 0;
  let nightsAway = 0;
  const firstLeave: number[] = [];
  const lastBack: number[] = [];
  for (const d of days) {
    const e = Math.min(addDays(d, 1), now);
    if (e <= d) continue;
    homeMs += overlap(a.home, d, e);
    knownMs += overlap(a.known, d, e);
    const three = new Date(d);
    three.setHours(3);
    const t3 = three.getTime();
    if (t3 < now && overlap(a.known, t3, t3 + 1) && !overlap(a.home, t3, t3 + 1)) nightsAway++;
    const left = a.trips.filter((t) => t.left !== undefined && t.left >= d && t.left < e).map((t) => t.left!);
    const back = a.trips.filter((t) => t.back !== undefined && t.back >= d && t.back < e).map((t) => t.back!);
    if (left.length) firstLeave.push(minuteOfDay(Math.min(...left)));
    if (back.length) lastBack.push(minuteOfDay(Math.max(...back)));
  }
  const first = days[0];
  const last = addDays(days[days.length - 1], 1);
  const inRange = a.trips.filter((t) => t.left !== undefined && t.left >= first && t.left < last);
  const longest = Math.max(0, ...a.trips.filter((t) => t.left && t.back).map((t) => t.back! - t.left!));
  return {
    perDay: knownMs ? (homeMs / knownMs) * DAY_MS : null,
    tripCount: inRange.length,
    leave: median(firstLeave),
    back: median(lastBack),
    longest,
    nightsAway,
  };
}

function PersonSummary({ person, a, days, now, hassUrl }: { person: Person; a: Analysis; days: number[]; now: number; hassUrl?: string | null }) {
  const s = personStats(a, days, now);
  const extras = [
    s.longest ? `Longest out ${hours(s.longest)}` : null,
    s.nightsAway ? `${s.nightsAway} night${s.nightsAway > 1 ? "s" : ""} away` : null,
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2.5">
        <Avatar person={person} hassUrl={hassUrl} size={32} />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-[15px] font-semibold text-text">{person.name}</div>
          {extras.length > 0 && <div className="truncate text-xs text-text-dim">{extras.join(" · ")}</div>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Home, avg a day" value={s.perDay === null ? "—" : hours(s.perDay)} />
        <Stat label="Trips out" value={String(s.tripCount)} />
        <Stat label="Usually leaves" value={s.leave === null ? "—" : clockFromMinutes(s.leave)} />
        <Stat label="Usually back by" value={s.back === null ? "—" : clockFromMinutes(s.back)} />
      </div>
    </div>
  );
}

function WeekDays({ a, days, now, onDay }: { a: Analysis; days: number[]; now: number; onDay: (d: number) => void }) {
  const today = addDays(now, 0);
  return (
    <div className="flex flex-col gap-1">
      {days.map((d) => {
        const future = d > now;
        const isToday = d === today;
        const homeMs = overlap(a.home, d, Math.min(addDays(d, 1), now));
        return (
          <button
            key={d}
            disabled={future}
            onClick={() => onDay(d)}
            className="flex items-center gap-2 rounded-lg py-0.5 text-left active:bg-chip disabled:opacity-40"
          >
            <span className={clsx("w-12 shrink-0 text-[11px]", isToday ? "font-bold text-text" : "text-text-dim")}>
              {isToday ? "Today" : shortDate(d, { weekday: "short", day: "numeric" })}
            </span>
            <Strip a={a} dayStart={d} now={now} />
            <span className="w-11 shrink-0 text-right text-[11px] tabular-nums text-text-dim">
              {future ? "" : `${(homeMs / 3600000).toFixed(1)}h`}
            </span>
          </button>
        );
      })}
      <Ticks indent="ml-14 mr-[52px]" />
    </div>
  );
}

function MonthGrid({ a, start, end, now, onDay }: { a: Analysis; start: number; end: number; now: number; onDay: (d: number) => void }) {
  const lead = (new Date(start).getDay() + 6) % 7;
  const days = daysBetween(start, end);
  const today = addDays(now, 0);
  return (
    <div className="grid grid-cols-7 gap-1">
      {["M", "T", "W", "T", "F", "S", "S"].map((l, i) => (
        <span key={i} className="text-center text-[10px] text-text-dim">
          {l}
        </span>
      ))}
      {Array.from({ length: lead }, (_, i) => (
        <span key={`b${i}`} />
      ))}
      {days.map((d) => {
        const e = Math.min(addDays(d, 1), now);
        const known = e > d ? overlap(a.known, d, e) : 0;
        const frac = known ? overlap(a.home, d, e) / known : 0;
        const future = d > now;
        return (
          <button
            key={d}
            disabled={future || !known}
            onClick={() => onDay(d)}
            title={known ? `${hours(overlap(a.home, d, e))} home` : "No data"}
            className={clsx(
              "flex aspect-square flex-col items-center justify-center rounded-lg text-[11px] tabular-nums",
              d === today ? "font-bold ring-2 ring-text/60" : "",
              future || !known ? "text-text-dim/50" : "text-text",
            )}
            style={{
              background: known ? `color-mix(in srgb, ${HOME_GREEN} ${Math.round(15 + frac * 75)}%, transparent)` : "var(--chip-off)",
            }}
          >
            {new Date(d).getDate()}
            {known > 0 && <span className="text-[9px] opacity-80">{Math.round((frac * known) / 3600000)}h</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Both home / house empty over from..to: totals for one day, or the
 * average day when `perDay` is set. */
function Together({ list, from, to, perDay }: { list: Analysis[]; from: number; to: number; perDay?: boolean }) {
  if (list.length < 2) return null;
  const [x, y] = list;
  const knownBoth = intersect(x.known, y.known).filter((s) => s.end > from && s.start < to);
  const both = overlap(intersect(x.home, y.home), from, to);
  const anyHome = overlap(intersect(knownBoth, x.home), from, to) + overlap(intersect(knownBoth, y.home), from, to) - both;
  const knownMs = overlap(knownBoth, from, to);
  const empty = Math.max(0, knownMs - anyHome);
  const show = (ms: number) => (perDay ? (knownMs ? hours((ms / knownMs) * DAY_MS) : "—") : hours(ms));
  return (
    <div className="grid grid-cols-2 gap-2">
      <Stat label={perDay ? "Both home, avg a day" : "Both home"} value={show(both)} />
      <Stat label={perDay ? "House empty, avg a day" : "House empty"} value={show(empty)} />
    </div>
  );
}

/** One day: both people's strips and every trip out, in order. */
function DayDetail({
  day,
  people,
  list,
  now,
  rangeEnd,
  hassUrl,
}: {
  day: number;
  people: Person[];
  list: Analysis[];
  now: number;
  rangeEnd: number;
  hassUrl?: string | null;
}) {
  const dayEnd = addDays(day, 1);
  const rows = people
    .flatMap((p, i) =>
      list[i].trips
        .filter((t) => (t.left ?? -Infinity) < dayEnd && (t.back ?? Infinity) > day)
        .map((t) => ({ person: p, trip: t })),
    )
    .sort((r1, r2) => (r1.trip.left ?? 0) - (r2.trip.left ?? 0));

  const when = (t: number) => (t >= day && t < dayEnd ? clock(t) : `${shortDate(t, { weekday: "short" })} ${clock(t)}`);

  return (
    <>
      <SheetSection title="At home">
        <div className="flex flex-col gap-1.5">
          {people.map((p, i) => (
            <div key={p.id} className="flex items-center gap-2">
              <Avatar person={p} hassUrl={hassUrl} size={22} />
              <Strip a={list[i]} dayStart={day} now={now} tall />
              <span className="w-11 shrink-0 text-right text-[11px] tabular-nums text-text-dim">
                {(overlap(list[i].home, day, Math.min(dayEnd, now)) / 3600000).toFixed(1)}h
              </span>
            </div>
          ))}
          <Ticks indent="ml-[30px] mr-[52px]" />
        </div>
        <Together list={list} from={day} to={Math.min(dayEnd, now)} />
      </SheetSection>

      <SheetSection title="Comings and goings">
        {rows.length === 0 ? (
          <div className="text-[13px] text-text-dim">Nobody left home this day.</div>
        ) : (
          <div className="flex flex-col gap-2">
            {rows.map(({ person, trip }) => {
              const stillOut = trip.back === undefined && rangeEnd >= now - 60_000;
              const dur = trip.left !== undefined ? (trip.back ?? Math.min(rangeEnd, now)) - trip.left : null;
              return (
                <div key={`${person.id}${trip.left ?? trip.back}`} className="flex items-center gap-3 rounded-2xl bg-chip px-3 py-2">
                  <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: person.color }} />
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="text-[14px] font-semibold tabular-nums text-text">
                      {trip.left !== undefined ? when(trip.left) : "Earlier"} – {trip.back !== undefined ? when(trip.back) : stillOut ? "now" : "later"}
                    </div>
                    <div className="truncate text-xs text-text-dim">
                      {person.name} out
                      {dur !== null ? ` ${hours(dur)}` : ""}
                      {stillOut ? " so far" : ""}
                      {trip.places.length ? ` · ${trip.places.map(placeLabel).join(", ")}` : ""}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SheetSection>
    </>
  );
}

/** Average hours home a day, week by week, for the last TREND_WEEKS weeks. */
function Trend({ people, now }: { people: Person[]; now: Date }) {
  const t = now.getTime();
  const end = addDays(mondayStart(now), 7);
  const start = addDays(end, -7 * TREND_WEEKS);
  const data = useHistoryRange(
    people.map((p) => p.id),
    start,
    end,
    INSIGHTS_REFRESH_MS,
  );
  const weeks = Array.from({ length: TREND_WEEKS }, (_, i) => addDays(start, 7 * i));
  const series = useMemo(
    () =>
      data
        ? people.map((p) => {
            const a = analyse(data[p.id], start, t);
            return weeks.map((w) => {
              const e = Math.min(addDays(w, 7), t);
              const known = overlap(a.known, w, e);
              return known > 6 * 3600000 ? (overlap(a.home, w, e) / known) * 24 : null;
            });
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, start, Math.floor(t / 600000)],
  );

  return (
    <SheetSection title={`Last ${TREND_WEEKS} weeks · hours home a day`}>
      {!series ? (
        <div className="h-28 animate-pulse rounded-2xl bg-chip" />
      ) : (
        <>
          <div className="flex h-28 items-end gap-1">
            {weeks.map((w, i) => (
              <div key={w} className="flex h-full flex-1 flex-col justify-end gap-1">
                <div className="flex flex-1 items-end justify-center gap-[2px]">
                  {series.map((s, j) => (
                    <div
                      key={people[j].id}
                      className="w-full max-w-2 rounded-t-sm"
                      title={s[i] === null ? "No data" : `${people[j].name}: ${s[i]!.toFixed(1)} h`}
                      style={{
                        height: s[i] === null ? 2 : `${(s[i]! / 24) * 100}%`,
                        background: s[i] === null ? "var(--chip-off)" : people[j].color,
                        opacity: i === TREND_WEEKS - 1 ? 1 : 0.8,
                      }}
                    />
                  ))}
                </div>
                <span className="text-center text-[9px] text-text-dim">{i % 3 === 0 || i === TREND_WEEKS - 1 ? shortDate(w, { month: "numeric", day: "numeric" }) : ""}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-text-dim">
            {people.map((p, j) => {
              const vals = series[j].filter((v): v is number => v !== null);
              return (
                <span key={p.id} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                  {p.name}
                  {vals.length ? ` · avg ${(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)} h` : ""}
                </span>
              );
            })}
          </div>
          {series.some((s) => s.some((v) => v === null)) && (
            <div className="text-[11px] text-text-dim">Grey weeks have no recorded history in Home Assistant.</div>
          )}
        </>
      )}
    </SheetSection>
  );
}

/**
 * The "Who was home" history: page week by week or month by month, see
 * each person's typical routine for that stretch, and tap a day for its
 * comings and goings.
 */
export function PresenceHistorySheet({ onClose }: { onClose: () => void }) {
  const { entities, hassUrl } = useHa();
  const now = useNow(60_000);
  const t = now.getTime();
  const [mode, setMode] = useState<Mode>("week");
  const [offset, setOffset] = useState(0);
  const [day, setDay] = useState<number | null>(null);

  const people: Person[] = HOUSEHOLD_PEOPLE.filter((id) => entities[id]).map((id, i) => ({
    id,
    name: (entities[id].attributes.friendly_name as string | undefined) ?? id.split(".")[1],
    picture: entities[id].attributes.entity_picture as string | undefined,
    color: PERSON_COLORS[i % PERSON_COLORS.length],
  }));

  const { start, end } = periodRange(mode, offset, now);
  const rangeEnd = Math.min(end, t);
  const data = useHistoryRange(
    people.map((p) => p.id),
    start,
    end,
    INSIGHTS_REFRESH_MS,
  );
  const list = data ? people.map((p) => analyse(data[p.id], start, rangeEnd)) : null;
  const days = daysBetween(start, end);
  const pastDays = days.filter((d) => d <= t);

  const dataFrom = list ? Math.min(...list.map((a) => a.segs[0]?.start ?? Infinity)) : null;
  const noEarlier = dataFrom !== null && dataFrom > start + 3600000;

  function goDay(d: number) {
    setOffset(offsetFor(mode, d, now));
    setDay(d);
  }

  const today = addDays(t, 0);
  const title = day !== null ? shortDate(day, { weekday: "long", month: "long", day: "numeric" }) : "Who was home";

  const nav = (label: string, prev: () => void, next: () => void, canPrev: boolean, canNext: boolean) => (
    <div className="flex items-center gap-2">
      <button
        onClick={prev}
        disabled={!canPrev}
        aria-label="Earlier"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-chip text-text disabled:opacity-30"
      >
        <ChevronLeft size={18} />
      </button>
      <span className="flex-1 text-center text-[15px] font-semibold text-text">{label}</span>
      <button
        onClick={next}
        disabled={!canNext}
        aria-label="Later"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-chip text-text disabled:opacity-30"
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );

  return (
    <Sheet
      title={title}
      subtitle={day !== null ? "Comings and goings" : "Go back by week or month · tap a day for details"}
      onClose={onClose}
    >
      {day !== null ? (
        <>
          <button onClick={() => setDay(null)} className="flex items-center gap-1 self-start text-[13px] font-semibold text-text-dim">
            <ChevronLeft size={16} /> Back to {mode}
          </button>
          {nav(
            day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : shortDate(day, { weekday: "short", month: "short", day: "numeric" }),
            () => goDay(addDays(day, -1)),
            () => goDay(addDays(day, 1)),
            !(noEarlier && day <= (dataFrom ?? 0)),
            day < today,
          )}
          {list ? (
            <DayDetail day={day} people={people} list={list} now={t} rangeEnd={rangeEnd} hassUrl={hassUrl} />
          ) : (
            <div className="h-40 animate-pulse rounded-2xl bg-chip" />
          )}
        </>
      ) : (
        <>
          <div className="flex gap-1 rounded-full bg-chip p-1">
            {(["week", "month"] as const).map((m) => (
              <button
                key={m}
                onClick={() => {
                  setMode(m);
                  setOffset(0);
                }}
                className={clsx(
                  "flex-1 rounded-full py-1.5 text-[13px] font-semibold capitalize",
                  mode === m ? "bg-surface text-text shadow" : "text-text-dim",
                )}
              >
                {m}
              </button>
            ))}
          </div>
          {nav(
            periodLabel(mode, offset, start, end),
            () => setOffset((o) => o + 1),
            () => setOffset((o) => Math.max(0, o - 1)),
            !noEarlier,
            offset > 0,
          )}
          {offset > 0 && (
            <button onClick={() => setOffset(0)} className="-mt-3 self-center text-xs font-semibold text-text-dim underline">
              Back to {mode === "week" ? "this week" : "this month"}
            </button>
          )}

          {!list ? (
            <div className="h-64 animate-pulse rounded-2xl bg-chip" />
          ) : (
            <>
              {noEarlier && dataFrom !== Infinity && (
                <div className="rounded-2xl bg-chip px-3 py-2 text-xs text-text-dim">
                  Home Assistant's history starts {shortDate(dataFrom!, { weekday: "short", month: "short", day: "numeric" })}, so nothing earlier can be shown.
                </div>
              )}
              {dataFrom === Infinity ? (
                <div className="text-[13px] text-text-dim">No history recorded for this {mode}.</div>
              ) : (
                <>
                  <Together list={list} from={start} to={rangeEnd} perDay />
                  {people.map((p, i) => (
                    <section key={p.id} className="flex flex-col gap-3 border-t border-text-dim/15 pt-4">
                      <PersonSummary person={p} a={list[i]} days={pastDays} now={t} hassUrl={hassUrl} />
                      {mode === "week" ? (
                        <WeekDays a={list[i]} days={days} now={t} onDay={setDay} />
                      ) : (
                        <MonthGrid a={list[i]} start={start} end={end} now={t} onDay={setDay} />
                      )}
                    </section>
                  ))}
                </>
              )}
            </>
          )}
          <div className="border-t border-text-dim/15 pt-4">
            <Trend people={people} now={now} />
          </div>
        </>
      )}
    </Sheet>
  );
}
