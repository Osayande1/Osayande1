import type { ReactNode } from "react";
// VERCEL PORT ONLY: the official logo travels as base64 data URIs from
// ./logo-images (generated from the Space's .jpg files) instead of binary
// imports, because the GitHub snapshot push accepts UTF-8 text only.
import { archsphereLogo, archsphereLogoCompact } from "./logo-images";

export type AppIconName =
  | "home" | "projects" | "intelligence" | "site" | "studio" | "engineering"
  | "build" | "connect" | "twin" | "roadmap" | "admin" | "more" | "plus"
  | "search" | "bell" | "help" | "layers" | "record" | "documents"
  | "inspector" | "check" | "alert" | "money" | "schedule" | "model"
  | "external" | "chevron" | "close" | "menu" | "focus" | "grid"
  | "user" | "building" | "shield" | "globe" | "palette" | "info" | "lock";

const PATHS: Record<AppIconName, ReactNode> = {
  home: <><path d="m3 11 9-8 9 8" /><path d="M5 9.5V21h14V9.5" /><path d="M9.5 21v-6h5v6" /></>,
  projects: <><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4l2 2.5h7A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5Z" /><path d="M3 10h18" /></>,
  intelligence: <><path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7Z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z" /><path d="M5 16l.6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6Z" /></>,
  site: <><path d="M12 21s7-5.1 7-11a7 7 0 1 0-14 0c0 5.9 7 11 7 11Z" /><circle cx="12" cy="10" r="2.6" /><path d="M4 21h16" /></>,
  studio: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z" /><path d="m4 7.5 8 4.5 8-4.5" /><path d="M12 12v9" /></>,
  engineering: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5Z" /><circle cx="12" cy="12" r="1" /></>,
  build: <><path d="M4 17a8 8 0 0 1 6-7.8V5h4v4.2A8 8 0 0 1 20 17" /><path d="M2.5 17h19v3h-19Z" /><path d="M10 9.2V17M14 9.2V17" /></>,
  connect: <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 20c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="17" cy="9" r="2.5" /><path d="M16.5 15.2c2.2.3 3.7 1.9 4.2 4.3" /></>,
  twin: <><circle cx="12" cy="12" r="3.2" /><ellipse cx="12" cy="12" rx="9" ry="4.2" transform="rotate(-24 12 12)" /><circle cx="19.5" cy="7" r="1.4" /></>,
  roadmap: <><circle cx="6" cy="19" r="2.5" /><circle cx="18" cy="5" r="2.5" /><path d="M8.5 19H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" /></>,
  admin: <><path d="M5 6h8M17 6h2M5 12h3M12 12h7M5 18h10M19 18h0" /><circle cx="15" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></>,
  more: <><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 5 5" /></>,
  bell: <><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15Z" /><path d="M10 21a2.2 2.2 0 0 0 4 0" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.2A2.7 2.7 0 1 1 12 12v1.5" /><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5Z" /><path d="m3 13 9 5 9-5" /></>,
  record: <><path d="M6 3h9l4 4v14H6Z" /><path d="M15 3v4h4M9 12h6M9 16h6" /></>,
  documents: <><path d="M7 3h7l4 4v14H7Z" /><path d="M14 3v4h4M4 7v14h13" /></>,
  inspector: <><circle cx="11" cy="11" r="6" /><path d="m15.5 15.5 5 5M11 8v6M8 11h6" /></>,
  check: <path d="m4.5 12.5 5 5L20 6.5" />,
  alert: <><path d="M12 3 22 20H2Z" /><path d="M12 9v5M12 17.2v.3" /></>,
  money: <><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="3" /><path d="M6.5 9.5h.01M17.5 14.5h.01" /></>,
  schedule: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18M7 14h4M7 17h7" /></>,
  model: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9M8 5.2l8 4.5M8 18.8l8-4.5" /></>,
  external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M19 13v7H5V5h7" /></>,
  chevron: <path d="m9 5 7 7-7 7" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  focus: <><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /><circle cx="12" cy="12" r="3" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>,
  user: <><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5" /></>,
  building: <><path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16" /><path d="M15 9h3a1.5 1.5 0 0 1 1.5 1.5V21" /><path d="M3 21h18" /><path d="M8.5 7h3M8.5 11h3M8.5 15h3" /></>,
  shield: <><path d="M12 3l7 2.6V11c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V5.6Z" /><path d="m9 11.5 2.2 2.2L15.5 9.5" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.7 2.6 4 5.7 4 9s-1.3 6.4-4 9c-2.7-2.6-4-5.7-4-9s1.3-6.4 4-9Z" /></>,
  palette: <><circle cx="12" cy="12" r="9" /><circle cx="8" cy="10" r="1.3" fill="currentColor" stroke="none" /><circle cx="12" cy="7.5" r="1.3" fill="currentColor" stroke="none" /><circle cx="16" cy="10" r="1.3" fill="currentColor" stroke="none" /><path d="M12 21c4.5 0 9-3.6 9-9" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><circle cx="12" cy="7.8" r="1.1" fill="currentColor" stroke="none" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /><circle cx="12" cy="15.2" r="1.4" fill="currentColor" stroke="none" /></>,
};

export function AppIcon({ name, className = "h-5 w-5" }: { name: AppIconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[name]}
    </svg>
  );
}

export function divisionIcon(id: string): AppIconName {
  switch (id) {
    case "intelligence": return "intelligence";
    case "site": return "site";
    case "studio": return "studio";
    case "engineering": return "engineering";
    case "build": return "build";
    case "connect": return "connect";
    case "twin": return "twin";
    default: return "grid";
  }
}

/**
 * The official ARCHSPHERE logo — the founder's exact image: a silver-and-blue
 * letter A with small white buildings inside it, in front of a blue globe
 * with a silver orbit ring, above ARCH (white) SPHERE (blue) and the tagline
 * "ARCHITECTURE. INTELLIGENCE. ENGINEERING. CONSTRUCTION."
 *
 * The image carries its own deep-blue ground, so it is always shown whole —
 * never cropped, never distorted (height follows the 3:2 image) — as a
 * deep-blue plate that stays clear and readable on light and dark surfaces
 * alike, from splash size down to header size. Callers set the width only.
 * One component everywhere: splash, landing header, sign-in and app header.
 */
export function BrandMark({ className = "w-36", decorative = false, variant = "full" }: {
  className?: string; decorative?: boolean;
  /* "full" keeps the tagline (splash size only, where it is readable);
     "compact" is the emblem + ARCHSPHERE wordmark without the tiny
     tagline, for headers — clear and readable at small sizes. */
  variant?: "full" | "compact";
}) {
  const compact = variant === "compact";
  return (
    <img decoding="async" src={compact ? archsphereLogoCompact : archsphereLogo}
      width={compact ? 1420 : 1536} height={compact ? 735 : 1024} draggable={false}
      alt={decorative ? "" : "ARCHSPHERE — Architecture. Intelligence. Engineering. Construction."}
      /* Phase 5 — flat logo chip: no glow shadow, no accent ring. The
         Deep Architectural Blue tile is the mark; nothing around it. */
      className={`${className} h-auto shrink-0 select-none rounded-xl bg-[#102A56]`} />
  );
}
