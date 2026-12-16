import { AlertTriangle, Clock, DoorClosed, DoorOpen, Layers, Lightbulb, Pause, Printer, Timer } from "lucide-react";
import clsx from "clsx";
import type { HassEntity } from "home-assistant-js-websocket";
import { PRINTERS, type PrinterConfig } from "../../config/printer";
import { useHa } from "../../ha/HaProvider";
import { useNow } from "../../lib/useNow";
import { CameraCard } from "../cards/CameraCard";

const ACCENT = "#2f9e6a";
const TINT = "#d7f2e3";
const LIGHT = "#f0b429";
const PAUSE = "#d97706";
const ERROR = "#c0392b";
const CAMERA_SNAPSHOT_MS = 10_000;

const num = (e: HassEntity | undefined) => {
  const v = parseFloat(e?.state ?? "");
  return Number.isFinite(v) ? v : undefined;
};
const live = (e: HassEntity | undefined) => !!e && e.state !== "unavailable" && e.state !== "unknown";
/** A temperature in °C, whatever unit HA reports it in (the P3C's AMS and hotend rack report °F). */
const celsius = (e: HassEntity | undefined) => {
  const v = num(e);
  return v !== undefined && /F$/.test((e?.attributes.unit_of_measurement as string | undefined) ?? "") ? ((v - 32) * 5) / 9 : v;
};

/** "4 h 12 min", "35 min". */
export function hoursLeft(h: number) {
  const m = Math.max(0, Math.round(h * 60));
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

/** "7:01 AM", "tomorrow 7:01 AM", "Sat 7:01 AM". */
export function finishAt(t: number, now: Date) {
  const d = new Date(t);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days <= 0) return time;
  if (days === 1) return `tomorrow ${time}`;
  return `${d.toLocaleDateString(undefined, { weekday: "short" })} ${time}`;
}

const STATUS: Record<string, string> = {
  running: "Printing",
  pause: "Paused",
  prepare: "Getting ready",
  slicing: "Slicing",
  finish: "Finished",
  failed: "Failed",
  idle: "Idle",
  init: "Starting up",
  offline: "Offline",
};

const humanize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ") : s);

export type Tool = { n: number; mounted: boolean; type: string; color: string | undefined; temp: number | undefined };

export type Spool = {
  id: string;
  slot: string;
  name: string;
  type: string;
  color: string;
  empty: boolean;
  active: boolean;
};

function spoolOf(e: HassEntity | undefined, slot: string): Spool | null {
  if (!e) return null;
  const a = e.attributes;
  // An unread slot (no RFID tag, nothing loaded) reports "?" on the AMS 3P.
  const empty = a.empty === true || e.state === "Empty" || e.state === "unavailable" || e.state === "?" || e.state === "";
  // Bambu colors are #RRGGBBAA; drop the alpha so a clear spool still shows.
  const raw = (a.color as string | undefined) ?? "";
  const color = /^#[0-9a-f]{8}$/i.test(raw) ? raw.slice(0, 7) : raw || "#888888";
  return {
    id: e.entity_id,
    slot,
    name: (a.name as string | undefined) || e.state,
    type: (a.type as string | undefined) || "",
    color,
    empty,
    active: a.active === true,
  };
}

/**
 * Everything a printer view needs, read straight from the ha-bambulab
 * entities: status, progress, temperatures, the loaded filament, and the
 * chamber light (the one thing the card can change). Shared by the phone
 * card and the desktop panel.
 */
export function usePrinter(cfg: PrinterConfig = PRINTERS[0]) {
  const { entities, hassUrl, callService } = useHa();
  const now = useNow(30_000);
  const e = (id: string) => entities[id];

  const statusEnt = e(cfg.status);
  const exists = !!statusEnt;
  const offline = e(cfg.online)?.state === "off" || !live(statusEnt) || statusEnt?.state === "offline";
  const raw = offline ? "offline" : (statusEnt?.state ?? "unknown");
  const printing = raw === "running";
  const paused = raw === "pause";
  const preparing = raw === "prepare" || raw === "slicing" || raw === "init";
  const active = printing || paused || preparing;
  const done = raw === "finish";
  const failed = raw === "failed";

  const stageRaw = e(cfg.stage)?.state ?? "";
  const stage = live(e(cfg.stage)) && stageRaw !== "printing" && stageRaw !== "idle" ? humanize(stageRaw) : undefined;
  const label = STATUS[raw] ?? humanize(raw);

  const progress = num(e(cfg.progress));
  const remainingH = num(e(cfg.remaining));
  const endIso = e(cfg.end)?.state;
  const end = endIso && !Number.isNaN(Date.parse(endIso)) ? Date.parse(endIso) : undefined;
  const layer = num(e(cfg.layer));
  const layers = num(e(cfg.layers));
  const task = live(e(cfg.task)) ? e(cfg.task)!.state : undefined;
  const weight = num(e(cfg.weight));
  const length = num(e(cfg.length));
  const plate = live(e(cfg.plate)) ? humanize(e(cfg.plate)!.state.replace(/_plate$/, "")) : undefined;
  const objects = num(e(cfg.objects));
  const skipped = num(e(cfg.skipped));
  const speed = live(e(cfg.speed)) ? humanize(e(cfg.speed)!.state) : undefined;

  const nozzle = num(e(cfg.nozzle));
  const nozzleTarget = num(e(cfg.nozzleTarget));
  const bed = num(e(cfg.bed));
  const bedTarget = num(e(cfg.bedTarget));
  const chamber = celsius(e(cfg.chamber));
  const doorEnt = e(cfg.door);
  const doorOpen = live(doorEnt) ? doorEnt!.state === "on" : undefined;
  const elapsedH = num(e(cfg.elapsed));
  const cameraLive = live(e(cfg.camera)) && !offline;

  const lightEnt = e(cfg.light);
  const lightOn = lightEnt?.state === "on";
  const lightReady = live(lightEnt) && !offline;
  const toggleLight = () => {
    navigator.vibrate?.(10);
    callService("light", lightOn ? "turn_off" : "turn_on", {}, { entity_id: cfg.light }).catch(() => {});
  };

  const coverPic = e(cfg.cover)?.attributes.entity_picture as string | undefined;
  const cover = coverPic ? `${hassUrl ?? ""}${coverPic}` : undefined;

  // HMS errors list their text as "1-Error", "2-Error", ...
  const hmsEnt = e(cfg.hms);
  const hmsText = hmsEnt?.state === "on"
    ? (Object.entries(hmsEnt.attributes).find(([k]) => /-Error$/.test(k))?.[1] as string | undefined) ?? "The printer reports a problem"
    : undefined;
  const printErrEnt = e(cfg.printError);
  const printErr = printErrEnt?.state === "on" ? ((printErrEnt.attributes.error as string | undefined) ?? "Print error") : undefined;
  const alert = printErr ?? hmsText;

  const ams = cfg.ams
    .map((u) => ({
      name: u.name,
      humidity: num(e(u.humidity)),
      temp: celsius(e(u.temp)),
      spools: u.trays.map((id, i) => spoolOf(e(id), `${i + 1}`)).filter((s): s is Spool => !!s),
    }))
    .filter((u) => u.spools.length > 0);
  // Tool changer (P3C hotend rack): which head is on the toolhead, and what each docked head is loaded with.
  const tools = cfg.tools
    .map((t, i): Tool | null => {
      const ent = e(t.state);
      if (!live(ent) || ent!.state === "empty") return null;
      const a = ent!.attributes;
      const slot = a.ams_slot as number | null | undefined;
      const spool = slot ? ams.flatMap((u) => u.spools).find((s) => s.slot === String(slot)) : undefined;
      return {
        n: i + 1,
        mounted: ent!.state === "mounted",
        type: (a.filament_type as string | undefined) || (a.filament_name as string | undefined) || "",
        color: spool && !spool.empty ? spool.color : undefined,
        temp: celsius(e(t.temp)),
      };
    })
    .filter((t): t is Tool => !!t);
  const mountedTool = tools.find((t) => t.mounted);
  const external = spoolOf(e(cfg.external), "Ext");
  const activeTray = live(e(cfg.activeTray)) ? e(cfg.activeTray)!.attributes : undefined;
  const activeColor = (() => {
    const c = activeTray?.color as string | undefined;
    return c && /^#[0-9a-f]{8}$/i.test(c) ? c.slice(0, 7) : c;
  })();

  const status = offline
    ? "Offline"
    : active
      ? [paused ? "Paused" : stage ?? label, layer !== undefined && layers ? `layer ${Math.round(layer)} of ${Math.round(layers)}` : undefined]
          .filter(Boolean)
          .join(" · ")
      : label;

  return {
    cfg, exists, now, raw, label, status, offline, printing, paused, preparing, active, done, failed, stage,
    progress, remainingH, end, layer, layers, task, weight, length, plate, objects, skipped, speed,
    nozzle, nozzleTarget, bed, bedTarget, chamber, doorOpen, elapsedH, cameraLive, tools, mountedTool, lightOn, lightReady, toggleLight, cover, alert, printErr,
    ams, external, activeColor, activeName: activeTray?.name as string | undefined,
  };
}

function Temp({ label, value, target }: { label: string; value: number | undefined; target: number | undefined }) {
  const heating = target !== undefined && target > 0;
  return (
    <div className="flex flex-1 flex-col gap-0.5 rounded-2xl px-3 py-2" style={{ background: "var(--chip-off)" }}>
      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-text-dim">{label}</span>
      <span className="tabular-nums text-text">
        <b className="text-lg font-semibold">{value === undefined ? "—" : `${Math.round(value)}°`}</b>
        <span className="text-xs text-text-dim">{heating ? ` / ${Math.round(target!)}°C` : " °C"}</span>
      </span>
    </div>
  );
}

/** One head in the tool changer's rack; the mounted one is ringed. */
function ToolChip({ t }: { t: Tool }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`Tool ${t.n}: ${t.mounted ? "mounted" : "docked"}${t.type ? ` · ${t.type}` : ""}`}>
      <span
        className={clsx("flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-bold tabular-nums", t.mounted && "ring-2 ring-offset-2")}
        style={{
          background: t.color ?? "rgba(127,127,127,0.25)",
          color: "#fff",
          textShadow: "0 1px 2px rgba(0,0,0,0.6)",
          border: "1px solid rgba(0,0,0,0.15)",
          "--tw-ring-color": ACCENT,
          "--tw-ring-offset-color": "var(--glass)",
        } as React.CSSProperties}
      >
        {t.n}
      </span>
      <span className={clsx("w-full truncate text-center text-[10px] leading-tight", t.mounted ? "font-semibold text-text" : "text-text-dim")}>
        {t.mounted ? "On" : t.type || "—"}
      </span>
    </div>
  );
}

function SpoolChip({ s, small }: { s: Spool; small?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${s.slot}: ${s.empty ? "empty" : s.name}`}>
      <span
        className={clsx("relative flex shrink-0 items-center justify-center rounded-full text-[10px] font-bold", small ? "h-7 w-7" : "h-9 w-9", s.active && "ring-2 ring-offset-2")}
        style={{
          background: s.empty ? "transparent" : s.color,
          border: s.empty ? "2px dashed rgba(127,127,127,0.5)" : "1px solid rgba(0,0,0,0.15)",
          "--tw-ring-color": ACCENT,
          "--tw-ring-offset-color": "var(--glass)",
        } as React.CSSProperties}
      >
        <span className="h-2.5 w-2.5 rounded-full bg-black/25" />
      </span>
      <span className={clsx("w-full truncate text-center text-[10.5px] leading-tight", s.active ? "font-semibold text-text" : "text-text-dim")}>
        {s.empty ? "Empty" : (s.type || s.name).replace(/^Generic /, "")}
      </span>
    </div>
  );
}

/**
 * A Bambu Lab printer: what it's printing, how far along, when it'll be
 * done, the camera, temperatures and the filament in the AMS. Read-only
 * apart from the chamber light. Idle, it shrinks to a status line and the
 * loaded spools.
 */
export function PrinterCard({ printer, index = 0 }: { printer?: PrinterConfig; index?: number }) {
  const p = usePrinter(printer);
  const { entitiesWithArea } = useHa();
  if (!p.exists) return null;
  const cam = entitiesWithArea[p.cfg.camera];
  const pct = p.progress ?? 0;

  return (
    <div
      className="glass rise flex flex-col gap-4 rounded-[26px] p-5"
      style={{ background: `color-mix(in srgb, ${TINT} var(--tint-strength), var(--glass))`, animationDelay: `${300 + index * 50}ms` }}
    >
      {/* Header */}
      <div className="flex items-center gap-3">
        <span
          className="pt-icon pt-icon-lg flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
          style={{ "--acc": ACCENT, background: "var(--chip-off)", color: ACCENT } as React.CSSProperties}
        >
          <Printer size={22} className={clsx(p.printing && "animate-pulse")} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[19px] font-semibold tracking-[-0.3px] text-text">{p.cfg.name}</div>
          <div className={clsx("truncate text-[13px]", p.failed || p.alert ? "font-semibold text-warn" : "text-text-dim")}>{p.status}</div>
        </div>
        {p.doorOpen !== undefined && !p.offline && (
          <span
            className={clsx("flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold", p.doorOpen ? "text-white" : "text-text-dim")}
            style={{ background: p.doorOpen ? PAUSE : "var(--chip-off)" }}
            title={p.doorOpen ? "Door open" : "Door closed"}
          >
            {p.doorOpen ? <DoorOpen size={13} /> : <DoorClosed size={13} />}
            {p.doorOpen ? "Open" : "Closed"}
          </span>
        )}
        {p.lightReady && (
          <button
            onClick={p.toggleLight}
            data-on={p.lightOn || undefined}
            aria-pressed={p.lightOn}
            aria-label="Chamber light"
            title="Chamber light"
            className={clsx(
              "pt-btn pt-key flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors active:scale-90",
              p.lightOn ? "text-white" : "text-text-dim",
            )}
            style={{ "--acc": LIGHT, background: p.lightOn ? LIGHT : "var(--chip-off)" } as React.CSSProperties}
          >
            <Lightbulb size={18} />
          </button>
        )}
      </div>

      {p.alert && (
        <div className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-white" style={{ background: ERROR }}>
          <AlertTriangle size={18} className="shrink-0" />
          <div className="min-w-0 text-[13px] leading-snug">
            <div className="font-semibold">{p.printErr ? "Print error" : "Printer needs attention"}</div>
            <div className="line-clamp-3 opacity-90">{p.alert}</div>
          </div>
        </div>
      )}

      {p.paused && !p.alert && (
        <div className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-white" style={{ background: PAUSE }}>
          <Pause size={18} className="shrink-0 animate-pulse" />
          <div className="min-w-0 text-[13px] leading-snug">
            <div className="font-semibold">Paused{p.layer !== undefined ? ` at layer ${Math.round(p.layer)}` : ""}</div>
            <div className="opacity-90">Time to drop in the washers? Resume from the printer or Bambu Handy.</div>
          </div>
        </div>
      )}

      {/* The job: progress, time left, layers */}
      {(p.active || p.done || p.failed) && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            {p.cover && (
              <img src={p.cover} alt="" className="h-14 w-14 shrink-0 rounded-xl object-contain" style={{ background: "var(--chip-off)" }} />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-semibold text-text">{p.task ?? "Print"}</div>
              <div className="flex flex-wrap gap-x-3 text-xs text-text-dim">
                {p.weight !== undefined && <span>{Math.round(p.weight)} g</span>}
                {p.length !== undefined && <span>{p.length.toFixed(1)} m</span>}
                {p.plate && <span>{p.plate} plate</span>}
              </div>
            </div>
            {p.active && (
              <div className="text-[40px] font-light leading-none tracking-[-1.5px] tabular-nums" style={{ color: p.paused ? undefined : ACCENT }}>
                {Math.round(pct)}
                <span className="text-lg">%</span>
              </div>
            )}
          </div>

          {p.active && (
            <>
              <div className="h-2 overflow-hidden rounded-full" style={{ background: "var(--chip-off)" }}>
                <div
                  className="h-full rounded-full transition-[width] duration-700"
                  style={{ width: `${pct}%`, background: p.paused ? "rgba(127,127,127,0.6)" : ACCENT }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-text-dim">
                {p.remainingH !== undefined && p.printing && (
                  <span className="flex items-center gap-1">
                    <Clock size={12} /> {hoursLeft(p.remainingH)} left
                    {p.end !== undefined && <> · done {finishAt(p.end, p.now)}</>}
                  </span>
                )}
                {p.elapsedH !== undefined && p.elapsedH > 0 && (
                  <span className="flex items-center gap-1">
                    <Timer size={12} /> {hoursLeft(p.elapsedH)} in
                  </span>
                )}
                {p.layer !== undefined && p.layers ? (
                  <span className="flex items-center gap-1 tabular-nums">
                    <Layers size={12} /> {Math.round(p.layer)} / {Math.round(p.layers)}
                  </span>
                ) : null}
                {!!p.skipped && <span>{p.skipped} of {p.objects} objects skipped</span>}
              </div>
            </>
          )}
        </div>
      )}

      {/* Camera while something's going on */}
      {p.active && cam && p.cameraLive && <CameraCard ent={cam} bare snapshotEveryMs={CAMERA_SNAPSHOT_MS} />}

      {/* Temperatures (only interesting while heated) */}
      {(p.active || (p.nozzle ?? 0) > 50 || (p.bed ?? 0) > 40) && (
        <div className="flex gap-2">
          <Temp label="Nozzle" value={p.nozzle} target={p.nozzleTarget} />
          <Temp label="Bed" value={p.bed} target={p.bedTarget} />
          {p.chamber !== undefined && <Temp label="Chamber" value={p.chamber} target={undefined} />}
        </div>
      )}

      {/* Filament */}
      {(p.ams.length > 0 || p.external || p.tools.length > 0) && (
        <div className="flex flex-col gap-2.5 rounded-2xl p-3" style={{ background: "var(--chip-off)" }}>
          {p.tools.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between text-xs text-text-dim">
                <span className="text-sm font-semibold text-text">Tool heads</span>
                <span className="tabular-nums">
                  {p.mountedTool
                    ? `Tool ${p.mountedTool.n} mounted${p.mountedTool.type ? ` · ${p.mountedTool.type}` : ""}${p.mountedTool.temp !== undefined ? ` · ${Math.round(p.mountedTool.temp)}°C` : ""}`
                    : "None mounted"}
                </span>
              </div>
              <div className="flex gap-1.5">
                {p.tools.map((t) => (
                  <ToolChip key={t.n} t={t} />
                ))}
              </div>
            </div>
          )}
          {p.ams.map((u) => (
            <div key={u.name} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between text-xs text-text-dim">
                <span className="text-sm font-semibold text-text">{u.name}</span>
                <span className="tabular-nums">
                  {u.humidity !== undefined && `${Math.round(u.humidity)}% humidity`}
                  {u.temp !== undefined && ` · ${Math.round(u.temp)}°C`}
                </span>
              </div>
              <div className={clsx("flex", u.spools.length > 5 ? "gap-1" : "gap-2")}>
                {u.spools.map((s) => (
                  <SpoolChip key={s.id} s={s} small={u.spools.length > 5} />
                ))}
              </div>
            </div>
          ))}
          {p.external && !p.external.empty && (
            <div className="flex items-center gap-3 border-t pt-2.5 text-xs text-text-dim" style={{ borderColor: "rgba(127,127,127,0.2)" }}>
              <span
                className={clsx("h-5 w-5 shrink-0 rounded-full", p.external.active && "ring-2 ring-offset-2")}
                style={{ background: p.external.color, border: "1px solid rgba(0,0,0,0.15)", "--tw-ring-color": ACCENT, "--tw-ring-offset-color": "var(--glass)" } as React.CSSProperties}
              />
              <span className="flex-1 truncate">
                External spool: <span className={clsx(p.external.active ? "font-semibold text-text" : "text-text")}>{p.external.name}</span>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
