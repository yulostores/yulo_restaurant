// Bills (/bill) — GET /api/owner/:rId/bills and /bills/:billId.
//
// A bill belongs to a table SESSION (a whole sitting), not to a single order, so it
// batches every round the table ordered. The list is filterable by status, type and free
// text over the receipt number and table; opening one shows the full receipt — the same
// document the waiter settles against and the guest pays from (components/BillDocument.jsx).
//
// Arriving with ?orderId= resolves that order to the bill it landed on
// (GET /api/owner/:rId/orders/:orderId/bill), which is how the Manage Orders screen opens
// the bill for a given order.

import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Minus, Printer, Receipt, Trash2, Wallet } from "lucide-react";
import { printBill } from "@/lib/printBill";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import {
  useBill,
  useBillForOrder,
  useBills,
  useEditBillItem,
  useGenerateBill,
  useMarkBillPaid,
  useOpenTables,
  useReleaseBillPayment,
  useSetBillDiscount,
  useSetBillServiceCharge,
} from "@/hooks/owner/useBills";
import { useToast } from "@/components/Toaster";
import BillDocument from "@/components/BillDocument";
import BillsExport from "@/components/BillsExport";
import ConfirmPaymentDialog from "@/components/ConfirmPaymentDialog";
import DashboardLayout from "@/components/DashboardLayout";
import { OEmpty, OSection, OSectionHead, SearchField, oc } from "@/components/OrderDetailsDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDateTime, formatMoney, humanize } from "@/lib/bill";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

// Redesign vocabulary: `.h2` card titles, `.meta` lines and `.chip` filters.
const h2 = "text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text";
const meta = "text-sm leading-snug text-ds-text3";
const chip = (on) =>
  cn(
    "h-10 rounded-full border px-3 text-sm font-medium transition-colors",
    on
      ? "border-ds-p500 bg-ds-p500 font-semibold text-white"
      : "border-ds-border bg-ds-n0 text-ds-text2 hover:border-ds-p200 hover:bg-ds-p50 hover:text-ds-p700",
  );
const subhead = "mb-2 text-sm font-semibold text-ds-text";

// ── Settling a dine-in bill at the counter ───────────────────────────
// Counter methods only — an online payment is the guest's own (QR menu), never marked here.
const COUNTER_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
];

function counterErrorMessage(err) {
  if (err?.code === "PAID_ONLINE") {
    return "The guest is paying this bill online — it will show as paid in a moment. Don't take payment at the counter.";
  }
  if (err?.code === "PAYMENT_IN_PROGRESS") {
    return "The guest's online payment is going through — wait for it to show as paid.";
  }
  if (err?.code === "BILL_ALREADY_PAID") return "This bill has already been paid.";
  if (err?.code === "BILL_TOTAL_CHANGED") {
    return "A round was added to this table since the bill was opened — check the new total, then mark it paid.";
  }
  return errorMessage(err);
}

function CounterSettle({ restaurantId, bill }) {
  const toast = useToast();
  const markPaid = useMarkBillPaid(restaurantId);
  const release = useReleaseBillPayment(restaurantId);
  const [method, setMethod] = useState("cash");
  const [confirmRelease, setConfirmRelease] = useState(false);
  // "Mark as paid" opens a confirmation first; the bill is closed only from there.
  const [confirmPaid, setConfirmPaid] = useState(false);
  const [error, setError] = useState("");
  // A guest started paying this bill online at some point (the Razorpay order is on it). If
  // they abandoned it the bill may still be held at that total with the table locked.
  const onlineStarted = Boolean(bill.payment?.intentId);

  async function settle() {
    setError("");
    try {
      await markPaid.mutateAsync({ billId: bill._id, method, expectedTotal: bill.charges?.grandTotal });
      toast.success(`Bill settled by ${COUNTER_METHODS.find((m) => m.value === method)?.label}`);
    } catch (err) {
      const message = counterErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setConfirmPaid(false);
    }
  }

  async function releasePayment() {
    setError("");
    try {
      await release.mutateAsync({ billId: bill._id });
      toast.success("Payment released — the table can order again or pay at the counter");
    } catch (err) {
      const message = counterErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setConfirmRelease(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-6 print:hidden">
      <div>
        <h2 className={h2}>Settle at the counter</h2>
        <p className={meta}>
          For a guest paying cash, UPI or card at the counter. Guests paying online do it from the
          table QR — it settles on its own.
        </p>
      </div>
      <div className="space-y-4">
        {error ? (
          <p className={oc.errNote}>{error}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {COUNTER_METHODS.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setMethod(m.value)}
              className={chip(method === m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <Button size="lg" onClick={() => setConfirmPaid(true)} disabled={markPaid.isPending} className="w-full sm:w-auto">
          {markPaid.isPending ? "Settling…" : `Mark ${formatMoney(bill.charges?.grandTotal)} as paid`}
        </Button>
        <ConfirmPaymentDialog
          open={confirmPaid}
          amount={bill.charges?.grandTotal}
          methodLabel={COUNTER_METHODS.find((m) => m.value === method)?.label ?? method}
          tableNumber={bill.tableNumber}
          pending={markPaid.isPending}
          onConfirm={settle}
          onCancel={() => setConfirmPaid(false)}
        />

        {onlineStarted ? (
          <div className={oc.warnNote}>
            <p className="font-semibold">A guest started paying this bill online.</p>
            <p className="mt-0.5 text-xs">
              If they abandoned it, release the payment so the table can order again. It&apos;s
              refused while their payment is actually going through.
            </p>
            {confirmRelease ? (
              <div className="mt-3 flex gap-2">
                <Button size="sm" onClick={releasePayment} disabled={release.isPending}>
                  {release.isPending ? "Releasing…" : "Yes, release it"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setConfirmRelease(false)}>
                  Keep waiting
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setConfirmRelease(true)}>
                Release payment
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

// ── Single bill ──────────────────────────────────────────────────────
// ── Editing an open table bill (before payment) ──────────────────────
// Lower a dish's quantity or remove it, and set a discount. Each change re-totals the bill on
// the server and is listed under "Changes made".
function EditBill({ restaurantId, bill }) {
  const editItem = useEditBillItem(restaurantId);
  const setDiscount = useSetBillDiscount(restaurantId);
  const toast = useToast();
  const current = (bill.discountsApplied ?? []).find((d) => d.manual) ?? null;
  const [type, setType] = useState(current?.manualType ?? "percent");
  const [value, setValue] = useState(current?.manualValue != null ? String(current.manualValue) : "");
  const [error, setError] = useState("");

  const rounds = (bill.batches ?? []).filter((b) => b.status !== "cancelled" && (b.items ?? []).length > 0);

  async function changeQty(batch, lineIndex, quantity) {
    setError("");
    try {
      await editItem.mutateAsync({ billId: bill._id, orderId: batch.orderId, lineIndex, quantity });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function applyDiscount(e) {
    e.preventDefault();
    setError("");
    const n = value === "" ? 0 : Number(value);
    if (!Number.isFinite(n) || n < 0) {
      setError("Enter a discount of 0 or more.");
      return;
    }
    try {
      await setDiscount.mutateAsync({ billId: bill._id, type, value: n });
      toast.success(n > 0 ? "Discount applied" : "Discount removed");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const serviceCharge = useSetBillServiceCharge(restaurantId);
  const busy = editItem.isPending || setDiscount.isPending || serviceCharge.isPending;

  async function toggleServiceCharge() {
    setError("");
    try {
      await serviceCharge.mutateAsync({ billId: bill._id, enabled: !!bill.serviceChargeRemoved });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-6 print:hidden">
      <div>
        <h2 className={h2}>Edit bill</h2>
        <p className={meta}>
          Remove a dish or lower its quantity, take off the service charge, or give a discount — before the bill is paid.
        </p>
      </div>
      <div className="space-y-4">
        {rounds.map((batch) => (
          <div key={batch.orderId}>
            <p className={subhead}>
              Round {batch.round ?? ""}
            </p>
            <ul className="divide-y divide-ds-border-card rounded-2xl border border-ds-border-card">
              {batch.items.map((item, lineIndex) => (
                <li key={`${batch.orderId}-${lineIndex}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-ds-text">
                  <span className="min-w-0 truncate">
                    {item.quantity} × {item.name}
                    <span className="ml-2 text-ds-text3">{formatMoney(item.lineTotal)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy || item.quantity <= 1}
                      onClick={() => changeQty(batch, lineIndex, item.quantity - 1)}
                      aria-label={`One less ${item.name}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => changeQty(batch, lineIndex, 0)}
                      aria-label={`Remove ${item.name}`}
                      className="owner:border-ds-e500 owner:text-ds-e700 owner:hover:bg-ds-e100 owner:hover:text-ds-e700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}

        {/* The restaurant's fixed service charge (Store Settings) — on or off for this bill. */}
        {bill.serviceChargeRemoved || bill.charges?.serviceChargeAmount ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ds-border p-4 text-sm text-ds-text">
            <span>
              Service charge{" "}
              <span className="text-ds-text3">
                {bill.serviceChargeRemoved ? "— removed from this bill" : formatMoney(bill.charges?.serviceChargeAmount)}
              </span>
            </span>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={toggleServiceCharge}>
              {bill.serviceChargeRemoved ? "Add service charge" : "Remove service charge"}
            </Button>
          </div>
        ) : null}

        <form onSubmit={applyDiscount} className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="bill-discount" className="mb-1.5 block text-sm font-medium text-ds-text">Discount</label>
            <div className="flex">
              <select
                aria-label="Discount type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="h-11 rounded-l-full border border-r-0 border-ds-border bg-ds-n75 pl-4 pr-2 text-sm text-ds-text outline-none"
              >
                <option value="percent">%</option>
                <option value="flat">₹</option>
              </select>
              <Input
                id="bill-discount"
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ""))}
                placeholder={type === "percent" ? "e.g. 10" : "e.g. 50"}
                className="w-28 rounded-l-none owner:rounded-l-none"
              />
            </div>
          </div>
          <Button type="submit" disabled={busy}>{current ? "Update discount" : "Apply discount"}</Button>
          {current ? (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => { setValue(""); setDiscount.mutateAsync({ billId: bill._id, type, value: 0 }).catch((err) => setError(errorMessage(err))); }}>
              Remove discount
            </Button>
          ) : null}
        </form>

        {error ? <p role="alert" className="text-sm text-ds-e700">{error}</p> : null}

        {(bill.adjustments ?? []).length > 0 ? (
          <div>
            <p className={subhead}>Changes made</p>
            <ul className="space-y-0.5 text-xs text-ds-text3">
              {bill.adjustments.map((a, i) => (
                <li key={i}>
                  {formatDateTime(a.at)} ·{" "}
                  {a.kind === "service_charge"
                    ? a.discount === "removed" ? "Service charge removed" : "Service charge added back"
                    : a.kind === "discount"
                    ? a.discount === "removed" ? "Discount removed" : `Discount set to ${a.discount}`
                    : a.toQty === 0
                      ? `Removed ${a.itemName} (was ${a.fromQty})`
                      : `${a.itemName}: ${a.fromQty} → ${a.toQty}`}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

// ── Tables waiting for their bill ────────────────────────────────────
function OpenTables({ restaurantId, onOpenBill }) {
  const { data: tables = [] } = useOpenTables(restaurantId);
  const generate = useGenerateBill(restaurantId);
  const [error, setError] = useState("");
  if (tables.length === 0) return null;

  async function gen(t) {
    setError("");
    try {
      const bill = await generate.mutateAsync({ sessionId: t.sessionId });
      onOpenBill(bill._id);
    } catch (err) {
      setError(
        err?.code === "ORDERS_PENDING"
          ? `Table ${t.table}: some rounds aren't served yet — mark them served first.`
          : errorMessage(err),
      );
    }
  }

  // The design's "Invoice requested" strip (`.o-section.tinted.req` with `.reqcard`s).
  return (
    <OSection tone="req">
      <OSectionHead title="Tables to bill" count={tables.length} icon={Receipt} tone="req">
        <span className="text-sm text-ds-text2">Generate a table&apos;s bill once everything is served.</span>
      </OSectionHead>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {tables.map((t) => (
          <div key={t.sessionId} className="flex flex-col gap-3 rounded-2xl border border-ds-p400 bg-ds-card p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-11 min-w-[2.75rem] shrink-0 place-items-center rounded-xl bg-ds-w100 px-2 text-base font-semibold text-ds-p700">
                {/^\d+$/.test(String(t.table ?? "")) ? `T${t.table}` : (t.table ?? "—")}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-medium text-ds-text">{t.table ? `Table ${t.table}` : "—"}</p>
                <p className="text-xs font-medium text-ds-text2">
                  {t.rounds} round{t.rounds === 1 ? "" : "s"} · {t.itemCount} item{t.itemCount === 1 ? "" : "s"}
                </p>
              </div>
              <span className="text-xl font-bold tabular-nums text-ds-text">{formatMoney(t.subtotal)}</span>
            </div>
            {!t.allServed ? <Badge variant="warn" className="w-fit">Not all served</Badge> : null}
            {t.bill ? (
              <Button variant="outline" className="w-full" onClick={() => onOpenBill(t.bill._id)}>
                Open bill {t.bill.billNumber ?? ""}
              </Button>
            ) : (
              <Button className="w-full" disabled={!t.allServed || generate.isPending} onClick={() => gen(t)}>
                <Receipt /> Generate bill
              </Button>
            )}
          </div>
        ))}
      </div>
      {error ? <p role="alert" className="text-sm text-ds-e700">{error}</p> : null}
    </OSection>
  );
}

function BillView({ restaurantId, bill, isLoading, isError, error, onBack }) {
  const [historyOpen, setHistoryOpen] = useState(false);

  if (isError) {
    return <p className={oc.errNote}>Failed to load bill: {error.message}</p>;
  }
  if (isLoading) {
    return <p className="text-sm text-ds-text3">Loading bill…</p>;
  }
  if (!bill) {
    return (
      <>
        <BackLink onBack={onBack} />
        <p className="text-sm text-ds-text3">
          This order has not been billed yet. A dine-in bill is raised when the table&apos;s
          bill is first opened, and settled when the guest pays.
        </p>
      </>
    );
  }

  return (
    <>
      <BackLink onBack={onBack} />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="max-w-none text-[32px] font-bold leading-tight tracking-[-0.64px] text-ds-text">Bill {bill.billNumber ?? bill.reference}</h1>
          <p className="text-sm text-ds-text3">
            {[
              bill.tableNumber ? `Table ${bill.tableNumber}` : humanize(bill.type),
              bill.restaurant?.name,
              bill.payment?.paidAt
                ? `paid ${formatDateTime(bill.payment.paidAt)}`
                : `raised ${formatDateTime(bill.createdAt)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Badge variant={bill.payment?.isPaid ? "ok" : "warn"} className="capitalize">
            {bill.status}
          </Badge>
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => setHistoryOpen((open) => !open)}
          >
            <Receipt className="h-4 w-4" />
            {historyOpen ? "Hide details" : "View details"}
          </Button>
          <Button variant="outline" className="gap-2" onClick={() => printBill(bill)}>
            <Printer className="h-4 w-4" /> Print
          </Button>
          {/* What this paid dine-in bill earns the restaurant (Payments & Payouts). */}
          {bill.payment?.isPaid && bill.type === "dine_in" ? (
            <Button asChild variant="outline" className="gap-2">
              <Link to={`/payments/bills/${bill._id}`}>
                <Wallet className="h-4 w-4" /> Payment details
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <Card className="p-6">
        <BillDocument
          bill={bill}
          historyOpen={historyOpen}
          onToggleHistory={setHistoryOpen}
        />
      </Card>

      {bill.type === "dine_in" && !bill.payment?.isPaid && bill.status === "open" ? (
        <>
          <EditBill key={bill._id} restaurantId={restaurantId} bill={bill} />
          <CounterSettle restaurantId={restaurantId} bill={bill} />
        </>
      ) : null}
    </>
  );
}

function BackLink({ onBack }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="flex w-fit items-center gap-1.5 text-sm font-medium text-ds-text2 hover:text-ds-p700 print:hidden"
    >
      <ArrowLeft className="h-4 w-4" /> Back to all bills
    </button>
  );
}

// ── Bill list ────────────────────────────────────────────────────────
const STATUSES = [
  { value: "",     label: "All" },
  { value: "open", label: "Open" },
  { value: "paid", label: "Paid" },
];

const TYPES = [
  { value: "",         label: "All types" },
  { value: "dine_in",  label: "Dine in" },
  { value: "delivery", label: "Delivery" },
  { value: "takeaway", label: "Takeaway" },
];

// The bill opened by ?billId=, or the one an ?orderId= resolves to. Kept as its own
// component so each hook runs only for the mode actually in use.
function BillRoute({ restaurantId, billId, orderId, onBack }) {
  const byId = useBill(restaurantId, billId);
  const byOrder = useBillForOrder(restaurantId, orderId);
  const source = billId ? byId : byOrder;

  return (
    <BillView
      restaurantId={restaurantId}
      bill={source.data ?? null}
      isLoading={source.isLoading}
      isError={source.isError}
      error={source.error}
      onBack={onBack}
    />
  );
}

export default function BillDetails() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { restaurantId } = useOwnerAuth();

  const billId = searchParams.get("billId");
  const orderId = searchParams.get("orderId");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [query, setQuery] = useState("");

  const { data: bills = [], isLoading, isError, error } = useBills(restaurantId, {
    limit: 50,
    ...(status && { status }),
    ...(type && { type }),
    ...(query.trim() && { q: query.trim() }),
  });

  if (!restaurantId) {
    return (
      <DashboardLayout>
        <p className="text-ds-text3">No restaurant is linked to this account yet.</p>
      </DashboardLayout>
    );
  }

  if (billId || orderId) {
    return (
      <DashboardLayout>
        <BillRoute
          restaurantId={restaurantId}
          billId={billId}
          orderId={orderId}
          onBack={() => setSearchParams({})}
        />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <button
        type="button"
        onClick={() => navigate("/orders")}
        className="flex w-fit items-center gap-1.5 text-sm font-medium text-ds-text2 hover:text-ds-p700"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Manage Orders
      </button>

      <p className="-mt-2 max-w-2xl text-sm text-ds-text2">
        Every receipt this restaurant has issued — the table it was raised for, its tax and
        discount breakdown, and the rounds behind it.
      </p>

      <OpenTables restaurantId={restaurantId} onOpenBill={(id) => setSearchParams({ billId: id })} />

      <BillsExport restaurantId={restaurantId} />

      {isError ? <p className={oc.errNote}>Failed to load: {error.message}</p> : null}

      <div className="flex flex-wrap items-center gap-3">
        <SearchField value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Bill no. or table" />
        <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
          {/* `.tabs`: status as a pill segmented control. */}
          <div role="tablist" aria-label="Bill status" className="inline-flex gap-0.5 rounded-full bg-ds-n75 p-1">
            {STATUSES.map((st) => (
              <button
                key={st.value || "all"}
                type="button"
                role="tab"
                aria-selected={status === st.value}
                onClick={() => setStatus(st.value)}
                className={cn(
                  "h-10 rounded-full px-4 text-sm font-semibold transition-colors",
                  status === st.value ? "bg-ds-p500 text-white" : "text-ds-text2 hover:text-ds-text",
                )}
              >
                {st.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <button
                key={t.value || "all-types"}
                type="button"
                onClick={() => setType(t.value)}
                className={chip(type === t.value)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <OSection>
        <OSectionHead title="Bills" count={bills.length} />
        {bills.length === 0 ? (
          <OEmpty icon={Receipt}>{isLoading ? "Loading bills…" : "No bills match these filters."}</OEmpty>
        ) : (
          <div className={oc.grid}>
            {bills.map((b) => (
              <button
                key={b._id}
                type="button"
                onClick={() => setSearchParams({ billId: b._id })}
                className={cn(oc.card, "text-left transition-shadow hover:shadow-[0_0_0_1px_var(--primary-200),var(--elevation-1)]")}
              >
                <span className={cn(oc.top, "w-full")}>
                  <span className="min-w-0">
                    <span className={cn(oc.who, "flex items-center gap-1.5")}>
                      <Receipt className="h-4 w-4 shrink-0 text-ds-p700" />
                      {b.billNumber ?? b.reference}
                    </span>
                    <span className={cn(oc.sub, "block")}>
                      {b.tableNumber ? `Table ${b.tableNumber}` : "—"} / {humanize(b.type)}
                    </span>
                    <span className={cn(oc.when, "block")}>{formatDateTime(b.createdAt)}</span>
                  </span>
                  <Badge variant={b.status === "paid" ? "ok" : "warn"} className="shrink-0 capitalize">
                    {b.status}
                  </Badge>
                </span>
                <span className={cn(oc.mid, "w-full")}>
                  <span className={cn(oc.icount, "capitalize")}>{b.payment?.method ?? "—"}</span>
                  <span className={oc.amt}>{formatMoney(b.charges?.grandTotal)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </OSection>
    </DashboardLayout>
  );
}
