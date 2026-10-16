/* Audit Analytics — Design System v2 (zero new runtime deps)
 * Token layer: type scale, spacing, radii, elevation, focus rings,
 * semantic roles (severity, disposition, workflow state, experimental/available/missing).
 * Light theme, data-dense "ledger" aesthetic. Reduced-motion support included.
 * These tokens are consumed by the v2 component layer (replacing components/ui.tsx).
 */

export const theme = {
  colors: {
    ink: "#1b2430",
    inkSoft: "#526071",
    inkMuted: "#7c8794",
    navy: "#172231",
    navySoft: "#233143",
    indigo: "#5146a5",
    indigoDark: "#403783",
    indigoWash: "#eeedfb",
    canvas: "#f4f3ef",
    surface: "#ffffff",
    surfaceSoft: "#faf9f6",
    line: "#e3e2dd",
    lineStrong: "#d1d2ce",
    green: "#26734d",
    greenWash: "#eaf5ee",
    amber: "#a66316",
    amberWash: "#fff5e4",
    red: "#a8403b",
    redWash: "#fff0ef",
  },
  typography: {
    fontFamily: `"Inter", ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
    fontMono: `"SFMono-Regular", Consolas, "Liberation Mono", monospace`,
    sizeBase: "14px",
    lineHeight: 1.5,
    headingLetterSpacing: "-.015em",
    eyebrow: { size: "10px", weight: 800, spacing: ".14em", case: "uppercase" },
  },
  spacing: {
    xs: "4px",
    sm: "8px",
    md: "12px",
    lg: "16px",
    xl: "24px",
    xxl: "34px",
    xxxl: "54px",
  },
  radii: {
    sm: "6px",
    md: "8px",
    lg: "10px",
    full: "999px",
  },
  elevation: {
    shadow: "0 12px 34px rgba(30, 38, 49, 0.06)",
    shadowSmall: "0 3px 12px rgba(30, 38, 49, 0.06)",
    shadowLarge: "0 24px 70px rgba(15, 22, 31, 0.25)",
    shadowDrawer: "-18px 0 50px rgba(15, 22, 31, 0.22)",
  },
  focus: {
    ring: "3px solid rgba(81, 70, 165, .28)",
    offset: "2px",
  },
  semantic: {
    severity: {
      high: { border: "#efc8c5", bg: "#fff0ef", text: "#a8403b" },
      medium: { border: "#f0d9ad", bg: "#fff5e4", text: "#a66316" },
      low: { border: "#e3e2dd", bg: "#f4f3ef", text: "#7c8794" },
    },
    disposition: {
      open: { color: "#5146a5" },
      cleared: { color: "#26734d" },
      followUp: { color: "#a66316" },
      selected: { color: "#26734d" },
    },
    workflowState: {
      current: { color: "#5146a5" },
      complete: { color: "#26734d" },
      blocked: { color: "#a66316" },
      notStarted: { color: "#7c8794" },
    },
    experimental: { label: "experimental", border: "#d9d6ed", bg: "#fbfaff", text: "#5146a5" },
    available: { label: "available", border: "#c9e3d2", bg: "#eaf5ee", text: "#26734d" },
    missing: { label: "missing", border: "#f0d9ad", bg: "#fff5e4", text: "#a66316" },
  },
  reducedMotion: {
    transitionDuration: "0.16s",
    transitionTiming: "ease",
  },
} as const;

export type ThemeTokens = typeof theme;
