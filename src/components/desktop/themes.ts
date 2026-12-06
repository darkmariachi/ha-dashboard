import { useCallback, useState } from "react";
import { C } from "./ui";

/**
 * Desktop themes. Each one swaps the palette (the dx-* tokens and the C
 * object used for SVG / inline colors) and, through `data-dx-theme` on the
 * root, its own CSS in themes.css: fonts, panel shapes, borders, title
 * treatment and background effects. The color slots keep their names
 * (cyan, pink…) but each theme fills them with its own six accents.
 */

export interface Palette {
  bg: string;
  panel: string;
  raise: string;
  line: string;
  text: string;
  dim: string;
  faint: string;
  cyan: string;
  pink: string;
  violet: string;
  amber: string;
  green: string;
  red: string;
}

export interface DesktopTheme {
  id: string;
  name: string;
  /** What it's styled after, for the picker. */
  inspiredBy: string;
  tagline: string;
  palette: Palette;
  /** The accent the chrome (active nav, panel ticks, logo) uses. */
  primary: keyof Palette;
  /** The logo tile's letter(s). */
  mark: string;
}

export const DESKTOP_THEMES: DesktopTheme[] = [
  {
    id: "neon",
    name: "Neon Ops",
    inspiredBy: "the original",
    tagline: "Dark console, cyan and magenta glow",
    primary: "cyan",
    mark: "H",
    palette: {
      bg: "#06070c",
      panel: "#0d0f18",
      raise: "#141725",
      line: "rgba(255, 255, 255, 0.07)",
      text: "#e9ebf7",
      dim: "#7f84a0",
      faint: "#484c66",
      cyan: "#21e6f2",
      pink: "#ff2fa8",
      violet: "#a35bff",
      amber: "#ffb020",
      green: "#2ef2a3",
      red: "#ff4d6d",
    },
  },
  {
    id: "netrunner",
    name: "Netrunner",
    inspiredBy: "Cyberpunk 2077",
    tagline: "Hazard yellow, cut corners, scanlines and glitch",
    primary: "amber",
    mark: "//",
    palette: {
      bg: "#07080b",
      panel: "#0e0f14",
      raise: "#16171e",
      line: "rgba(252, 238, 10, 0.13)",
      text: "#eceadf",
      dim: "#8f8c78",
      faint: "#4d4b3e",
      cyan: "#00f0ff",
      pink: "#ff2a6d",
      violet: "#c64bff",
      amber: "#fcee0a",
      green: "#05ffa1",
      red: "#ff3b3b",
    },
  },
  {
    id: "vice",
    name: "Ocean Drive",
    inspiredBy: "GTA Vice City",
    tagline: "Miami sunset, palm-pink and teal, synthwave grid",
    primary: "pink",
    mark: "V",
    palette: {
      bg: "#140a26",
      panel: "rgba(28, 12, 48, 0.93)",
      raise: "#2a1747",
      line: "rgba(255, 120, 200, 0.16)",
      text: "#fff1fb",
      dim: "#b796c9",
      faint: "#6c5486",
      cyan: "#2de2e6",
      pink: "#ff3f9f",
      violet: "#9b6dff",
      amber: "#ffa53d",
      green: "#3df5b0",
      red: "#ff4365",
    },
  },
  {
    id: "sunshine",
    name: "Sunshine State",
    inspiredBy: "GTA VI",
    tagline: "Dusk over the Keys: sunset gradients, palms, heavy condensed type",
    primary: "pink",
    mark: "S",
    palette: {
      bg: "#140b2b",
      panel: "rgba(22, 10, 40, 0.86)",
      raise: "#2b1545",
      line: "rgba(255, 140, 170, 0.14)",
      text: "#fff4ec",
      dim: "#c5a6c4",
      faint: "#76597f",
      cyan: "#2ee6d6",
      pink: "#ff3d7f",
      violet: "#b46cff",
      amber: "#ffa63d",
      green: "#5cf2a0",
      red: "#ff4d5e",
    },
  },
  {
    id: "tactical",
    name: "Tactical",
    inspiredBy: "Valorant",
    tagline: "Off-white on navy, red slash, hard edges",
    primary: "red",
    mark: "T",
    palette: {
      bg: "#0f1923",
      panel: "#16222e",
      raise: "#1f2d3a",
      line: "rgba(236, 232, 225, 0.1)",
      text: "#ece8e1",
      dim: "#8b978f",
      faint: "#4a5862",
      cyan: "#3fd8c3",
      pink: "#ff7a85",
      violet: "#b38cff",
      amber: "#f2c45a",
      green: "#5fe0a2",
      red: "#ff4655",
    },
  },
  {
    id: "hextech",
    name: "Hextech",
    inspiredBy: "League of Legends",
    tagline: "Gilded frames, deep blue, arcane teal",
    primary: "amber",
    mark: "◆",
    palette: {
      bg: "#010a13",
      panel: "#091428",
      raise: "#0e1d33",
      line: "rgba(200, 170, 110, 0.2)",
      text: "#f0e6d2",
      dim: "#a09b8c",
      faint: "#5b5a56",
      cyan: "#0ac8b9",
      pink: "#cd5c8b",
      violet: "#8f6fd8",
      amber: "#c8aa6e",
      green: "#4fbf87",
      red: "#e84057",
    },
  },
  {
    id: "ocarina",
    name: "Ocarina",
    inspiredBy: "Zelda: Ocarina of Time",
    tagline: "Forest green and gold, stone frames, drifting fairy lights",
    primary: "amber",
    mark: "♪",
    palette: {
      bg: "#08150e",
      panel: "#0f2418",
      raise: "#163121",
      line: "rgba(232, 197, 71, 0.18)",
      text: "#f3ecd2",
      dim: "#a7b292",
      faint: "#56654e",
      cyan: "#6fd3ff",
      pink: "#ff86b8",
      violet: "#a98bff",
      amber: "#e8c547",
      green: "#5ccf6e",
      red: "#e0533d",
    },
  },
  {
    id: "frost",
    name: "Northern Frost",
    inspiredBy: "Skyrim",
    tagline: "Stone and snow, thin Nordic capitals, ruled lines",
    primary: "text",
    mark: "◇",
    palette: {
      bg: "#0b0c0e",
      panel: "rgba(14, 15, 17, 0.86)",
      raise: "#1b1d20",
      line: "rgba(230, 226, 215, 0.13)",
      text: "#e6e2d7",
      dim: "#9b978c",
      faint: "#57554f",
      cyan: "#8fbede",
      pink: "#cf8f8a",
      violet: "#a397cf",
      amber: "#d6b46e",
      green: "#93c48d",
      red: "#c94a3f",
    },
  },
  {
    id: "aero",
    name: "Aero",
    inspiredBy: "Frutiger Aero",
    tagline: "Sky and aqua glass, glossy bubbles, rolling green hills",
    primary: "cyan",
    mark: "❀",
    palette: {
      bg: "#bfe9fb",
      panel: "rgba(255, 255, 255, 0.78)",
      raise: "#e6f6ff",
      line: "rgba(40, 120, 190, 0.18)",
      text: "#0c2f52",
      dim: "#45698c",
      faint: "#8fb0cc",
      cyan: "#0a9ee0",
      pink: "#e0479a",
      violet: "#7058d8",
      amber: "#f09a12",
      green: "#3aae2a",
      red: "#e23c3c",
    },
  },
  {
    id: "vectordelia",
    name: "Vectordelia",
    inspiredBy: "2000s emo flyers",
    tagline: "Black paper, red brush slashes, swallows, swirls and grainy distressed type",
    primary: "red",
    mark: "♥︎",
    palette: {
      bg: "#0a0909",
      panel: "rgba(14, 12, 12, 0.9)",
      raise: "#1a1616",
      line: "rgba(242, 237, 230, 0.1)",
      text: "#f2ede6",
      dim: "#a59c96",
      faint: "#5f5754",
      cyan: "#1fc9b8",
      pink: "#ff2a7a",
      violet: "#a35cff",
      amber: "#f5c542",
      green: "#8fd45a",
      red: "#ff2d3f",
    },
  },
  {
    id: "claude",
    name: "Claude",
    inspiredBy: "Claude",
    tagline: "Cream paper, clay accents, serif type and hand-drawn doodles",
    primary: "pink",
    mark: "✻",
    palette: {
      bg: "#f5f0e8",
      panel: "#fbf9f4",
      raise: "#efe9de",
      line: "rgba(31, 30, 29, 0.1)",
      text: "#1f1e1d",
      dim: "#6b6862",
      faint: "#a6a197",
      cyan: "#2f7f8a",
      pink: "#d97757",
      violet: "#7a68c2",
      amber: "#c08a1e",
      green: "#5b8f4e",
      red: "#c2412d",
    },
  },
];

const KEY = "ha-dashboard:desktop-theme";

function find(id: string | null) {
  return DESKTOP_THEMES.find((t) => t.id === id) ?? DESKTOP_THEMES[0];
}

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Points the shared C palette at a theme (components read it on render). */
function applyPalette(t: DesktopTheme) {
  const p = t.palette;
  Object.assign(C, {
    cyan: p.cyan,
    pink: p.pink,
    violet: p.violet,
    amber: p.amber,
    green: p.green,
    red: p.red,
    dim: p.dim,
    faint: p.faint,
    text: p.text,
    primary: p[t.primary],
  });
}

/** The CSS variables a theme sets on the desktop root. */
export function themeVars(t: DesktopTheme): React.CSSProperties {
  const p = t.palette;
  const vars: Record<string, string> = {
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
    "--color-dx-primary": p[t.primary],
    // The app's own tokens, for reused components (sheets, insights…).
    "--color-bg": p.bg,
    "--color-surface": p.raise,
    "--color-text": p.text,
    "--color-text-dim": p.dim,
    "--color-accent": p[t.primary],
    "--glass": p.panel,
    "--glass-edge": p.line,
  };
  return vars as React.CSSProperties;
}

/** The chosen theme (remembered per browser) and a setter. */
export function useDesktopTheme() {
  const [theme, setThemeState] = useState(() => {
    const t = find(stored());
    applyPalette(t);
    return t;
  });
  const setTheme = useCallback((id: string) => {
    const t = find(id);
    applyPalette(t);
    try {
      localStorage.setItem(KEY, t.id);
    } catch {
      /* private mode: just this visit */
    }
    setThemeState(t);
  }, []);
  const cycle = useCallback(() => {
    setThemeState((cur) => {
      const next = DESKTOP_THEMES[(DESKTOP_THEMES.indexOf(cur) + 1) % DESKTOP_THEMES.length];
      applyPalette(next);
      try {
        localStorage.setItem(KEY, next.id);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);
  return { theme, setTheme, cycle };
}
