// Payments → Overview, the redesign's week sections (restaurant_redesign.html `.py-week`,
// `.py-split`, `.py-all`, Recent payouts):
//
//   This week   online earnings − table dues = estimated payout, and what is on hold
//   Online payments   clearing / cleared / paid out / on hold / refunded
//   At the table      the platform-fee dues and the takings by cash / UPI / card
//   Recent payouts    the last four weekly statements
//
//   GET /owner/:rId/payments/week     (server/services/ownerPayments.service.js weekSummary)
//   GET /owner/:rId/payments/history  (Recent payouts)
//
// Every figure is the server's, in paise. Clicking an online row filters the Recent orders
// table below by that status.

import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ChevronRight, List } from "lucide-react";

import { usePaymentsWeek, usePayoutHistory } from "@/hooks/owner/usePayments";
import { payoutDay, periodLabel, rupees, transferBadge } from "@/lib/payments";
import { cn } from "@/lib/utils";
import { SectionError, StatusBadge } from "./parts";
import { Card } from "./ui";

const DOT = {
  pending: "bg-ds-i500",
  eligible: "bg-ds-s500",
  settled: "bg-ds-s500",
  on_hold: "bg-ds-w500",
  refunded: "bg-ds-n500",
  due: "bg-ds-w500",
};

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// `.py-srow`: a dot, a label with its count and note, the amount and a chevron.
function StatusRow({ dot, label, count, note, amountPaise, sign, onClick }) {
  if (!count) return null;
  const amount = sign === "neg" ? -Math.abs(amountPaise) : amountPaise;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button", onClick } : {})}
      className={cn(
        "group -mx-2.5 flex w-[calc(100%+20px)] items-center gap-3 rounded-xl px-2.5 py-3 text-left transition-colors",
        onClick && "hover:bg-ds-n75",
      )}
    >
      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", DOT[dot])} aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[15px] font-semibold text-ds-text">
          {label} · {count}
        </b>
        {note ? <span className="text-[13px] text-ds-text3">{note}</span> : null}
      </span>
      <b
        className={cn(
          "whitespace-nowrap text-base font-semibold tabular-nums",
          sign === "pos" ? "text-ds-s700" : "text-ds-text",
        )}
      >
        {sign === "pos" && amount > 0 ? "+" : ""}
        {rupees(amount)}
      </b>
      {onClick ? (
        <ChevronRight
          className="h-4 w-4 shrink-0 text-ds-text3 transition-transform group-hover:translate-x-0.5 group-hover:text-ds-text"
          aria-hidden="true"
        />
      ) : null}
    </Tag>
  );
}

function CardHead({ title, meta, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2>{title}</h2>
        {meta ? <p className="text-sm text-ds-text3">{meta}</p> : null}
      </div>
      {action}
    </div>
  );
}

function LinkButton({ onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="py-link !text-[13px]">
      {children}
    </button>
  );
}

// `.py-eq .t`: one term of the formula.
function Term({ label, value, highlight }) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5 rounded-2xl border p-4",
        highlight ? "border-ds-n200 bg-ds-n75" : "border-ds-border-card bg-ds-n25",
      )}
    >
      <span className="text-[13px] text-ds-text2">{label}</span>
      <b className={cn("text-xl tabular-nums text-ds-text", highlight ? "font-bold" : "font-semibold")}>
        {rupees(value)}
      </b>
    </div>
  );
}

function Op({ children }) {
  return (
    <i aria-hidden="true" className="hidden text-center text-lg not-italic text-ds-text3 md:block">
      {children}
    </i>
  );
}

function heroLine(week, destination) {
  const to = destination?.last4 ? ` to ••${destination.last4}` : "";
  const s = week.statement;
  if (s?.transferStatus === "paid" && s.transferDate) return `Paid ${payoutDay(s.transferDate)}${to}`;
  if (s?.transferStatus === "scheduled" && s.transferDate) return `Scheduled for ${payoutDay(s.transferDate)}${to}`;
  if (s?.transferStatus === "processing") return `Sent to the bank${to}`;
  if (s?.eligibility === "on_hold") return s.holdLabel ? `On hold · ${s.holdLabel}` : "On hold";
  if (week.frequency === "anytime") return `Yulo pays your balance any day${to}`;
  return s ? "Statement prepared · payout not scheduled yet" : "Estimated — the statement is prepared after the week ends";
}

export function WeekSummary({ restaurantId, destination, hasStatements, onStatus, onHistory }) {
  const { data: week, isLoading, isError } = usePaymentsWeek(restaurantId);
  const payouts = usePayoutHistory(hasStatements ? restaurantId : null, { page: 1, limit: 4 });
  const navigate = useNavigate();

  if (isLoading) return <div className="h-[260px] animate-pulse rounded-[20px] bg-ds-n75" />;
  if (isError || !week) return <SectionError>Couldn't load this week's summary. Refresh to try again.</SectionError>;

  const { online, table } = week;
  const anytime = week.frequency === "anytime";
  const hero = week.statement?.netPaise ?? week.estimatedPayoutPaise;
  const badge = week.statement ? transferBadge(week.statement) : { label: "Upcoming", variant: "info" };
  const showOrders = (status) => () => {
    onStatus(status);
    document.getElementById("pay-recent-orders")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const methods = [
    { key: "cash", label: "Cash" },
    { key: "upi", label: "UPI" },
    { key: "card", label: "Card" },
    ...(table.other.count ? [{ key: "other", label: "Other" }] : []),
  ];
  const duesLabel = table.orderCount
    ? `Dues · ${plural(table.dues.count, "paid at the restaurant", "paid at the restaurant")}`
    : `Dues · ${plural(table.dues.count, "table bill")}`;

  return (
    <>
      {/* `.py-week` */}
      <Card className="flex flex-col gap-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="mt-2 text-xs uppercase tracking-[.4px] text-ds-text3">
              This week · {periodLabel(week.period)}
            </p>
            <p className="pay-figure mb-1 mt-1.5 text-[40px] font-bold leading-[1.2] tracking-[-.8px] text-ds-text">
              {rupees(hero)}
            </p>
            <p className="text-sm text-ds-text3">{heroLine(week, destination)}</p>
          </div>
          <StatusBadge badge={badge} />
        </div>

        <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
          <Term label="Online earnings" value={online.earningsPaise} />
          <Op>−</Op>
          <Term label={duesLabel} value={table.dues.amountPaise} />
          <Op>=</Op>
          <Term label={anytime ? "Net for the week" : "Estimated payout"} value={week.estimatedPayoutPaise} highlight />
        </div>

        {online.onHold.count ? (
          <div className="flex items-center gap-3 rounded-2xl bg-ds-n75 px-4 py-3 text-sm text-ds-text2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">
              {rupees(online.onHold.amountPaise)} from {plural(online.onHold.count, "order")}{" "}
              {online.onHold.count === 1 ? "is" : "are"} on hold and not included.
            </span>
            <LinkButton onClick={showOrders("on_hold")}>View</LinkButton>
          </div>
        ) : null}
      </Card>

      {/* `.py-split` */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-3 p-6">
          <CardHead
            title="Online payments"
            meta={plural(online.orderCount, "order")}
            action={<LinkButton onClick={showOrders(null)}>View all</LinkButton>}
          />
          {online.orderCount ? (
            <div className="[&>*+*]:rounded-t-none [&>*+*]:border-t [&>*+*]:border-ds-border">
              <StatusRow dot="pending" label="Clearing" count={online.clearing.count} amountPaise={online.clearing.amountPaise} note="Still clearing with the bank" sign="pos" onClick={showOrders("pending")} />
              <StatusRow dot="eligible" label="Cleared" count={online.cleared.count} amountPaise={online.cleared.amountPaise} note={anytime ? "Ready to be paid" : "In the next payout"} sign="pos" onClick={showOrders("eligible")} />
              <StatusRow dot="settled" label="Paid out" count={online.paidOut.count} amountPaise={online.paidOut.amountPaise} note="Already paid to your bank" sign="pos" onClick={showOrders("settled")} />
              <StatusRow dot="on_hold" label="On hold" count={online.onHold.count} amountPaise={online.onHold.amountPaise} sign="held" onClick={showOrders("on_hold")} />
              <StatusRow dot="refunded" label="Refunded" count={online.refunded.count} amountPaise={online.refunded.amountPaise} note={online.refunded.amountPaise ? "Settlement fee deducted" : "Nothing deducted"} sign="neg" onClick={showOrders("refunded")} />
            </div>
          ) : (
            <p className="py-2 text-sm text-ds-text3">No online payments this week.</p>
          )}
        </Card>

        <Card className="flex flex-col gap-3 p-6">
          <CardHead title="At the table" meta={plural(table.count, "bill")} />
          {table.count ? (
            <>
              <StatusRow
                dot="due"
                label="Due"
                count={table.dues.count}
                amountPaise={table.dues.amountPaise}
                note={`${rupees(table.perBillDuesPaise)} per bill, deducted from ${anytime ? "your balance" : "the payout"}`}
                sign="neg"
              />
              <div className={cn("mt-1 grid gap-2.5", methods.length > 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
                {methods.map((m) => (
                  <div key={m.key} className="flex min-w-0 flex-col gap-0.5 rounded-2xl border border-ds-border-card bg-ds-n25 px-3.5 py-3">
                    <span className="text-[13px] text-ds-text2">{m.label}</span>
                    <b className="truncate text-base font-semibold tabular-nums text-ds-text">{rupees(table[m.key].amountPaise)}</b>
                    <em className="text-xs not-italic text-ds-text3">{plural(table[m.key].count, "bill")}</em>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="py-2 text-sm text-ds-text3">No bills paid at the table this week.</p>
          )}
        </Card>
      </div>

      {/* `.py-all` */}
      <button
        type="button"
        onClick={showOrders(null)}
        className="group flex w-full items-center gap-4 rounded-[20px] border border-ds-border-card bg-ds-n0 px-6 py-[18px] text-left transition-colors hover:bg-ds-n25"
      >
        <List className="h-5 w-5 text-ds-text2" aria-hidden="true" />
        <span className="flex flex-1 flex-col gap-0.5">
          <b className="text-base font-semibold text-ds-text">All orders and bills</b>
          <em className="text-[13px] not-italic text-ds-text3">{plural(week.totalCount, "order or bill", "orders and bills")} this week</em>
        </span>
        <ChevronRight className="h-5 w-5 text-ds-text3 transition-transform group-hover:translate-x-1 group-hover:text-ds-text" aria-hidden="true" />
      </button>

      {hasStatements && payouts.data?.rows?.length ? (
        <Card className="flex flex-col gap-3 p-6">
          <CardHead title="Recent payouts" action={<LinkButton onClick={onHistory}>View all payouts</LinkButton>} />
          {/* `.rp-t`: compact payouts table; each row opens its statement. */}
          {/* relative: the header's sr-only label is absolutely positioned and must stay inside. */}
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs text-ds-text2">
                  <th className="whitespace-nowrap rounded-l-lg bg-ds-n75 px-4 py-3 font-normal">Week</th>
                  <th className="whitespace-nowrap bg-ds-n75 px-4 py-3 font-normal">Payout date</th>
                  <th className="whitespace-nowrap bg-ds-n75 px-4 py-3 text-right font-normal">Amount</th>
                  <th className="whitespace-nowrap bg-ds-n75 px-4 py-3 font-normal">Status</th>
                  <th className="rounded-r-lg bg-ds-n75 px-4 py-3"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {payouts.data.rows.map((r) => (
                  <tr
                    key={r.statementId}
                    onClick={() => navigate(`/payments/statements/${r.statementId}`)}
                    className="group cursor-pointer border-b border-ds-border hover:bg-ds-p50"
                  >
                    {/* Colours sit on inner spans: pay-scope.css colours every td. */}
                    <td className="px-4 py-3.5">
                      <Link to={`/payments/statements/${r.statementId}`} className="font-semibold text-ds-text">
                        {periodLabel(r.period)}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-ds-text2">{r.transferDate ? payoutDay(r.transferDate) : "No transfer"}</span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="font-semibold tabular-nums text-ds-text">{rupees(r.netPayoutPaise)}</span>
                    </td>
                    <td className="px-4 py-3.5"><StatusBadge badge={transferBadge(r)} /></td>
                    <td className="px-4 py-3.5 text-right">
                      <ChevronRight className="inline h-4 w-4 text-ds-text3 transition-transform group-hover:translate-x-0.5 group-hover:text-ds-text" aria-hidden="true" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </>
  );
}
