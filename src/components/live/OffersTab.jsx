// The Offers tab: every personal offer sent (customer, discount, status, sent time, a countdown
// while it is open, the order it was used on), by IST date range and page, and the offer
// funnel for today / 7 days / 30 days. Status chips move live with `offer_updated`.

import { useState } from "react";
import { Info, Tag } from "lucide-react";

import RevokeOfferButton, { OPEN_OFFER_STATUSES } from "@/components/live/RevokeOfferButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime } from "@/lib/bill";
import { offerErrorText, offerValueText, paiseText } from "@/lib/offerRules";
import { useLiveOffers, useNow, useOfferMetrics } from "@/hooks/owner/useLiveSessions";
import { cn } from "@/lib/utils";

const H2 = "text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 90;

export const OFFER_STATUS_CHIP = {
  sent: { label: "Sent", variant: "info" },
  delivered: { label: "Delivered", variant: "info" },
  viewed: { label: "Viewed", variant: "info" },
  applied: { label: "In cart", variant: "warn" },
  redeemed: { label: "Used", variant: "ok" },
  expired: { label: "Expired", variant: "muted" },
  revoked: { label: "Revoked", variant: "danger" },
};

// API.md → Metrics: how each number is counted.
export const FUNNEL_DEFINITIONS =
  "Counts are over offers sent in the range (IST days, including today). A stage counts every offer that ever reached it, so the funnel never goes up: an offer that was used was also viewed and applied. Conversion = used ÷ sent. Revenue and discount add up the orders the offers were used on, leaving out cancelled orders.";

const istDate = (date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export function defaultRange(now = new Date()) {
  return { from: istDate(new Date(now.getTime() - 29 * DAY_MS)), to: istDate(now) };
}

/** Why a from/to pair can't be used, or null. */
export function rangeError({ from, to }) {
  if (!from || !to) return "Choose both dates.";
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  if (days < 1) return "The start date must be on or before the end date.";
  if (days > MAX_RANGE_DAYS) return `Choose at most ${MAX_RANGE_DAYS} days.`;
  return null;
}

function expiresIn(iso, now) {
  const minutes = Math.ceil((Date.parse(iso) - now) / 60_000);
  if (minutes <= 0) return "ending";
  if (minutes < 60) return `in ${minutes} min`;
  return `in ${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function Funnel({ restaurantId }) {
  const [range, setRange] = useState("today");
  const [showHelp, setShowHelp] = useState(false);
  const { data, isLoading, isError, error } = useOfferMetrics(restaurantId, range);
  const steps = [
    ["Sent", "sent"],
    ["Delivered", "delivered"],
    ["Viewed", "viewed"],
    ["In cart", "applied"],
    ["Used", "redeemed"],
  ];

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={cn(H2, "flex items-center gap-1.5")}>
            Offer results
            <button
              type="button"
              aria-label="How these are counted"
              aria-expanded={showHelp}
              onClick={() => setShowHelp((v) => !v)}
              className="grid h-8 w-8 place-items-center rounded-full text-ds-text3 transition-colors hover:bg-ds-n75 hover:text-ds-text focus:outline-none focus-visible:ring-2 focus-visible:ring-ds-p500"
            >
              <Info className="h-4 w-4" />
            </button>
          </h2>
          <div className="inline-flex rounded-xl bg-ds-n75 p-1" role="group" aria-label="Range">
            {[
              ["today", "Today"],
              ["7d", "7 days"],
              ["30d", "30 days"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={range === key}
                onClick={() => setRange(key)}
                className={cn(
                  "h-10 rounded-lg px-4 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ds-p500",
                  range === key ? "bg-ds-p500 text-white" : "text-ds-text2 hover:text-ds-text",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {showHelp ? (
          <p role="note" className="rounded-xl bg-ds-n25 p-3 text-sm text-ds-text2">
            {FUNNEL_DEFINITIONS}
          </p>
        ) : null}
      </div>
      <div>
        {isLoading ? (
          <div className="h-20 animate-pulse rounded-2xl bg-ds-n75" aria-label="Loading results" />
        ) : isError ? (
          <p className="text-sm text-ds-text3">{offerErrorText(error)}</p>
        ) : (
          <div className="space-y-3" data-testid={`funnel-${range}`}>
            <ol className="grid grid-cols-5 gap-2 sm:gap-4">
              {steps.map(([label, key]) => (
                <li key={key} className="flex flex-col gap-1 rounded-2xl border border-ds-border-card bg-ds-n25 px-3 py-3 sm:px-4">
                  <p className="text-2xl font-bold leading-[1.25] tracking-[-0.24px] text-ds-text tabular-nums">{data[key]}</p>
                  <p className="text-xs text-ds-text3 sm:text-sm">{label}</p>
                </li>
              ))}
            </ol>
            <p className="text-sm text-ds-text2">
              <strong>{Math.round(data.conversionRate * 100)}%</strong> converted · revenue{" "}
              <strong>{paiseText(data.revenuePaise)}</strong> · discount given <strong>{paiseText(data.discountPaise)}</strong>
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}

export default function OffersTab({ restaurantId }) {
  const [draft, setDraft] = useState(defaultRange);
  const [range, setRange] = useState(defaultRange);
  const [page, setPage] = useState(1);
  const now = useNow();
  const { data, isLoading, isError, error, isFetching } = useLiveOffers(restaurantId, { ...range, page });
  const draftError = rangeError(draft);

  const apply = (event) => {
    event.preventDefault();
    if (draftError) return;
    setRange(draft);
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-6">
      <Funnel restaurantId={restaurantId} />

      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ds-border px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-ds-p50 text-ds-p700">
              <Tag className="h-5 w-5" />
            </span>
            <h2 className={H2}>Offers sent</h2>
          </div>
          <form onSubmit={apply} className="flex flex-wrap items-end gap-3" aria-label="Date range">
            <div className="space-y-1">
              <Label htmlFor="offers-from">From</Label>
              <Input id="offers-from" type="date" value={draft.from} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="offers-to">To</Label>
              <Input id="offers-to" type="date" value={draft.to} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} />
            </div>
            <Button type="submit" variant="outline" className="h-11 owner:h-11" disabled={!!draftError}>
              Show
            </Button>
            {draftError ? <p className="basis-full text-sm text-ds-e700">{draftError}</p> : null}
          </form>
        </div>
        <div>
          {isLoading ? (
            <p className="p-6 text-sm text-ds-text3">Loading…</p>
          ) : isError ? (
            <p className="p-6 text-sm text-ds-text3">{offerErrorText(error)}</p>
          ) : data.offers.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 px-4 py-12 text-center">
              <span className="mb-2 grid h-16 w-16 place-items-center rounded-full bg-ds-p50 text-ds-p700 opacity-50">
                <Tag className="h-7 w-7" />
              </span>
              <p className="text-base text-ds-text3">No offers sent in these dates.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" aria-busy={isFetching}>
                <thead>
                  <tr className="h-12 border-b border-ds-border-card bg-ds-n25 text-left text-sm text-ds-text2 [&>th]:whitespace-nowrap [&>th:first-child]:pl-6 [&>th:last-child]:pr-6">
                    <th className="px-4 py-2 font-medium">Customer</th>
                    <th className="px-4 py-2 font-medium">Discount</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium">Sent</th>
                    <th className="px-4 py-2 font-medium">Expires</th>
                    <th className="px-4 py-2 font-medium">Order</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {data.offers.map((offer) => {
                    const chip = OFFER_STATUS_CHIP[offer.status] ?? { label: offer.status, variant: "muted" };
                    const open = OPEN_OFFER_STATUSES.includes(offer.status);
                    return (
                      <tr
                        key={offer.id}
                        className="border-b border-ds-border-card text-ds-text2 transition-colors last:border-b-0 hover:bg-ds-n25 [&>td:first-child]:pl-6 [&>td:last-child]:pr-6 [&>td]:py-3"
                      >
                        <td className="px-4 py-2 font-medium text-ds-text">
                          {offer.tableNumber ? `Table ${offer.tableNumber} · ` : ""}
                          {offer.customerName}
                        </td>
                        <td className="px-4 py-2">
                          {offer.title}
                          <span className="block text-xs text-ds-text3">{offerValueText(offer)}</span>
                        </td>
                        <td className="px-4 py-2">
                          <Badge variant={chip.variant}>{chip.label}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2">{formatDateTime(offer.sentAt)}</td>
                        <td className="whitespace-nowrap px-4 py-2">{open ? expiresIn(offer.expiresAt, now) : "—"}</td>
                        <td className="whitespace-nowrap px-4 py-2 tabular-nums">
                          {offer.orderId
                            ? `#${offer.orderId.slice(-6).toUpperCase()} · ${paiseText(offer.orderTotalPaise)}`
                            : offer.tableNumber && offer.orderTotalPaise != null
                              ? `Table bill · ${paiseText(offer.orderTotalPaise)}`
                              : "—"}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <RevokeOfferButton restaurantId={restaurantId} offer={offer} customerName={offer.customerName} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-ds-border-card px-6 py-4 text-sm">
            <span className="text-ds-text3">Page {page}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="secondary" disabled={!data?.hasMore} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
