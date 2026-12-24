// Payment issues (/payments/issues and /payments/issues/:ticketId) — the restaurant's tickets
// about payouts, orders and bills, behind "Open support tickets" on Payments. The list has no
// Figma frame (portal table style); a ticket opens the same tracking panel as the report
// drawer (Figma 144:5747).
//
//   GET /owner/:rId/payment-issues?status&page&limit   → { tickets, total, page, pages, counts }
//   GET /owner/:rId/payment-issues/:ticketId

import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

import DashboardLayout from "@/components/DashboardLayout";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useOwnerAuth } from "@/context/OwnerAuthContext";
import {
  usePaymentIssue,
  usePaymentIssues,
} from "@/hooks/owner/usePaymentIssues";
import { errorMessage } from "@/lib/errors";
import {
  TICKET_FILTERS,
  issueTypeLabel,
  ticketStatusBadge,
} from "@/lib/paymentIssues";
import { dayLabel, periodLabel, rupees, shortDay } from "@/lib/payments";
import { cn } from "@/lib/utils";
import { PyBack, SectionError } from "./parts";
import { TicketPanel } from "./issues";
import { Badge, Button, Card, CardContent, CardHeader, PayScope } from "./ui";

const PAGE_SIZE = 20;

function linkedLabel(record) {
  if (!record) return "—";
  if (record.kind === "payout") return `Payout · ${periodLabel(record.period)}`;
  return `${record.kind === "bill" ? "Bill" : "Order"} ${record.displayNo ?? ""} · ${shortDay(record.date)}`;
}

export function PaymentIssuesList() {
  const { restaurantId } = useOwnerAuth();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, isFetching } = usePaymentIssues(
    restaurantId,
    {
      status,
      page,
      limit: PAGE_SIZE,
    },
  );
  const counts = data?.counts ?? {};
  const totalAll = Object.values(counts).reduce((n, c) => n + (c ?? 0), 0);

  function pick(next) {
    setStatus(next);
    setPage(1);
  }

  return (
    <DashboardLayout title="Payment issues">
      <PayScope className="flex w-full flex-col gap-6 pb-10">
        <div className="flex flex-col items-start gap-1">
          <PyBack to="/payments">Payments</PyBack>
          <p className="text-sm text-ds-text2">
          Issues you reported about payouts, orders and bills. A ticket never
          changes a payout — Yulo support reviews it and replies here.
          </p>
        </div>

        {/* `.tabs`: pill segmented control with counts. */}
        <div
          className="inline-flex max-w-full flex-wrap gap-1 self-start rounded-[22px] bg-ds-n75 p-1"
          role="tablist"
          aria-label="Status"
        >
          {[{ value: "", label: "All" }, ...TICKET_FILTERS].map((f) => {
            const count = f.value ? (counts[f.value] ?? 0) : totalAll;
            const active = status === f.value;
            return (
              <button
                key={f.value || "all"}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => pick(f.value)}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors",
                  active
                    ? "bg-ds-p500 text-white"
                    : "text-ds-text2 hover:text-ds-text",
                )}
              >
                {f.label}
                <span className="sr-only"> · </span>
                <span
                  className={cn(
                    "grid h-[22px] min-w-[22px] place-items-center rounded-full px-1.5 text-xs tabular-nums",
                    active ? "bg-ds-n0 text-ds-p700" : "bg-ds-n0 text-ds-text2",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <Card>
          <CardHeader className="pb-3">
            <h2>Your tickets</h2>
          </CardHeader>
          <CardContent className="pt-0">
            {isLoading ? (
              <p className="py-4 text-sm text-ds-text3">
                Loading payment issues…
              </p>
            ) : isError ? (
              <div className="py-2">
                <SectionError>
                  {errorMessage(
                    error,
                    "Couldn't load your payment issues. Refresh the page to try again.",
                  )}
                </SectionError>
              </div>
            ) : data.tickets.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center text-sm">
                <p className="font-semibold text-ds-text">
                  {status
                    ? "No tickets with this status"
                    : "No payment issues yet"}
                </p>
                <p className="text-ds-text3">
                  Report one from a statement or an order&apos;s payment page if
                  something looks wrong.
                </p>
              </div>
            ) : (
              <Table className={cn(isFetching && "opacity-70")}>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ticket</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Linked record</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Raised</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.tickets.map((t) => {
                    const badge = ticketStatusBadge(t.status);
                    return (
                      <TableRow key={t._id}>
                        <TableCell className="text-[13px]">
                          {t.ticketNumber}
                        </TableCell>
                        <TableCell>{issueTypeLabel(t.issueType)}</TableCell>
                        <TableCell>{linkedLabel(t.linkedRecord)}</TableCell>
                        <TableCell className="text-right">
                          {t.linkedRecord?.amountPaise != null
                            ? rupees(t.linkedRecord.amountPaise)
                            : "—"}
                        </TableCell>
                        <TableCell>{dayLabel(t.createdAt)}</TableCell>
                        <TableCell>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                          {t.status === "awaiting_restaurant" ? (
                            <p className="mt-1 text-xs text-ds-e700">
                              Yulo needs your reply
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Link
                            to={`/payments/issues/${t._id}`}
                            className="py-link !text-[13px]"
                          >
                            View ticket
                          </Link>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
            {data && data.pages > 1 ? (
              <div className="flex items-center justify-end gap-3 pt-3 text-sm text-ds-text2">
                <span className="text-[13px]">
                  Page {data.page} of {data.pages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft /> Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= data.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight />
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </PayScope>
    </DashboardLayout>
  );
}

export function PaymentIssueDetail() {
  const { ticketId } = useParams();
  const { restaurantId } = useOwnerAuth();
  const {
    data: ticket,
    isLoading,
    isError,
    error,
  } = usePaymentIssue(restaurantId, ticketId);

  return (
    <DashboardLayout
      title={ticket ? `Ticket ${ticket.ticketNumber}` : "Payment issue"}
    >
      <PayScope className="flex w-full max-w-3xl flex-col gap-6 pb-10">
        <div className="flex items-center">
          <PyBack to="/payments/issues">Payment issues</PyBack>
        </div>
        {isLoading ? (
          <p className="text-ds-text3">Loading the ticket…</p>
        ) : isError ? (
          <SectionError>
            {errorMessage(
              error,
              "Couldn't load this ticket. Refresh the page to try again.",
            )}
          </SectionError>
        ) : (
          <Card>
            <CardContent className="pt-6">
              <TicketPanel ticket={ticket} />
            </CardContent>
          </Card>
        )}
      </PayScope>
    </DashboardLayout>
  );
}
