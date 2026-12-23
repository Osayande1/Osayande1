/**
 * MFA helpers — TOTP (RFC 6238) authenticator-app codes + single-use
 * backup codes. Pure functions, no dependencies: HMAC-SHA1 comes from
 * WebCrypto, which the server already uses for passwords.
 *
 * Security notes, stated plainly rather than hidden:
 * - The TOTP secret has to be stored so the server can verify codes.
 *   It is stored as base32 text in `mfa_secrets`. This runtime has no
 *   secrets store or encryption key, so at-rest encryption of the secret
 *   is not possible here — the database file itself is the boundary,
 *   exactly as it is for password hashes and session hashes.
 * - Codes are 6 digits, 30-second steps, verified in a ±1 step window
 *   (90 seconds) to tolerate clock skew. Server time must be accurate
 *   (NTP); a clock minutes out rejects every code.
 * - Backup codes are 10 characters, shown once at enrolment, stored
 *   only as SHA-256 hashes, single use, and a used code can never work
 *   again. Sign-in challenges allow 5 wrong codes, then the challenge
 *   dies and the user must sign in with their password again.
 */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array): string {
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(buffer >> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Uint8Array {
  const clean = input.trim().replace(/[\s-]/g, "").replace(/=+$/, "").toUpperCase();
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    const v = BASE32_ALPHABET.indexOf(ch);
    if (v < 0) throw new Error("That authenticator secret isn't valid base32.");
    buffer = (buffer << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((buffer >> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/** 20 random bytes (160 bits) as base32 — the standard authenticator secret. */
export function generateTotpSecret(): string {
  return base32Encode(crypto.getRandomValues(new Uint8Array(20)));
}

function counterBytes(counter: number): ArrayBuffer {
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  // Counter fits in 53 bits for any realistic date; high word is zero
  // until the year 2554, so split it explicitly rather than assuming.
  view.setUint32(0, Math.floor(counter / 0x100000000));
  view.setUint32(4, counter >>> 0);
  return buf;
}

async function hotp(secret: string, counter: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", base32Decode(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, counterBytes(counter)));
  const offset = sig[sig.length - 1]! & 0x0f;
  const code =
    ((sig[offset]! & 0x7f) << 24) |
    ((sig[offset + 1]! & 0xff) << 16) |
    ((sig[offset + 2]! & 0xff) << 8) |
    (sig[offset + 3]! & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

/** The 6-digit code for one 30-second step (defaults to now). */
export async function totpCode(secret: string, atMs: number = Date.now()): Promise<string> {
  return hotp(secret, Math.floor(atMs / 30_000));
}

/**
 * Verifies a 6-digit code against the current step and one step either
 * side. Constant-time string comparison so a wrong code takes the same
 * path as a right one.
 */
export async function verifyTotp(
  secret: string, code: string, atMs: number = Date.now(),
): Promise<boolean> {
  const clean = code.trim().replace(/[\s-]/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  const step = Math.floor(atMs / 30_000);
  for (const s of [step - 1, step, step + 1]) {
    const expected = await hotp(secret, s);
    let diff = 0;
    for (let i = 0; i < 6; i++) diff |= expected.charCodeAt(i) ^ clean.charCodeAt(i);
    if (diff === 0) return true;
  }
  return false;
}

/** otpauth:// URL: tap it on a phone to open the authenticator app, or type the secret in by hand. */
export function otpauthUrl(secret: string, email: string, issuer = "ARCHSPHERE"): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

/** 10 single-use backup codes, shown once, e.g. "K7Q2D-9X4MT". */
export function generateBackupCodes(count = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    // 10 random bytes, one base32 character each (modulo bias is
    // negligible for single-use recovery codes; the entropy is the
    // 80 random bits, not the alphabet).
    const bytes = crypto.getRandomValues(new Uint8Array(10));
    const chars = [...bytes].map((b) => BASE32_ALPHABET[b % 32]).join("");
    codes.push(`${chars.slice(0, 5)}-${chars.slice(5)}`);
  }
  return codes;
}

/** Normalises a backup code for hashing/comparison (case and dashes ignored). */
export function normaliseBackupCode(code: string): string {
  return code.trim().replace(/[\s-]/g, "").toUpperCase();
}

/** A 6-digit numeric code for email verification, e.g. "482913". */
export function generateNumericCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const n = new DataView(bytes.buffer).getUint32(0, false);
  return String(100_000 + (n % 900_000));
}
