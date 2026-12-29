/* One-tap deep link from Home (quick actions) into an exact section
 * inside a project division. The tap records where to land; the
 * workspace consumes it once the division has rendered and scrolls
 * that section into view — so a feature is never "somewhere below
 * the drawings" again. Session-scoped: a stale target never survives
 * into a later visit. */

export type PendingSection = {
  projectId: number;
  tab: string;
  sectionId: string;
  /** Landed on when the primary section does not exist for this
      project (e.g. the Test House render gallery). */
  fallbackId?: string;
};

const KEY = "archsphere-pending-section";

export function setPendingSection(target: PendingSection) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(target));
  } catch {
    /* private mode: the division still opens, just at its top */
  }
}

export function peekPendingSection(): PendingSection | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingSection;
    return typeof parsed?.sectionId === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function clearPendingSection() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
