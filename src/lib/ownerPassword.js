// Owner mobile + password rules. Keep in step with passwordRule / mobileSchema in
// yulo_backend/server/routes/owner/auth.routes.js.

export const PHONE_RE = /^[6-9]\d{9}$/;

/** "+91 98765-43210" / "098765 43210" → "9876543210" (as typed, at most 10 digits). */
export function normalizePhone(raw) {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length > 10 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/** The first rule a new password breaks, or "". */
export function passwordError(pw) {
  if (pw.length < 8) return "Password must be at least 8 characters";
  if (pw.length > 64) return "Password must be at most 64 characters";
  const missing = [];
  if (!/[a-z]/.test(pw)) missing.push("a lowercase letter");
  if (!/[A-Z]/.test(pw)) missing.push("an uppercase letter");
  if (!/\d/.test(pw)) missing.push("a number");
  if (!/[^A-Za-z0-9]/.test(pw)) missing.push("a special character");
  return missing.length ? `Password needs ${missing.join(", ")}` : "";
}

export const PASSWORD_HINT = "8+ characters with uppercase, lowercase, a number and a special character.";
