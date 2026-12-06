import { Check, Lightbulb, Palette, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { PHONE_THEMES, phoneThemeVars, type PhoneTheme } from "./phoneThemes";

/** A miniature phone screen in the theme: backdrop, title, a room card and
 * the tab bar, drawn with the real theme CSS at 440px wide and scaled down. */
function MiniPhone({ t }: { t: PhoneTheme }) {
  const weather = !t.palette;
  return (
    <div className="pointer-events-none relative h-[176px] overflow-hidden" aria-hidden>
      <div
        className={weather ? "absolute left-0 top-0" : "pt absolute left-0 top-0"}
        data-pt-theme={weather ? undefined : t.id}
        style={{ width: 440, height: 440, transform: "scale(0.4)", transformOrigin: "0 0", ...phoneThemeVars(t) }}
      >
        {weather ? (
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(180deg, #5b86b8 0%, #8fb3d6 45%, #c9b48d 75%, #6f7f5a 100%)" }}
          />
        ) : (
          <div className="pt-fx" />
        )}
        <div className="relative px-5 pt-8">
          <div className="pt-h1 hero-shadow text-[34px] font-semibold leading-tight tracking-[-0.5px] text-white">Rooms</div>
          <div className="glass mt-4 flex items-center gap-3 overflow-hidden rounded-[26px] px-5 py-4">
            <div className="min-w-0 flex-1">
              <div className="text-[20px] font-semibold text-text">Kitchen</div>
              <div className="text-[14px] text-text-dim">2 lights on · 71°</div>
            </div>
            <span
              className="flex h-12 w-12 items-center justify-center rounded-2xl text-white"
              style={{ background: t.palette ? t.palette[t.primary ?? "cyan"] : "#4f79c9" }}
            >
              <Lightbulb size={22} />
            </span>
          </div>
          <div className="glass mt-3 h-16 rounded-[26px]" />
        </div>
        <div className="absolute inset-x-5 bottom-5">
          <div className="glass pt-tabbar flex gap-1 rounded-full p-1.5">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={i === 0 ? "pt-tab active h-11 flex-1 rounded-full bg-[var(--chip-off)]" : "pt-tab h-11 flex-1 rounded-full"}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Bottom sheet for picking the phone's theme. Portaled to <body>, outside
 * the themed root, so the previews (each its own .pt root) don't pick up
 * the current theme's rules, and the sheet itself stays neutral.
 */
export function PhoneThemePicker({ current, onPick, onClose }: { current: string; onPick: (id: string) => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center" style={{ fontFamily: "var(--font-sans)" }}>
      <div className="absolute inset-0 bg-black/55" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-label="Theme"
        className="relative flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[26px] border border-white/10 bg-[#14161d] text-white shadow-2xl"
      >
        <div className="flex items-center gap-3 px-5 pb-3 pt-5">
          <Palette size={20} className="shrink-0 text-white/70" />
          <div className="min-w-0 flex-1">
            <div className="text-lg font-semibold">Theme</div>
            <div className="text-[12.5px] leading-snug text-white/55">The desktop themes, fitted to the phone. Saved on this device.</div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>
        <div className="grid min-h-0 auto-rows-max grid-cols-2 gap-3 overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {PHONE_THEMES.map((t) => {
            const on = t.id === current;
            const accent = t.palette && t.primary ? t.palette[t.primary] : "#4f8ff7";
            return (
              <button
                key={t.id}
                onClick={() => {
                  navigator.vibrate?.(8);
                  onPick(t.id);
                }}
                className="overflow-hidden rounded-2xl border text-left transition-transform active:scale-[0.97]"
                style={{
                  borderColor: on ? accent : "rgba(255,255,255,0.1)",
                  boxShadow: on ? `0 0 0 1px ${accent}, 0 0 20px -6px ${accent}` : undefined,
                }}
              >
                <MiniPhone t={t} />
                <div className="flex items-start gap-2 bg-black/50 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold">{t.name}</div>
                    <div className="truncate text-[10px] uppercase tracking-[0.08em]" style={{ color: accent }}>
                      {t.id === "weather" ? "Original" : t.inspiredBy === "the desktop original" ? "Desktop original" : t.inspiredBy}
                    </div>
                  </div>
                  {on && (
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-black" style={{ background: accent }}>
                      <Check size={13} strokeWidth={3} />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
