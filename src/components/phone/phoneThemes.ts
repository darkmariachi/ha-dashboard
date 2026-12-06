import { useCallback, useEffect, useState } from "react";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource/share-tech-mono";
import "@fontsource/rajdhani/500.css";
import "@fontsource/rajdhani/700.css";
import "@fontsource/righteous";
import "@fontsource/pacifico";
import "@fontsource-variable/outfit";
import "@fontsource/bebas-neue";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/500.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow/700.css";
import "@fontsource/barlow-condensed/500.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource-variable/cinzel";
import "@fontsource/uncial-antiqua";
import "@fontsource-variable/nunito";
import "@fontsource-variable/josefin-sans";
import "@fontsource/anton";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/dm-sans";
import "@fontsource/pirata-one";
import "./themes-phone.css";
import "./themes-phone-buttons.css";
import { DESKTOP_THEMES, type Palette } from "../desktop/themes";

/**
 * Phone themes: the desktop themes, re-fitted for a one-column phone
 * layout (themes-phone.css), plus "Weather", the original frosted glass
 * over a live weather photo. They share the desktop palettes, so a new
 * desktop theme shows up here too, styled from its palette alone until it
 * gets its own phone CSS. The choice is per device.
 */

export interface PhoneTheme {
  id: string;
  name: string;
  inspiredBy: string;
  tagline: string;
  /** Absent for Weather, which keeps the app's own tokens. */
  palette?: Palette;
  primary?: keyof Palette;
  /** Light background: dark hero text, softer shadows. */
  light: boolean;
}

export const WEATHER_THEME: PhoneTheme = {
  id: "weather",
  name: "Weather",
  inspiredBy: "the original",
  tagline: "Frosted glass over a live weather photo, dark after sunset",
  light: false,
};

/** Relative luminance of a #rrggbb color (0 black … 1 white). */
function luminance(hex: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export const PHONE_THEMES: PhoneTheme[] = [
  WEATHER_THEME,
  ...DESKTOP_THEMES.map((t) => ({
    id: t.id,
    name: t.name,
    inspiredBy: t.inspiredBy === "the original" ? "the desktop original" : t.inspiredBy,
    tagline: t.tagline,
    palette: t.palette,
    primary: t.primary,
    light: luminance(t.palette.bg) > 0.4,
  })),
];

/** The CSS variables a theme sets on the phone root: the app's own tokens
 * (so every shared card and sheet follows), plus the desktop dx-* ones the
 * theme CSS reads. */
export function phoneThemeVars(t: PhoneTheme): React.CSSProperties | undefined {
  const p = t.palette;
  if (!p || !t.primary) return undefined;
  const primary = p[t.primary];
  const mix = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;
  const vars: Record<string, string> = {
    "--color-bg": p.bg,
    "--color-surface": p.raise,
    "--color-surface-hover": `color-mix(in srgb, ${p.text} 7%, ${p.raise})`,
    "--color-border": p.line,
    "--color-text": p.text,
    "--color-text-dim": p.dim,
    "--color-chip": mix(p.text, 6),
    "--color-chip-hover": mix(p.text, 11),
    "--color-accent": primary,
    "--color-accent-soft": mix(primary, 16),
    "--glass": p.panel,
    "--glass-edge": p.line,
    "--glass-highlight": t.light ? "rgba(255, 255, 255, 0.7)" : "rgba(255, 255, 255, 0.04)",
    "--glass-shadow": t.light
      ? "0 10px 26px -16px rgba(40, 60, 90, 0.45), 0 1px 3px rgba(40, 60, 90, 0.08)"
      : "0 12px 30px -16px rgba(0, 0, 0, 0.85)",
    "--tint-strength": t.light ? "22%" : "9%",
    "--chip-off": mix(p.text, 9),
    "--color-dx-bg": p.bg,
    "--color-dx-panel": p.panel,
    "--color-dx-raise": p.raise,
    "--color-dx-line": p.line,
    "--color-dx-text": p.text,
    "--color-dx-dim": p.dim,
    "--color-dx-faint": p.faint,
    "--color-dx-cyan": p.cyan,
    "--color-dx-pink": p.pink,
    "--color-dx-violet": p.violet,
    "--color-dx-amber": p.amber,
    "--color-dx-green": p.green,
    "--color-dx-red": p.red,
    "--color-dx-primary": primary,
  };
  return vars as React.CSSProperties;
}

const KEY = "ha-dashboard:phone-theme";

function find(id: string | null) {
  return PHONE_THEMES.find((t) => t.id === id) ?? WEATHER_THEME;
}

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** The chosen phone theme (remembered per device) and a setter. Also keeps
 * the browser chrome (status bar, overscroll) in the theme's color. */
export function usePhoneTheme() {
  const [theme, setThemeState] = useState(() => find(stored()));

  const setTheme = useCallback((id: string) => {
    const t = find(id);
    try {
      localStorage.setItem(KEY, t.id);
    } catch {
      /* private mode: just this visit */
    }
    setThemeState(t);
  }, []);

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const prevMeta = meta?.content;
    const prevBg = document.body.style.backgroundColor;
    if (theme.palette) {
      if (meta) meta.content = theme.palette.bg;
      document.body.style.backgroundColor = theme.palette.bg;
    }
    return () => {
      if (meta && prevMeta !== undefined) meta.content = prevMeta;
      document.body.style.backgroundColor = prevBg;
    };
  }, [theme]);

  return { theme, setTheme };
}
