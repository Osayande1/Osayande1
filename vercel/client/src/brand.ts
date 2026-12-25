import type { CSSProperties } from "react";

/**
 * Premium Architectural Blue & White — the ARCHSPHERE identity around the
 * official logo (Phase 4: Settings and menu first).
 *
 * Architectural White #F7FAFF · Deep Architectural Blue #102A56 ·
 * Precision Blue #2563EB · Soft Blueprint Blue #E8F1FF ·
 * Professional Navy #172B4D · Steel Blue #526985 · Technical Mist #DCE6F2.
 *
 * Applied as scoped token overrides so a surface outside the app frame
 * (launch page, sheets) speaks the same identity in both themes — light
 * on Architectural White, dark on Deep Architectural Blue. Phase 7:
 * these values mirror theme.css exactly; there is no second palette.
 */
export function blueWhiteVars(theme: "light" | "dark"): CSSProperties {
  const vars = theme === "dark"
    ? {
        "--bg": "#0A1F42",
        "--surface": "#102A56",
        "--surface-2": "#16335F",
        "--surface-3": "#1D4076",
        "--text": "#F7FAFF",
        "--dim": "#B9CBE4",
        "--faint": "#8FA8C8",
        "--border": "#27497A",
        "--border-strong": "#3D639C",
        "--accent": "#2563EB",
        "--on-accent": "#FFFFFF",
        "--accent-soft": "#8FB6FF",
        "--accent-strong": "#1D4ED8",
        "--ink": "#0A1F42",
        "--ink-2": "#102A56",
      }
    : {
        "--bg": "#F7FAFF",
        "--surface": "#FFFFFF",
        "--surface-2": "#E8F1FF",
        "--surface-3": "#DCE6F2",
        "--text": "#172B4D",
        "--dim": "#526985",
        "--faint": "#5F7592",
        "--border": "#DCE6F2",
        "--border-strong": "#B9CBE4",
        "--accent": "#2563EB",
        "--on-accent": "#FFFFFF",
        "--accent-soft": "#1D4ED8",
        "--accent-strong": "#1D4ED8",
        "--ink": "#E8F1FF",
        "--ink-2": "#DCE6F2",
      };
  return vars as CSSProperties;
}
