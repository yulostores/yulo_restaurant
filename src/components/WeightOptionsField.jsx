// Menu form: the weights a dish sold by weight comes in (1 kg, 500 g, 250 g, 100 g or any
// the owner adds), each with its price worked out from the 1 kg price.

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  MAX_WEIGHT_OPTIONS,
  PRESET_WEIGHTS,
  parseWeightInput,
  weightLabel,
  weightPrice,
} from "@/lib/weight";

const help = "text-sm leading-snug text-ds-text3";

/** `weights`: grams, largest first. `kgPrice`: the 1 kg price as typed (may be empty). */
export default function WeightOptionsField({ weights, kgPrice, onChange }) {
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState("g");
  const [error, setError] = useState("");

  const sorted = (list) => [...list].sort((a, b) => b - a);
  const toggle = (grams) =>
    onChange(weights.includes(grams) ? weights.filter((g) => g !== grams) : sorted([...weights, grams]));

  function addCustom() {
    const { grams, error: err } = parseWeightInput(amount, unit);
    if (err) return setError(err);
    if (weights.includes(grams)) return setError(`${weightLabel(grams)} is already added`);
    if (weights.length >= MAX_WEIGHT_OPTIONS) return setError(`Add at most ${MAX_WEIGHT_OPTIONS} weights`);
    setError("");
    setAmount("");
    onChange(sorted([...weights, grams]));
  }

  const price = Number(kgPrice);
  const extras = weights.filter((g) => !PRESET_WEIGHTS.includes(g));

  return (
    <div className="flex flex-col gap-3">
      <span id="menu-weights" className="text-sm font-semibold text-ds-text">Sold in</span>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby="menu-weights">
        {[...PRESET_WEIGHTS, ...extras].map((g) => {
          const on = weights.includes(g);
          const custom = !PRESET_WEIGHTS.includes(g);
          return (
            <button
              key={g}
              type="button"
              aria-pressed={on}
              aria-label={custom ? `Remove ${weightLabel(g)}` : undefined}
              onClick={() => toggle(g)}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold transition-colors active:scale-[.98]",
                on ? "border-ds-p400 bg-ds-p50 text-ds-p700" : "border-ds-border bg-ds-n0 text-ds-text2 hover:bg-ds-n75 hover:text-ds-text",
              )}
            >
              {on && !custom ? <Check className="h-4 w-4" /> : null}
              {weightLabel(g)}
              {custom ? <X className="h-4 w-4" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addCustom();
        }}
      >
        <Input
          aria-label="Other weight"
          inputMode="decimal"
          placeholder="Other, e.g. 750"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value.replace(/[^\d.]/g, ""));
            setError("");
          }}
          className="max-w-[160px]"
        />
        <select
          aria-label="Weight unit"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          className="h-11 rounded-full border border-ds-border bg-ds-n25 px-4 text-sm text-ds-text outline-none hover:border-ds-n500 focus:border-ds-p500 focus:ring-1 focus:ring-ds-p500"
        >
          <option value="g">g</option>
          <option value="kg">kg</option>
        </select>
        <Button type="submit" variant="secondary" disabled={!amount.trim()}>
          <Plus className="h-4 w-4" /> Add weight
        </Button>
      </form>
      {error ? <p role="alert" className="text-sm text-ds-e700">{error}</p> : null}

      {weights.length === 0 ? (
        <p className="text-sm text-ds-e700">Choose at least one weight.</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-ds-border-card">
          <table className="w-full text-sm">
            <caption className="sr-only">Price of each weight</caption>
            <thead className="bg-ds-n50 text-left text-ds-text3">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">Weight</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Guests pay</th>
              </tr>
            </thead>
            <tbody>
              {weights.map((g) => (
                <tr key={g} className="border-t border-ds-border-card">
                  <td className="px-4 py-2 text-ds-text">{weightLabel(g)}</td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums text-ds-text">
                    {price > 0 ? `₹${weightPrice(price, g)}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={help}>
        Worked out from the 1 kg price and rounded to the nearest rupee. Guests choose the weight
        when they order; the first one is picked by default.
      </p>
    </div>
  );
}
