// Payments (/payments) — Figma 144:7167 (Overview), 144:6523 (Payout history), 144:6432 (no
// payments yet). What the restaurant has earned, what is still clearing, and every weekly
// statement and its bank transfer.
//
//   GET /owner/:rId/payments/overview?statementId&status&page&limit
//   GET /owner/:rId/payments/history?transferStatus&page&limit
//
// Everything is the server's: amounts (paise), statuses and the sentence the restaurant sees for
// a payout (`ownerView`). Yulo schedules and pays — nothing on these screens changes money.
// Razorpay's fee and Yulo's margin are never part of these responses.

import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, FileText, SlidersHorizontal } from "lucide-react";

import DashboardLayout from "@/components/DashboardLayout";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  usePaymentsOverview,
  usePayoutHistory,
  useStatementPdf,
  pdfErrorMessage,
} from "@/hooks/owner/usePayments";
import { useToast } from "@/components/Toaster";
import { errorMessage } from "@/lib/errors";
import {
  ORDER_FILTERS,
  TRANSFER_FILTERS,
  dayLabel,
  payoutDay,
  periodLabel,
  rupees,
  transferBadge,
} from "@/lib/payments";
import { cn } from "@/lib/utils";
import {
  KpiCard,
  OrdersTable,
  PaymentSupportCard,
  PayoutDestinationCard,
  SectionError,
  StatusBadge,
  Steps,
} from "./parts";
import { Button, Card, CardContent, CardHeader, PayScope } from "./ui";
import { BalanceCards, DailyReport, PaymentsReceived } from "./Anytime";
import { WeekSummary } from "./WeekSummary";

const PAGE_SIZE = 10;
const ALL = "all";

// The Next payout card's sub-line for each state the statement can be in.
function nextPayoutSub(next, reason) {
  if (!next) {
    return reason === "no_open_statement"
      ? "All statements paid"
      : "No eligible earnings yet";
  }
  if (next.eligibility === "on_hold")
    return next.holdLabel ? `On hold · ${next.holdLabel}` : "On hold";
  switch (next.transferStatus) {
    case "scheduled":
      return `Scheduled · ${payoutDay(next.scheduledFor)}`;
    case "processing":
      return "Processing · sent to the bank";
    case "failed":
      return "Failed · retained for payout";
    default:
      return "Not scheduled · date unknown";
  }
}

function Pager({ page, total, limit, onPage }) {
  const pages = Math.max(1, Math.ceil((total ?? 0) / limit));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-3 pt-2 text-sm text-ds-text2">
      <span className="text-[13px]">
        Page {page} of {pages}
      </span>
      <Button
        variant="secondary"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft /> Previous
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next <ChevronRight />
      </Button>
    </div>
  );
}

function FilterSelect({ value, onChange, options, allLabel, className }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={cn(
          "h-10 w-auto min-w-[150px] gap-2 rounded-full owner:h-10 owner:bg-ds-n0 owner:px-4 owner:text-sm",
          className,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ── Overview ──────────────────────────────────────────────────────────────────

function Overview({
  restaurantId,
  data,
  statementId,
  onStatement,
  status,
  onStatus,
  page,
  onPage,
  restaurantName,
  onHistory,
}) {
  return (
    <div className="space-y-6">
      {/* Yulo pays any day now — the balance owed replaces the weekly "Next payout". */}
      <BalanceCards restaurantId={restaurantId} />

      <WeekSummary
        restaurantId={restaurantId}
        destination={data.payoutDestination}
        hasStatements={!!data.statements?.length}
        onStatus={onStatus}
        onHistory={onHistory}
      />

      <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-3">
          <Card id="pay-recent-orders" className="flex scroll-mt-6 flex-col gap-3 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2>Recent orders</h2>
              <FilterSelect
                value={status ?? ALL}
                onChange={(v) => onStatus(v === ALL ? null : v)}
                options={ORDER_FILTERS}
                allLabel="Status: All"
              />
            </div>
            <div>
              <OrdersTable
                rows={data.recentOrders.rows}
                empty={
                  status
                    ? "No orders with this status."
                    : "No payment records yet."
                }
              />
              <Pager
                page={page}
                total={data.recentOrders.total}
                limit={PAGE_SIZE}
                onPage={onPage}
              />
            </div>
          </Card>
          <p className="text-xs text-ds-text3">
            Open an order for its bill, deductions and linked statement.
            Clearing amounts are expected settlements.
          </p>
        </div>
        <div className="flex flex-col gap-4">
          <PayoutDestinationCard
            destination={data.payoutDestination}
            restaurantName={restaurantName}
          />
          <PaymentSupportCard />
        </div>
      </div>
    </div>
  );
}

// ── Payout history ────────────────────────────────────────────────────────────

function History({ restaurantId, restaurantName, destination, statements }) {
  const toast = useToast();
  const [transferStatus, setTransferStatus] = useState(null);
  // A statement period from the picker narrows the archive to that week (from / to).
  const [periodId, setPeriodId] = useState(null);
  const [page, setPage] = useState(1);
  const period = statements?.find(
    (s) => String(s.statementId) === periodId,
  )?.period;
  const { data, isLoading, isError, error } = usePayoutHistory(restaurantId, {
    transferStatus,
    from: period?.start,
    to: period?.end,
    page,
    limit: PAGE_SIZE,
  });
  const pdf = useStatementPdf(restaurantId);
  async function downloadPdf(statementId) {
    try {
      await pdf.mutateAsync(statementId);
    } catch (err) {
      toast.error(pdfErrorMessage(err));
    }
  }

  if (isLoading)
    return <p className="text-muted-foreground">Loading payout history…</p>;
  if (isError) {
    return (
      <SectionError>
        {errorMessage(
          error,
          "Couldn't load the payout history. Refresh to try again.",
        )}
      </SectionError>
    );
  }

  const upcoming = data.kpis.upcomingEligible;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <FilterSelect
          value={periodId ?? ALL}
          onChange={(v) => {
            setPeriodId(v === ALL ? null : v);
            setPage(1);
          }}
          options={(statements ?? []).map((s) => ({
            value: String(s.statementId),
            label: periodLabel(s.period),
          }))}
          allLabel="All periods"
        />
        <FilterSelect
          value={transferStatus ?? ALL}
          onChange={(v) => {
            setTransferStatus(v === ALL ? null : v);
            setPage(1);
          }}
          options={TRANSFER_FILTERS}
          allLabel="Status: All"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <KpiCard
          tone="accent"
          label="Total paid"
          value={rupees(data.kpis.totalPaidPaise)}
        />
        <KpiCard
          label="Upcoming eligible statement"
          value={rupees(upcoming?.netPaise ?? 0)}
          sub={
            upcoming
              ? upcoming.scheduledFor
                ? `Scheduled · ${payoutDay(upcoming.scheduledFor)}`
                : "Not scheduled yet"
              : "Nothing waiting"
          }
        />
        <KpiCard
          label="Available statements"
          value={String(data.kpis.availableStatements)}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <Card className="flex flex-col gap-3 p-6">
            <h2>Payout history and statement archive</h2>
            <div>
              {data.rows.length === 0 ? (
                <p className="py-4 text-sm text-ds-text2">
                  {transferStatus
                    ? "No statements with this status."
                    : "No statements yet."}
                </p>
              ) : (
                <Table className="[&_td]:whitespace-nowrap [&_td]:px-3 [&_th]:whitespace-nowrap [&_th]:px-3">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Statement period</TableHead>
                      <TableHead>Transfer date</TableHead>
                      <TableHead>Net payout</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Details</TableHead>
                      <TableHead>Downloads</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.rows.map((row) => (
                      <TableRow key={row.statementId}>
                        <TableCell>
                          {periodLabel(row.period)}
                        </TableCell>
                        <TableCell>
                          {row.transferDate ? dayLabel(row.transferDate) : "—"}
                        </TableCell>
                        <TableCell className="font-semibold">
                          {rupees(row.netPayoutPaise)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge badge={transferBadge(row)} />
                        </TableCell>
                        <TableCell>
                          <Link
                            to={`/payments/statements/${row.statementId}`}
                            className="py-link inline-flex items-center gap-1 !text-[13px]"
                          >
                            View Details
                            <ChevronRight className="h-3.5 w-3.5 text-ds-text3" />
                          </Link>
                        </TableCell>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => downloadPdf(row.statementId)}
                            disabled={pdf.isPending}
                            className="py-link inline-flex items-center gap-1 !text-[13px]"
                          >
                            PDF ↓
                          </button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              <Pager
                page={page}
                total={data.total}
                limit={PAGE_SIZE}
                onPage={setPage}
              />
            </div>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <PayoutDestinationCard
            destination={destination}
            restaurantName={restaurantName}
          />
          <PaymentSupportCard />
        </div>
      </div>
    </div>
  );
}

// ── No payments yet ───────────────────────────────────────────────────────────

function EmptyState({ destination, restaurantName }) {
  const hasAccount = destination && destination.status !== "not_added";
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <KpiCard
          label="Next payout"
          value={rupees(0)}
          sub="No eligible earnings yet"
        />
        <KpiCard
          label="Still clearing"
          value={rupees(0)}
          sub="0 orders awaiting clearance"
        />
        <KpiCard
          tone="yulo"
          label="Yulo money"
          value={rupees(0)}
          sub="No customer-paid fees yet"
        />
      </div>
      <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-3">
                <span className="grid h-14 w-14 place-items-center rounded-[10px] bg-ds-p50 text-ds-p700">
                  <FileText className="h-6 w-6" />
                </span>
                <h2>Your payments start with your first order</h2>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button asChild>
                  <Link to="/orders">Go to orders</Link>
                </Button>
                <Button asChild variant="secondary" size="lg">
                  <Link to="/menu-items">Review menu</Link>
                </Button>
              </div>
              <div>
                <p className="text-sm font-semibold">
                  No statements or payout date yet
                </p>
                <p className="text-xs text-muted-foreground">
                  Your first eligible earnings will create a weekly statement.
                  Confirm your bank destination before that first payout.
                </p>
              </div>
              <Button asChild variant="outline">
                <Link to="/payments/settings">
                  {hasAccount
                    ? "Confirm bank account"
                    : "Add your bank account"}
                </Link>
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <h2>Recent orders</h2>
            </CardHeader>
            <CardContent>
              <p className="text-sm font-medium">No payment records yet</p>
              <p className="text-xs text-muted-foreground">
                Paid orders and expected settlements will appear here once you
                receive your first online payment.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <h2>Payout history</h2>
            </CardHeader>
            <CardContent>
              <p className="text-sm font-medium">
                No statements or completed payouts
              </p>
              <p className="text-xs text-muted-foreground">
                There is no scheduled payout for this account yet.
              </p>
            </CardContent>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <h2>Your first payout</h2>
            </CardHeader>
            <CardContent>
              <Steps
                steps={[
                  {
                    title: hasAccount
                      ? "Confirm bank destination"
                      : "Add your bank account",
                    detail: hasAccount
                      ? `Review account ending ${destination.last4}`
                      : "Where your weekly payouts go",
                    done: destination?.status === "verified",
                  },
                  {
                    title: "Receive a paid online order",
                    detail: "Payment appears in Overview",
                  },
                  {
                    title: "Clearance, then eligibility",
                    detail: "Razorpay T+2 and checks",
                  },
                  {
                    title: "Weekly bank payout",
                    detail: "Statement shows the scheduled date",
                  },
                ]}
              />
            </CardContent>
          </Card>
          <PayoutDestinationCard
            destination={destination}
            restaurantName={restaurantName}
          />
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Payments() {
  const { restaurantId, restaurant } = useOwnerAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const TAB_KEYS = ["overview", "daily", "received", "history"];
  const tab = TAB_KEYS.includes(searchParams.get("tab")) ? searchParams.get("tab") : "overview";
  const statementId = searchParams.get("statementId");
  const [status, setStatus] = useState(null);
  const [page, setPage] = useState(1);

  const overview = usePaymentsOverview(restaurantId, {
    statementId,
    status,
    page,
    limit: PAGE_SIZE,
  });
  const data = overview.data;
  const restaurantName = restaurant?.name;

  function setTab(next) {
    const params = new URLSearchParams(searchParams);
    if (next !== "overview") params.set("tab", next);
    else params.delete("tab");
    setSearchParams(params);
  }
  function setStatement(id) {
    const params = new URLSearchParams(searchParams);
    if (id) params.set("statementId", id);
    else params.delete("statementId");
    setSearchParams(params);
    setPage(1);
  }

  return (
    <DashboardLayout>
      <PayScope className="flex w-full flex-col gap-6 pb-10">
        {/* `.py-bar`: the page title is in the top bar; the settings button sits at the right. */}
        <div className="flex items-center justify-end gap-2">
          <Button asChild variant="outline">
            <Link to="/payments/settings">
              <SlidersHorizontal aria-hidden="true" />
              Bank &amp; payout settings
            </Link>
          </Button>
        </div>

        {overview.isLoading ? (
          <p className="text-ds-text3">Loading payments…</p>
        ) : overview.isError ? (
          <SectionError>
            {errorMessage(
              overview.error,
              "Couldn't load your payments. Refresh the page to try again.",
            )}
          </SectionError>
        ) : data.isEmpty ? (
          <EmptyState
            destination={data.payoutDestination}
            restaurantName={restaurantName}
          />
        ) : (
          <>
            {/* `.py-tabs`: underline tabs. */}
            <div
              className="flex gap-6 overflow-x-auto border-b border-ds-border"
              role="tablist"
            >
              {[
                { key: "overview", label: "Overview" },
                { key: "daily", label: "Daily report" },
                { key: "received", label: "Payments received" },
                // Weekly statements from before Yulo paid any day — only when there are some.
                ...(data.statements?.length ? [{ key: "history", label: "Weekly statements" }] : []),
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => setTab(t.key)}
                  className={cn(
                    "relative -mb-px h-11 shrink-0 whitespace-nowrap border-b-2 text-base transition-colors",
                    tab === t.key
                      ? "border-ds-p500 font-semibold text-ds-text"
                      : "border-transparent text-ds-text2 hover:text-ds-text",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {tab === "daily" ? (
              <DailyReport restaurantId={restaurantId} />
            ) : tab === "received" ? (
              <PaymentsReceived restaurantId={restaurantId} />
            ) : tab === "history" ? (
              <History
                restaurantId={restaurantId}
                restaurantName={restaurantName}
                destination={data.payoutDestination}
                statements={data.statements}
              />
            ) : (
              <Overview
                restaurantId={restaurantId}
                data={data}
                statementId={statementId}
                onStatement={setStatement}
                status={status}
                onStatus={(s) => {
                  setStatus(s);
                  setPage(1);
                }}
                page={page}
                onPage={setPage}
                restaurantName={restaurantName}
                onHistory={() => setTab("history")}
              />
            )}
          </>
        )}
      </PayScope>
    </DashboardLayout>
  );
}
