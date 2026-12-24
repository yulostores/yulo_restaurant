// Statement & payout detail (/payments/statements/:statementId) — Figma 144:6079 (Paid) and
// 144:6245 (Failed). One weekly statement: what the restaurant is paid, how it adds up, where it
// is in the bank transfer, and the orders in it.
//
//   GET /owner/:rId/payments/statements/:statementId
//   GET /owner/:rId/settlements/:statementId/export   (CSV)
//
// Only Paid and Failed are drawn; the other states (not scheduled, scheduled, processing, on
// hold, carried forward) use the same layout with the server's own sentence for the state
// (`ownerView.message`). The hold's internal note is staff-only and never in this response.

import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Download, Loader2 } from "lucide-react";

import DashboardLayout from "@/components/DashboardLayout";
import { useToast } from "@/components/Toaster";
import { useOwnerAuth } from "@/context/OwnerAuthContext";
import {
  useExportStatementCsv,
  usePaymentStatement,
  usePaymentsOverview,
  useStatementPdf,
  pdfErrorMessage,
} from "@/hooks/owner/usePayments";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { errorMessage } from "@/lib/errors";
import {
  dayLabel,
  payoutDay,
  periodLabel,
  rupees,
  transferBadge,
} from "@/lib/payments";
import { cn } from "@/lib/utils";
import {
  HERO_TONE,
  MoneyLine,
  PyBack,
  OrdersTable,
  PayoutDestinationCard,
  SectionError,
  StatusBadge,
  Steps,
  YuloMoneyCard,
} from "./parts";
import { ReportIssueCard, ReportIssueDrawer } from "./issues";
import { Button, Card, CardContent, CardHeader, PayScope } from "./ui";

// The `.py-hero` tone and sentence follow the payout's state: Paid green, Failed red, On hold
// amber; scheduled / processing / not scheduled blue — each with the server's own sentence.
function heroState(statement, ownerView) {
  const status = ownerView?.status;
  if (status === "Paid") {
    return {
      ...HERO_TONE.green,
      sentence: `Payout completed — ${rupees(statement.netPayoutPaise)} paid to the bank account ending ${statement.destinationLast4 ?? "—"} on ${dayLabel(statement.transfer?.paidAt)}.`,
    };
  }
  if (status === "Failed") {
    return {
      ...HERO_TONE.red,
      sentence: `${statement.transfer?.lastFailure?.label ?? "The destination account could not accept the credit"}. ${rupees(statement.netPayoutPaise)} remains unpaid and retained for payout; this is not an additional fee.`,
    };
  }
  if (status === "On hold") {
    return {
      ...HERO_TONE.amber,
      sentence: [
        ownerView?.message,
        statement.holdLabel ? `Reason: ${statement.holdLabel}.` : null,
      ]
        .filter(Boolean)
        .join(" "),
    };
  }
  return {
    ...HERO_TONE.blue,
    sentence: ownerView?.message ?? null,
  };
}

// The server's timeline steps → Steps rows.
function timelineSteps(timeline) {
  return timeline.map((step) => {
    let detail = null;
    if (step.key === "scheduled" && step.date) detail = payoutDay(step.date);
    else if (step.key === "failed")
      detail = [
        step.reasonLabel !== step.label ? step.reasonLabel : null,
        step.at ? dayLabel(step.at) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    else if (step.key === "eligible")
      detail = step.done
        ? "Cleared payments and adjustments"
        : "Paused while held";
    else if (step.at) detail = dayLabel(step.at);
    else if (!step.done)
      detail = step.key === "paid" ? "Not completed" : "Not yet";
    return {
      key: step.key,
      title: step.label,
      detail,
      done: step.done,
      tone: step.key === "failed" ? "danger" : undefined,
    };
  });
}

export default function StatementDetail() {
  const { statementId } = useParams();
  const { restaurantId, restaurant } = useOwnerAuth();
  const toast = useToast();
  const { data, isLoading, isError, error } = usePaymentStatement(
    restaurantId,
    statementId,
  );
  // For the payout-destination card (status, change requests).
  const overview = usePaymentsOverview(restaurantId, { limit: 1 });
  const navigate = useNavigate();
  const exportCsv = useExportStatementCsv(restaurantId);
  const pdf = useStatementPdf(restaurantId);

  async function downloadPdf() {
    try {
      await pdf.mutateAsync(statementId);
    } catch (err) {
      toast.error(pdfErrorMessage(err));
    }
  }

  async function downloadCsv() {
    try {
      await exportCsv.mutateAsync({
        statementId,
        filename: `yulo-statement-${dayLabel(data.statement.period?.start).replace(/ /g, "-")}.csv`,
      });
    } catch (err) {
      toast.error(err, "Couldn't download the statement. Please try again.");
    }
  }

  return (
    <DashboardLayout
      title="Statement & payout detail"
      subtitle={data ? periodLabel(data.statement.period) : undefined}
    >
      <PayScope className="flex w-full flex-col gap-6 pb-10">
        {/* `.py-bar`: back on the left, the statement picker on the right. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PyBack to="/payments?tab=history">Payments</PyBack>
          {overview.data?.statements?.length ? (
            <Select
              value={statementId}
              onValueChange={(id) => navigate(`/payments/statements/${id}`)}
            >
              <SelectTrigger className="h-10 w-auto min-w-[200px] gap-2 rounded-full owner:h-10 owner:bg-ds-n0 owner:px-4 owner:text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {overview.data.statements.map((s) => (
                  <SelectItem key={s.statementId} value={String(s.statementId)}>
                    {periodLabel(s.period)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>

        {isLoading ? (
          <p className="text-ds-text3">Loading the statement…</p>
        ) : isError ? (
          <SectionError>
            {errorMessage(
              error,
              "Couldn't load this statement. Refresh the page to try again.",
            )}
          </SectionError>
        ) : (
          <Statement
            data={data}
            restaurantName={restaurant?.name}
            destination={overview.data?.payoutDestination}
            downloads={
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  onClick={downloadPdf}
                  disabled={pdf.isPending}
                >
                  {pdf.isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Download />
                  )}
                  Download PDF
                </Button>
                {data.hasEntries ? (
                  <Button
                    variant="outline"
                    onClick={downloadCsv}
                    disabled={exportCsv.isPending}
                  >
                    <Download />
                    Download CSV
                  </Button>
                ) : null}
              </div>
            }
          />
        )}
      </PayScope>
    </DashboardLayout>
  );
}

function Statement({ data, restaurantName, destination, downloads }) {
  const [reporting, setReporting] = useState(false);
  const {
    statement,
    ownerView,
    calculation,
    otherFeeCategories,
    orders,
    timeline,
    hasEntries,
  } = data;
  const badge = transferBadge({
    ownerView,
    transferStatus: statement.transfer?.status,
    eligibility: statement.eligibility,
  });
  const otherTotal = otherFeeCategories.reduce(
    (n, c) => n + (c.amountPaise ?? 0),
    0,
  );
  const hero = heroState(statement, ownerView);
  const failed = ownerView?.status === "Failed";
  const transferLine =
    statement.transfer?.status === "paid"
      ? `Paid · ${dayLabel(statement.transfer.paidAt)}`
      : statement.transfer?.status === "scheduled"
        ? `Scheduled · ${payoutDay(statement.transfer.scheduledFor)}`
        : badge.label;

  return (
    <div className="flex flex-col gap-6">
      {/* `.py-hero` — its tone and sentence follow the state */}
      <div className={cn("rounded-3xl p-6", hero.bg)}>
        <div className="grid grid-cols-1 items-start gap-6 sm:grid-cols-[1.3fr_1fr_1.3fr_1fr]">
          <div>
            <p className={cn("text-xs font-medium uppercase tracking-[0.4px]", hero.text)}>
              Net restaurant payout
            </p>
            <p
              className={cn(
                "mt-1 whitespace-nowrap text-[40px] font-bold leading-[1.2] tracking-[-0.8px] tabular-nums",
                statement.netPayoutPaise < 0 ? "text-ds-e700" : hero.text,
              )}
            >
              {rupees(statement.netPayoutPaise)}
            </p>
          </div>
          <div>
            <p className={cn("text-xs font-medium uppercase tracking-[0.4px]", hero.text)}>
              Settlement eligibility
            </p>
            <p
              className={cn(
                "mt-2 text-base font-semibold text-ds-text",
                statement.eligibility === "on_hold" && "text-ds-e700",
              )}
            >
              {statement.eligibility === "on_hold" ? "On hold" : "Eligible"}
            </p>
          </div>
          <div>
            <p className={cn("text-xs font-medium uppercase tracking-[0.4px]", hero.text)}>
              Bank-transfer status
            </p>
            <p className={cn("mt-2 flex items-center gap-2 text-base font-semibold", hero.text)}>
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-current" />
              {ownerView?.status === "Failed"
                ? "Failed · Retained for payout"
                : transferLine}
            </p>
          </div>
          <div>
            <p className={cn("text-xs font-medium uppercase tracking-[0.4px]", hero.text)}>Destination</p>
            <p className="mt-2 text-base font-semibold tabular-nums text-ds-text">
              {statement.destinationLast4
                ? `•••• ${statement.destinationLast4}`
                : "—"}
            </p>
          </div>
        </div>
        {hero.sentence ? (
          <p
            className={cn(
              "mt-5 border-t border-black/10 pt-4 text-sm owner-dark:border-white/15",
              hero.text,
            )}
          >
            {hero.sentence}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader className="pb-1">
              <h2>Statement summary · {periodLabel(statement.period)}</h2>
            </CardHeader>
            <CardContent>
              <MoneyLine
                label="Statement period"
                value={periodLabel(statement.period)}
              />
              <MoneyLine label="Restaurant" value={restaurantName ?? "—"} />
              <MoneyLine
                label="Bank-transfer status"
                value={<StatusBadge badge={badge} />}
              />
              <MoneyLine
                label="Transfer date"
                value={
                  statement.transferDate
                    ? dayLabel(statement.transferDate)
                    : "—"
                }
              />
              {statement.bankReference ? (
                <MoneyLine
                  label="Bank reference"
                  value={
                    <span className="text-[13px] tabular-nums">
                      {statement.bankReference}
                    </span>
                  }
                />
              ) : null}
              <MoneyLine
                label="Net restaurant payout"
                amountPaise={statement.netPayoutPaise}
                strong
              />
              {failed ? (
                <p className="pb-3 text-sm text-ds-text2">
                  Check that the account is active and can receive transfers.
                  Request a bank update if the details are incorrect.
                </p>
              ) : null}
              {downloads}
              {failed ? (
                <p className="mt-3 text-xs text-ds-text3">
                  Retry timing is not available. A new attempt will appear when
                  confirmed; no retry date is guaranteed.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <h2>How this is calculated</h2>
            </CardHeader>
            <CardContent>
              {hasEntries ? (
                <>
                  {calculation.lines.map((line) => (
                    <MoneyLine
                      key={line.key}
                      label={line.label}
                      amountPaise={line.amountPaise}
                      negativeRed
                    />
                  ))}
                  {otherTotal === 0 ? (
                    <MoneyLine
                      label="Other fee categories · all ₹0.00"
                      sub="Restaurant platform · Ads · Other deductions / penalties"
                      value="₹0.00"
                    />
                  ) : (
                    otherFeeCategories
                      .filter((c) => c.amountPaise)
                      .map((c) => (
                        <MoneyLine
                          key={c.key}
                          label={c.label}
                          amountPaise={-c.amountPaise}
                          negativeRed
                        />
                      ))
                  )}
                </>
              ) : (
                <p className="py-2 text-sm text-ds-text2">
                  <span className="font-semibold text-ds-text">
                    Order breakdown unavailable
                  </span>{" "}
                  — the per-order figures for this week weren&apos;t recorded.
                  The net payout below is the amount on the statement.
                </p>
              )}
              <MoneyLine
                label="Net payout"
                amountPaise={calculation.netPayoutPaise}
                strong
              />
            </CardContent>
          </Card>

          <div className="flex flex-col gap-3">
            <Card className="flex flex-col gap-3 p-6">
              <h2>Orders in this statement</h2>
              <OrdersTable
                rows={orders}
                empty="No orders in this statement."
              />
            </Card>
            <p className="text-xs text-ds-text3">
              Free delivery is the delivery charge your restaurant bore.
              Settlement fees are on food orders; dine-in dues on orders paid at
              the table; the refund adjustment is the payment fee kept on a
              refunded order.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <h3>Payout timeline</h3>
            </CardHeader>
            <CardContent>
              <Steps steps={timelineSteps(timeline)} />
              {failed ? (
                <ReportIssueCard
                  className="mt-4"
                  onReport={() => setReporting(true)}
                />
              ) : null}
            </CardContent>
          </Card>
          <PayoutDestinationCard
            destination={destination}
            restaurantName={restaurantName}
          />
          <YuloMoneyCard amountPaise={data.yuloMoneyPaise} />
          {failed ? null : (
            <ReportIssueCard onReport={() => setReporting(true)} />
          )}
        </div>
      </div>
      {reporting ? (
        <ReportIssueDrawer
          link={{ settlementId: statement.statementId }}
          defaultType={
            statement.transfer?.status === "paid"
              ? "payout_not_received"
              : undefined
          }
          context={{
            title: `Payout · ${periodLabel(statement.period)}`,
            badge,
            amountPaise: statement.netPayoutPaise,
            lines: [
              [
                statement.transfer?.status === "paid"
                  ? `Paid ${dayLabel(statement.transfer.paidAt)}`
                  : null,
                statement.destinationLast4
                  ? `Bank ending ${statement.destinationLast4}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · "),
            ],
            reference: statement.bankReference
              ? `Bank reference ${statement.bankReference}`
              : null,
            link: {
              to: `/payments/statements/${statement.statementId}`,
              label: "View payout detail",
            },
          }}
          onClose={() => setReporting(false)}
        />
      ) : null}
    </div>
  );
}
