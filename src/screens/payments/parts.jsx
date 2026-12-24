// Pieces the Payments & Payouts screens share (Figma owner frames 144:7167, 144:6523, 144:6079):
// the KPI card, the orders table, the payout-destination card, the Yulo-money card.

import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  customerPaidText,
  orderStatusBadge,
  paymentDetailPath,
  paymentTypeLabel,
  rupees,
  shortDay,
} from "@/lib/payments";
import { cn } from "@/lib/utils";
import { Badge, Button, Card } from "./ui";

// The redesign's `.card.stat`: label, a 36px figure, a tertiary caption. `tone`: default |
// accent (the headline figure, in the `.py-eq .t.hi` grey) | yulo (the Yulo-money card, warning tint).
export function KpiCard({ label, value, sub, tone = "default", action }) {
  const yulo = tone === "yulo";
  return (
    <Card
      className={cn(
        "flex flex-col gap-1 p-6",
        yulo && "owner:border-transparent owner:bg-ds-w100 owner:text-ds-w700",
        tone === "accent" && "owner:border-ds-p100 owner:bg-ds-p50",
      )}
    >
      <p className={cn("text-base leading-normal", !yulo && "text-ds-text2")}>
        {label}
      </p>
      <p
        className={cn(
          "whitespace-nowrap text-[36px] font-bold leading-[1.2] tracking-[-0.36px] tabular-nums",
          !yulo && "text-ds-text",
        )}
      >
        {value}
      </p>
      {sub ? (
        <p className={cn("text-sm leading-snug", !yulo && "text-ds-text3")}>
          {sub}
        </p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </Card>
  );
}

// `.dot`: the 8px status circle — info = clearing / pending, success = cleared / paid,
// warning = hold / due, neutral = refunded, error = failed.
const DOT = {
  info: "bg-ds-i500",
  ok: "bg-ds-s500",
  warn: "bg-ds-w500",
  danger: "bg-ds-e500",
  muted: "bg-ds-n500",
  default: "bg-ds-p500",
};
export function StatusDot({ variant, className }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block h-2 w-2 shrink-0 rounded-full", DOT[variant] ?? DOT.muted, className)}
    />
  );
}

export function StatusBadge({ badge }) {
  return <Badge variant={badge.variant}>{badge.label}</Badge>;
}

// Order no. | Date | Payment Type | Customer paid | You receive | Status | Details
export function OrdersTable({ rows, empty = "No orders yet." }) {
  if (!rows?.length) {
    return <p className="py-4 text-sm text-ds-text2">{empty}</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Order no.</TableHead>
          <TableHead>Date</TableHead>
          <TableHead>Payment Type</TableHead>
          <TableHead>Customer paid</TableHead>
          <TableHead>You receive</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Details</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={`${row.kind}-${row.id}`} className="group">
            <TableCell className="text-[13px] font-medium text-ds-text">
              {row.displayNo ?? "—"}
            </TableCell>
            <TableCell>{shortDay(row.date)}</TableCell>
            <TableCell>
              {paymentTypeLabel(row.paymentType, row.counterMethod)}
            </TableCell>
            <TableCell>{customerPaidText(row)}</TableCell>
            <TableCell
              className={cn(
                "font-semibold text-ds-text",
                (row.youReceivePaise ?? 0) < 0 && "!text-ds-e700",
              )}
            >
              {row.youReceivePaise == null ? "—" : rupees(row.youReceivePaise)}
            </TableCell>
            <TableCell>
              <StatusBadge badge={orderStatusBadge(row.status)} />
            </TableCell>
            <TableCell>
              <Link
                to={paymentDetailPath(row)}
                className="py-link inline-flex items-center gap-1 !text-[13px]"
              >
                View Details
                <ChevronRight className="h-3.5 w-3.5 text-ds-text3 transition-transform group-hover:translate-x-0.5 group-hover:text-ds-text" />
              </Link>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const DESTINATION_STATUS = {
  not_added: { label: "Not added", variant: "muted" },
  pending_verification: { label: "Pending verification", variant: "warn" },
  verified: { label: "Verified", variant: "ok" },
  rejected: { label: "Rejected", variant: "danger" },
};

// `destination` is the overview's payoutDestination ({ last4, status, holderName, hasPendingChange }).
export function PayoutDestinationCard({ destination, restaurantName }) {
  const status =
    DESTINATION_STATUS[destination?.status] ?? DESTINATION_STATUS.not_added;
  const added = destination && destination.status !== "not_added";
  return (
    <Card className="flex flex-col gap-2 p-5">
      <h3>Payout destination</h3>
      <div className="space-y-2">
        {added ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-lg font-semibold tabular-nums">•••• {destination.last4}</p>
              <Link to="/payments/settings" className="py-link !text-[13px]">
                Manage
              </Link>
            </div>
            <Badge variant={status.variant}>{status.label}</Badge>
            {destination.hasPendingChange ? (
              <p className="text-xs text-ds-text3">
                A change of account is being reviewed — payouts keep going here
                meanwhile.
              </p>
            ) : null}
            <p className="text-xs text-ds-text3">
              {destination.frequency === "weekly" ? "Weekly payout" : "Paid by Yulo any day"}
              {restaurantName ? ` · ${restaurantName}` : ""}
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-ds-text2">
              Add the bank account Yulo should pay you in.
            </p>
            <Link to="/payments/settings" className="py-link">
              Add bank account
            </Link>
          </>
        )}
      </div>
    </Card>
  );
}

// "Payment support" (Figma 144:7167) — the way into the restaurant's payment issues.
export function PaymentSupportCard() {
  return (
    <Card className="flex flex-col gap-2 p-5">
      <h3>Payment support</h3>
      <p className="text-sm text-ds-text2">
        Track a reported issue without leaving Payments.
      </p>
      <Button asChild variant="secondary" className="mt-1 w-full owner:h-11">
        <Link to="/payments/issues">Open support tickets</Link>
      </Button>
    </Card>
  );
}

export function YuloMoneyCard({ amountPaise }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-ds-w100 p-5">
      <p className="text-base font-semibold tabular-nums text-ds-w700">
        Yulo money · {rupees(amountPaise)}
      </p>
      <p className="text-xs leading-snug text-ds-w700">
        Customer-paid platform and delivery charges. Outside your restaurant
        payout, not an extra deduction.
      </p>
    </div>
  );
}

// A label / value line inside a card ("Price incl GST ₹315.00"), with an optional sub-line.
export function MoneyLine({
  label,
  sub,
  amountPaise,
  value,
  strong,
  negativeRed,
}) {
  const shown = value ?? (amountPaise == null ? "—" : rupees(amountPaise));
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 py-1.5",
        strong && "mt-2 items-center border-t border-ds-border pt-4",
      )}
    >
      <div>
        <p className={cn("text-[15px] text-ds-text2", strong && "font-semibold text-ds-text")}>
          {label}
        </p>
        {sub ? (
          <p className="mt-0.5 text-xs text-ds-text3">{sub}</p>
        ) : null}
      </div>
      <div
        className={cn(
          "whitespace-nowrap text-[15px] font-medium tabular-nums",
          strong && "text-2xl font-bold text-ds-text",
          negativeRed && (amountPaise ?? 0) < 0 && "!text-ds-e700",
        )}
      >
        {shown}
      </div>
    </div>
  );
}

// A vertical list of steps with done / not-done dots (payout timeline, clearance steps).
export function Steps({ steps }) {
  return (
    <ol>
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        return (
          <li key={step.key ?? step.title} className="flex gap-3.5">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "mt-1 h-3 w-3 shrink-0 rounded-full",
                  step.tone === "danger"
                    ? "bg-ds-e500"
                    : step.done
                      ? "bg-ds-s700"
                      : "bg-ds-n100",
                )}
              />
              {!last ? <span className="w-px flex-1 bg-ds-n100" /> : null}
            </div>
            <div className={last ? "pb-0" : "pb-3.5"}>
              <p
                className={cn(
                  "text-[15px] font-medium",
                  !step.done && "font-normal text-ds-text2",
                )}
              >
                {step.title}
              </p>
              {step.detail ? (
                <p className="mt-0.5 text-xs text-ds-text3">{step.detail}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function SectionError({ children }) {
  return (
    <p className="flex items-center gap-3 rounded-2xl bg-ds-e100 px-4 py-3 text-sm text-ds-e700">
      {children}
    </p>
  );
}

// `.py-back`: the quiet back pill at the top-left of a payment sub-page.
export function PyBack({ to, children }) {
  return (
    <Link
      to={to}
      className="-ml-1.5 inline-flex h-9 items-center gap-2 rounded-full pl-1.5 pr-2.5 text-base text-ds-text2 transition-colors hover:bg-ds-n75 hover:text-ds-text"
    >
      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      {children}
    </Link>
  );
}

// `.py-hero` tones: soft status fill, the labels and headline figure in the status text colour.
export const HERO_TONE = {
  green: { bg: "bg-ds-s100", text: "text-ds-s700" },
  blue: { bg: "bg-ds-i100", text: "text-ds-i700" },
  amber: { bg: "bg-ds-w100", text: "text-ds-w700" },
  red: { bg: "bg-ds-e100", text: "text-ds-e700" },
  grey: { bg: "bg-ds-n75", text: "text-ds-text2" },
};
