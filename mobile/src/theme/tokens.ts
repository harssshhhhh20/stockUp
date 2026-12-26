import { freshMarket, homeColor, homeFont } from "./customerHome";

export const color = {
  brand: {
    50: homeColor.canvas,
    100: homeColor.sage,
    300: freshMarket.accent,
    500: homeColor.plum,
    600: freshMarket.primary,
    700: freshMarket.pressed,
  },

  marigold: {
    100: "#E8F0F5",
    400: homeColor.gold,
    600: freshMarket.pressed,
  },

  status: {
    positive: { soft: freshMarket.successBackground, base: freshMarket.success, strong: "#1F6D40" },
    attention: { soft: freshMarket.warningBackground, base: freshMarket.warning, strong: "#87570F" },
    urgent: { soft: freshMarket.errorBackground, base: homeColor.error, strong: freshMarket.error },
    info: { soft: "#E8F0F5", base: "#2D5FBE", strong: "#244789" },
    special: { soft: "#E6EEEB", base: "#48665A", strong: "#294D42" },
  },

  neutral: {
    background: homeColor.canvas,
    surface: homeColor.white,
    surfaceMuted: freshMarket.tint,
    border: homeColor.divider,
    borderStrong: "#8B8577",
    ink: homeColor.ink,
    inkMuted: homeColor.muted,
    inkFaint: "#5D5247",
    onBrand: homeColor.white,
  },
} as const;

export const frost = {
  sage: freshMarket.tint,
  clay: freshMarket.accent,
  gold: homeColor.gold,
  panel: freshMarket.background,
  header: homeColor.white,
  chrome: "rgba(255,255,255,0.96)",
  edge: freshMarket.border,
  scrim: "rgba(38,28,21,0.48)",
  dock: freshMarket.pressed,
  selection: freshMarket.tint,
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
    regular: homeFont.body,
    semibold: homeFont.semibold,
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
  hero: { fontSize: 28, lineHeight: 34 },
  h1: { fontSize: 26, lineHeight: 32 },
  h2: { fontSize: 21, lineHeight: 27 },
  h3: { fontSize: 16, lineHeight: 22 },
  body: { fontSize: 15, lineHeight: 22 },
  bodySm: { fontSize: 14, lineHeight: 20 },
  caption: { fontSize: 12, lineHeight: 16 },
  wordmark: { fontSize: 25, lineHeight: 31 },
  navigation: { fontSize: 11, lineHeight: 15 },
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
    shadowColor: freshMarket.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  floating: {
    shadowColor: freshMarket.ink,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 8,
  },
} as const;

export type StatusKey = keyof typeof color.status;
