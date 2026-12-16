import { AlertTriangle, Lightbulb, Pause, Printer } from "lucide-react";
import { PRINTERS, type PrinterConfig } from "../../config/printer";
import { finishAt, hoursLeft, usePrinter, type Spool, type Tool } from "../home/PrinterCard";
import { Btn, C, Dot, KV, Label, Panel, Ring } from "./ui";
import { CameraTile } from "./monitor";

function SpoolDot({ s }: { s: Spool }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5" title={`${s.slot}: ${s.empty ? "empty" : s.name}`}>
      <span
        className="h-7 w-7 rounded-full"
        style={{
          background: s.empty ? "transparent" : s.color,
          border: s.empty ? `1.5px dashed ${C.faint}` : "1px solid rgb(var(--dx-ink) / 0.2)",
          boxShadow: s.active ? `0 0 0 2px ${C.green}, 0 0 12px ${C.green}` : undefined,
        }}
      />
      <span className="w-full truncate text-center text-[10px] uppercase tracking-[0.08em]" style={{ color: s.active ? C.text : C.dim }}>
        {s.empty ? "empty" : (s.type || s.name).replace(/^Generic /, "")}
      </span>
    </div>
  );
}

function ToolDot({ t }: { t: Tool }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5" title={`Tool ${t.n}: ${t.mounted ? "mounted" : "docked"}${t.type ? ` · ${t.type}` : ""}`}>
      <span
        className="dx-num flex h-6 w-6 items-center justify-center rounded text-[10px] font-bold"
        style={{
          background: t.color ?? "rgb(var(--dx-ink) / 0.12)",
          color: "#fff",
          textShadow: "0 1px 2px rgba(0,0,0,0.7)",
          border: "1px solid rgb(var(--dx-ink) / 0.2)",
          boxShadow: t.mounted ? `0 0 0 2px ${C.green}, 0 0 12px ${C.green}` : undefined,
        }}
      >
        {t.n}
      </span>
      <span className="w-full truncate text-center text-[10px] uppercase tracking-[0.08em]" style={{ color: t.mounted ? C.text : C.dim }}>
        {t.mounted ? "on" : t.type || "—"}
      </span>
    </div>
  );
}

/**
 * A Bambu Lab printer on the desktop console: camera, job progress, temps
 * and the loaded filament. Read-only apart from the chamber light. With
 * `activeOnly` it hides itself unless a print is on (for the Overview).
 */
export function PrinterPanel({
  printer = PRINTERS[0],
  activeOnly,
  delay = 0,
  className,
}: {
  printer?: PrinterConfig;
  activeOnly?: boolean;
  delay?: number;
  className?: string;
}) {
  const p = usePrinter(printer);
  if (!p.exists || (activeOnly && !p.active)) return null;
  const stateColor = p.offline ? C.faint : p.failed || p.alert ? C.red : p.paused ? C.amber : p.active ? C.green : C.dim;

  return (
    <Panel
      title={`3D printer · ${p.cfg.name}`}
      icon={Printer}
      accent={C.green}
      delay={delay}
      className={className}
      right={
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em]" style={{ color: stateColor }}>
            <Dot color={stateColor} pulse={p.printing} /> {p.status}
          </span>
          {p.lightReady && (
            <Btn onClick={p.toggleLight} color={p.lightOn ? C.amber : undefined} title="Chamber light">
              <Lightbulb size={12} /> Light
            </Btn>
          )}
        </span>
      }
    >
      {p.alert && (
        <div className="mb-3 flex items-center gap-2 rounded-md border px-3 py-2 text-[11.5px] font-semibold" style={{ borderColor: `${C.red}66`, color: C.red, background: `${C.red}12` }}>
          <AlertTriangle size={13} className="shrink-0" />
          {p.alert}
        </div>
      )}

      {p.paused && !p.alert && (
        <div className="mb-3 flex items-center gap-2 rounded-md border px-3 py-2 text-[11.5px] font-semibold" style={{ borderColor: C.amber, color: C.amber, background: `${C.amber}1f` }}>
          <Pause size={13} className="shrink-0 animate-pulse" />
          Paused{p.layer !== undefined ? ` at layer ${Math.round(p.layer)}` : ""}: time to drop in the washers?
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {/* Camera, or the last job's thumbnail when idle */}
        <div className="min-w-0">
          {p.active && p.cameraLive ? (
            <CameraTile entityId={p.cfg.camera} label={p.cfg.name} everyMs={5000} className="block aspect-video w-full" />
          ) : (
            <div className="flex items-center gap-3">
              {p.cover && <img src={p.cover} alt="" className="h-16 w-16 rounded-md border border-dx-line object-contain" />}
              <div className="min-w-0">
                <Label>{p.active ? "Now printing" : p.done ? "Last print · finished" : p.failed ? "Last print · failed" : "Last print"}</Label>
                <div className="truncate text-[13px] text-dx-text">{p.task ?? "—"}</div>
              </div>
            </div>
          )}
        </div>

        {/* The job */}
        <div className="flex min-w-0 flex-col gap-3">
          {p.active ? (
            <>
              <div className="flex items-center gap-4">
                <Ring value={p.progress ?? null} label="Progress" color={p.paused ? C.amber : C.green} size={92} />
                <div className="min-w-0">
                  <div className="truncate text-[13px] text-dx-text" title={p.task}>
                    {p.task ?? "Print"}
                  </div>
                  {p.remainingH !== undefined && <div className="dx-num text-[22px] font-light text-dx-text">{hoursLeft(p.remainingH)}</div>}
                  {p.end !== undefined && <div className="dx-num text-[11px] text-dx-dim">done {finishAt(p.end, p.now)}</div>}
                  {p.elapsedH !== undefined && p.elapsedH > 0 && <div className="dx-num text-[11px] text-dx-dim">{hoursLeft(p.elapsedH)} elapsed</div>}
                </div>
              </div>
              <div>
                <KV k="Layer" v={p.layer !== undefined && p.layers ? `${Math.round(p.layer)} / ${Math.round(p.layers)}` : "—"} />
                {p.weight !== undefined && <KV k="Filament" v={`${Math.round(p.weight)} g${p.length !== undefined ? ` · ${p.length.toFixed(1)} m` : ""}`} />}
                {p.speed && <KV k="Speed" v={p.speed} />}
                {!!p.skipped && <KV k="Skipped objects" v={`${p.skipped} of ${p.objects}`} color={C.amber} />}
              </div>
            </>
          ) : (
            <div>
              <KV k="Nozzle" v={p.nozzle !== undefined ? `${Math.round(p.nozzle)}°C` : "—"} />
              <KV k="Bed" v={p.bed !== undefined ? `${Math.round(p.bed)}°C` : "—"} />
              {p.chamber !== undefined && <KV k="Chamber" v={`${Math.round(p.chamber)}°C`} />}
              {p.doorOpen !== undefined && <KV k="Door" v={p.doorOpen ? "Open" : "Closed"} color={p.doorOpen ? C.amber : undefined} />}
            </div>
          )}
        </div>

        {/* Temps + filament */}
        <div className="flex min-w-0 flex-col gap-3">
          {p.active && (
            <div>
              <KV k="Nozzle" v={`${p.nozzle !== undefined ? Math.round(p.nozzle) : "—"}° / ${p.nozzleTarget !== undefined ? Math.round(p.nozzleTarget) : "—"}°C`} color={C.pink} />
              <KV k="Bed" v={`${p.bed !== undefined ? Math.round(p.bed) : "—"}° / ${p.bedTarget !== undefined ? Math.round(p.bedTarget) : "—"}°C`} color={C.amber} />
              {p.chamber !== undefined && <KV k="Chamber" v={`${Math.round(p.chamber)}°C`} />}
              {p.doorOpen !== undefined && <KV k="Door" v={p.doorOpen ? "Open" : "Closed"} color={p.doorOpen ? C.amber : undefined} />}
            </div>
          )}
          {p.tools.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <Label>Tool heads</Label>
                <span className="dx-num text-[10.5px] text-dx-dim">
                  {p.mountedTool
                    ? `T${p.mountedTool.n} on${p.mountedTool.temp !== undefined ? ` · ${Math.round(p.mountedTool.temp)}°C` : ""}`
                    : "none mounted"}
                </span>
              </div>
              <div className="flex gap-1">
                {p.tools.map((t) => (
                  <ToolDot key={t.n} t={t} />
                ))}
              </div>
            </div>
          )}
          {p.ams.map((u) => (
            <div key={u.name} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <Label>{u.name}</Label>
                <span className="dx-num text-[10.5px] text-dx-dim">
                  {u.humidity !== undefined && `${Math.round(u.humidity)}% RH`}
                  {u.temp !== undefined && ` · ${Math.round(u.temp)}°C`}
                </span>
              </div>
              <div className={u.spools.length > 5 ? "flex gap-1" : "flex gap-1.5"}>
                {u.spools.map((s) => (
                  <SpoolDot key={s.id} s={s} />
                ))}
              </div>
            </div>
          ))}
          {p.external && !p.external.empty && (
            <div className="flex items-center gap-2 text-[11px] text-dx-dim">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: p.external.color, boxShadow: p.external.active ? `0 0 8px ${C.green}` : undefined }} />
              <span className="truncate">External: <span className="text-dx-text">{p.external.name}</span></span>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
