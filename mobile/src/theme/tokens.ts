import { homeColor, homeFont } from "./customerHome";

export const color = {
  brand: {
    50: homeColor.canvas,
    100: homeColor.sage,
    300: "#9DA9A0",
    500: homeColor.plum,
    600: "#533C41",
    700: "#473236",
  },

  marigold: {
    100: "#F4EBCB",
    400: homeColor.gold,
    600: "#755217",
  },

  status: {
    positive: { soft: "#E3F5EA", base: "#2E9E5B", strong: "#1F7A44" },
    attention: { soft: "#FAEDC7", base: "#AB6513", strong: "#744500" },
    urgent: { soft: "#FBE7E5", base: homeColor.error, strong: "#901A13" },
    info: { soft: "#E6EEF6", base: "#3B6EA5", strong: "#2C5480" },
    special: { soft: "#ECEDE3", base: "#676E52", strong: "#434A35" },
  },

  neutral: {
    background: homeColor.canvas,
    surface: homeColor.white,
    surfaceMuted: "#EEEAE0",
    border: homeColor.divider,
    borderStrong: "#94827C",
    ink: homeColor.ink,
    inkMuted: homeColor.muted,
    inkFaint: "#655052",
    onBrand: homeColor.white,
  },
} as const;

export const frost = {
  sage: "#C0CAAD",
  clay: "#B26E63",
  gold: homeColor.gold,
  panel: "rgba(255,252,245,0.64)",
  header: "rgba(255,252,245,0.72)",
  edge: "rgba(255,252,245,0.92)",
  scrim: "rgba(54,35,39,0.44)",
  dock: "rgba(71,50,54,0.96)",
  selection: "rgba(255,252,245,0.08)",
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const font = {
  display: {
    regular: homeFont.display,
    semibold: homeFont.display,
    bold: homeFont.display,
    extrabold: homeFont.display,
  },
  body: {
    regular: homeFont.body,
    medium: homeFont.body,
    semibold: homeFont.semibold,
    bold: homeFont.bold,
  },
  mono: {
    medium: "JetBrainsMono_500Medium",
    semibold: "JetBrainsMono_600SemiBold",
    bold: "JetBrainsMono_700Bold",
  },
} as const;

export const type = {
  hero: { fontSize: 30, lineHeight: 36 },
  h1: { fontSize: 24, lineHeight: 30 },
  h2: { fontSize: 19, lineHeight: 25 },
  h3: { fontSize: 16, lineHeight: 22 },
  body: { fontSize: 15, lineHeight: 22 },
  bodySm: { fontSize: 13, lineHeight: 19 },
  caption: { fontSize: 11.5, lineHeight: 15 },
} as const;

/**
 * Phone-first, but on a tablet or a wide web window the content column stops
 * growing so lines stay readable instead of stretching edge to edge.
 */
export const layout = {
  maxContentWidth: 620,
} as const;

export const shadow = {
  card: {
    shadowColor: "#141914",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  floating: {
    shadowColor: "#141914",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 8,
  },
} as const;

export type StatusKey = keyof typeof color.status;
