// Study Copilot AI — design tokens (matches /app/design_guidelines.json)

export const colors = {
  bg: "#0A0A0A",
  surface: "#141518",
  surfaceElevated: "#1D1F24",
  surfaceHighlight: "#282A31",
  text: "#FFFFFF",
  textSecondary: "#94A3B8",
  textTertiary: "#64748B",
  textInverse: "#0A0A0A",
  primary: "#FF3B30",
  primaryGlow: "rgba(255, 59, 48, 0.3)",
  secondary: "#007AFF",
  success: "#34C759",
  warning: "#FFB703",
  error: "#FF3B30",
  info: "#32ADE6",
  border: "#262930",
  borderGlass: "rgba(255, 255, 255, 0.08)",
};

export const ringColors = {
  focus: "#FFB703",
  life: "#007AFF",
  study: "#34C759",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  xxxl: 64,
  screenPad: 24,
  cardPad: 20,
};

export const radius = {
  sm: 8,
  md: 16,
  lg: 24,
  pill: 100,
};

export const fonts = {
  heading: "Outfit",
  headingBold: "OutfitBold",
  body: "DMSans",
  bodyMedium: "DMSansMedium",
  bodyBold: "DMSansBold",
};

export const type = {
  h1: { fontFamily: fonts.headingBold, fontSize: 40, lineHeight: 44, letterSpacing: -1, color: colors.text },
  h2: { fontFamily: fonts.headingBold, fontSize: 30, lineHeight: 34, letterSpacing: -0.5, color: colors.text },
  h3: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 26, letterSpacing: -0.3, color: colors.text },
  h4: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 22, color: colors.text },
  bodyLg: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.text },
  bodySm: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 11, lineHeight: 14, letterSpacing: 1.2, color: colors.textSecondary, textTransform: "uppercase" as const },
  button: { fontFamily: fonts.bodyBold, fontSize: 15, letterSpacing: 0.2, color: colors.text },
};

export const theme = { colors, ringColors, spacing, radius, fonts, type };
export default theme;
