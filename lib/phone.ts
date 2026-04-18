/** Normalize to E.164-ish string for storage keys (Sendblue uses +1…). */
export function normalizePhoneE164(input: string): string {
  const t = input.trim().replace(/\s/g, "");
  if (t.startsWith("+")) return t;
  const digits = t.replace(/\D/g, "");
  if (digits.length >= 10) return `+${digits}`;
  return t;
}
