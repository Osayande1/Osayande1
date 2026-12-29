/* One-tap question handoff from Home's Intelligence entry into the
 * Intelligence chat room. The tap records the question; the chat
 * consumes it once, as the draft in its own input — never sent
 * automatically, so nothing is asked (or spent) without the user
 * seeing it first. Session-scoped: a stale draft never survives
 * into a later visit. */

const KEY = "archsphere-intelligence-draft";

export function setPendingQuestion(text: string) {
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    /* private mode: the chat still opens, just without the draft */
  }
}

export function takePendingQuestion(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY);
    return raw;
  } catch {
    return null;
  }
}
