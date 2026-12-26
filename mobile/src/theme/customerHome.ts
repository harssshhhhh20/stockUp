export const freshMarket = {
  primary: "#261C15",
  pressed: "#3E2F24",
  accent: "#C5D86D",
  flame: "#F05D23",
  tint: "#E4E6C3",
  background: "#F7F7F2",
  surface: "#FFFFFF",
  ink: "#261C15",
  muted: "#675C51",
  border: "#DFDFCF",
  success: "#24834D",
  successBackground: "#E6F5EA",
  warning: "#B77916",
  warningBackground: "#FFF2D6",
  error: "#B42318",
  errorBackground: "#FEECEB",
  paper: "#FCFAF2",
} as const;

export const homeColor = {
  plum: freshMarket.primary,
  canvas: freshMarket.background,
  gold: freshMarket.accent,
  ink: freshMarket.ink,
  muted: freshMarket.muted,
  white: freshMarket.surface,
  sage: freshMarket.tint,
  divider: freshMarket.border,
  error: freshMarket.error,
} as const;

export const homeFont = {
  body: "Manrope_400Regular",
  semibold: "Manrope_600SemiBold",
  bold: "Manrope_700Bold",
  emphasis: "Manrope_600SemiBold",
  display: "Manrope_700Bold",
} as const;
