// Dishes sold by weight (sweets, dry fruits…). The owner enters the 1 kg price and the
// weights it is sold in (grams); each weight's price is worked out from the 1 kg price,
// rounded to the nearest rupee. Must match yulo_backend services/portion.service.js.

export const PRESET_WEIGHTS = [1000, 500, 250, 100];
export const MIN_WEIGHT_GRAMS = 10;
export const MAX_WEIGHT_GRAMS = 50000;
export const MAX_WEIGHT_OPTIONS = 8;

export const isSoldByWeight = (item) => Array.isArray(item?.weightOptions) && item.weightOptions.length > 0;

/** 1000 → "1 kg", 1500 → "1.5 kg", 250 → "250 g". */
export const weightLabel = (grams) =>
  grams >= 1000 ? `${Math.round((grams / 1000) * 1000) / 1000} kg` : `${grams} g`;

/** The price of `grams` at `kgPrice` per kg: nearest rupee, at least ₹1. */
export const weightPrice = (kgPrice, grams) => Math.max(1, Math.round((Number(kgPrice) * grams) / 1000));

/** The 1 kg price a dish is charged at (a discounted price wins). */
export const kgPriceOf = (item) => item.effectivePrice ?? item.discountedPrice ?? item.sellingPrice ?? 0;

/** "500" + "g" or "1.5" + "kg" → grams, or an error message. */
export function parseWeightInput(amount, unit) {
  const n = Number(String(amount).trim());
  if (!String(amount).trim() || !Number.isFinite(n) || n <= 0) return { error: "Enter a weight" };
  const grams = unit === "kg" ? n * 1000 : n;
  if (!Number.isInteger(grams)) return { error: "Use whole grams" };
  if (grams < MIN_WEIGHT_GRAMS || grams > MAX_WEIGHT_GRAMS) {
    return { error: `Between ${MIN_WEIGHT_GRAMS} g and ${MAX_WEIGHT_GRAMS / 1000} kg` };
  }
  return { grams };
}

/** Line id for one weight of a dish in a cart ("<itemId>:500g"); the API gets portion "500g". */
export const weightPortion = (grams) => `${grams}g`;
