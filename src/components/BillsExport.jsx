// "Download bills" on the Bills screen — every bill raised on one day or across a date range,
// as an Excel workbook (GET /api/owner/:rId/bills/export.xlsx). The workbook has a day-wise
// summary, one row per bill and one row per dish. Days are India time, as on the bill list.

import { useState } from "react";
import { Download } from "lucide-react";

import { ownerApi } from "@/api/owner.api";
import { useToast } from "@/components/Toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

const MAX_DAYS = 366;
const DAY_MS = 86_400_000;

// "YYYY-MM-DD" for a moment, in India time.
const istDay = (d) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const shift = (ymd, days) => istDay(new Date(new Date(`${ymd}T12:00:00+05:30`).getTime() + days * DAY_MS));
const spanDays = (from, to) =>
  Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / DAY_MS) + 1;

function presets(today) {
  return [
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: shift(today, -1), to: shift(today, -1) },
    { label: "Last 7 days", from: shift(today, -6), to: today },
    { label: "This month", from: `${today.slice(0, 8)}01`, to: today },
  ];
}

function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function BillsExport({ restaurantId }) {
  const toast = useToast();
  const today = istDay(new Date());
  const [mode, setMode] = useState("single"); // "single" | "range"
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const end = mode === "single" ? from : to;
  let problem = "";
  if (!from || !end) problem = "Choose a date.";
  else if (from > today || end > today) problem = "Dates can't be in the future.";
  else if (end < from) problem = "The end date must be on or after the start date.";
  else if (spanDays(from, end) > MAX_DAYS) problem = `Choose a range of ${MAX_DAYS} days or fewer.`;

  const pick = (p) => {
    setError("");
    setFrom(p.from);
    setTo(p.to);
    setMode(p.from === p.to ? "single" : "range");
  };

  const download = async () => {
    if (problem) return;
    setBusy(true);
    setError("");
    try {
      const { blob, filename } = await ownerApi.downloadBillsExcel(restaurantId, { from, to: end });
      saveFile(blob, filename ?? `bills-${from}${end !== from ? `-to-${end}` : ""}.xlsx`);
      toast.success("Bills downloaded");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const active = presets(today).find((p) => p.from === from && p.to === end);

  return (
    <Card className="flex flex-col gap-4 p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-ds-p50 text-ds-p700">
            <Download className="h-5 w-5" />
          </span>
          <div>
          <h2 className="text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">Download bills in Excel</h2>
          <p className="text-sm leading-snug text-ds-text3">
            Every bill raised on the day or days you choose — with a day-wise summary, each bill&rsquo;s
            charges, and the dishes on it.
          </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {presets(today).map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => pick(p)}
              className={cn(
                "h-10 rounded-full border px-3 text-sm font-medium transition-colors",
                active?.label === p.label
                  ? "border-ds-p500 bg-ds-p500 font-semibold text-white"
                  : "border-ds-border bg-ds-n0 text-ds-text2 hover:border-ds-p200 hover:bg-ds-p50 hover:text-ds-p700",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div role="radiogroup" aria-label="Dates" className="flex rounded-xl bg-ds-n75 p-1">
            {[
              { value: "single", label: "Single day" },
              { value: "range", label: "Date range" },
            ].map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={mode === m.value}
                onClick={() => {
                  setMode(m.value);
                  if (m.value === "range" && to < from) setTo(from);
                }}
                className={cn(
                  "h-10 rounded-lg px-4 text-sm font-semibold transition-colors",
                  mode === m.value ? "bg-ds-p500 text-white" : "text-ds-text2 hover:text-ds-text",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <Label htmlFor="bills-from">{mode === "single" ? "Date" : "From"}</Label>
            <Input
              id="bills-from"
              type="date"
              value={from}
              max={today}
              onChange={(e) => setFrom(e.target.value)}
              className="w-44"
            />
          </div>
          {mode === "range" ? (
            <div className="space-y-1">
              <Label htmlFor="bills-to">To</Label>
              <Input
                id="bills-to"
                type="date"
                value={to}
                min={from}
                max={today}
                onChange={(e) => setTo(e.target.value)}
                className="w-44"
              />
            </div>
          ) : null}

          <Button type="button" size="lg" onClick={download} disabled={busy || Boolean(problem)}>
            <Download />
            {busy ? "Preparing…" : "Download Excel"}
          </Button>
        </div>

        {problem || error ? <p className="text-sm text-ds-e700">{error || problem}</p> : null}
    </Card>
  );
}
