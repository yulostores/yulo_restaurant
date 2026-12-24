// Incoming Orders (/incoming-orders) — the restaurant's approval inbox.
//
// Every customer order (delivery app checkout, table QR) arrives here as status "placed"
// and goes nowhere else: the chef KDS, the waiter portal and rider search only see it once
// it is accepted on this screen. Rejecting it cancels the order and the customer is shown
// the reason. Orders nobody answers are cancelled automatically by the server after
// `approvalTimeoutMinutes`, so each card counts down to that.
//
// Waiter-placed orders never appear here — the waiter taking the order in person is the
// restaurant accepting it.
//
// Data: GET /api/owner/:rId/orders/pending (polled — see hooks/owner/useOrderApproval.js),
// PATCH …/orders/:id/accept, PATCH …/orders/:id/reject { reason }.

import { useEffect, useMemo, useState } from "react";
import {
  BellRing, Bike, Check, Leaf, MapPin, UtensilsCrossed, Volume2, VolumeX, X,
} from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import {
  PENDING_POLL_MS, useAcceptOrder, usePendingOrders, useRejectOrder,
} from "@/hooks/owner/useOrderApproval";
import DashboardLayout from "@/components/DashboardLayout";
import OrderDetailsDialog, {
  OAgo, OEmpty, OSection, OSectionHead, customerLabel, formatDateTime, formatPrice, formatTime,
  minutesSince, oc, orderCode, placedByLabel, statusLabel,
} from "@/components/OrderDetailsDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import { useOrderSound } from "@/lib/orderAlert";
import { cn } from "@/lib/utils";

const DEFAULT_TIMEOUT_MINUTES = 15;
// Below this many minutes left, the countdown turns red.
const URGENT_MINUTES = 3;

// Re-renders every `ms` so "waiting 4m" and the countdown move without a refetch.
function useNow(ms = 15_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

// What the owner needs to know about the money before accepting. `awaitingPayment` (from
// the server) covers the one blocking case — online and not yet paid.
function paymentInfo(order) {
  if (order.awaitingPayment) {
    return {
      label: order.paymentStatus === "failed" ? "Online · payment failed" : "Online · awaiting payment",
      variant: "warn",
    };
  }
  if (order.paymentStatus === "paid") {
    return { label: order.paymentMethod === "online" ? "Paid online" : "Paid", variant: "ok" };
  }
  if (order.type === "dine_in") return { label: "Pay at table", variant: "muted" };
  if (order.paymentMethod === "card" || order.paymentMethod === "upi") {
    return { label: `${order.paymentMethod === "card" ? "Card" : "UPI"} · on hand-over`, variant: "info" };
  }
  return {
    label: order.type === "takeaway" ? "Cash at pickup" : "Cash on delivery",
    variant: "info",
  };
}

function whereLabel(order) {
  if (order.type === "dine_in") {
    return order.tableNumber ? `Table ${order.tableNumber}` : "Dine-in";
  }
  return order.type === "takeaway" ? "Takeaway" : "Delivery";
}

function addressLine(address) {
  if (!address) return null;
  const head = [address.houseNumber, address.building].filter(Boolean).join(", ");
  const rest = [address.street, address.area, address.city, address.pincode]
    .filter(Boolean)
    .join(", ");
  return [head, rest].filter(Boolean).join(" · ") || null;
}

/* ── Reject dialog ── */
function RejectDialog({ order, reasons, busy, error, onCancel, onConfirm }) {
  // "Unable to deliver to this address" means nothing for a table or a pickup order.
  const presets = (reasons ?? []).filter(
    (r) => r.toLowerCase() !== "other" && (order?.type === "delivery" || !/deliver/i.test(r)),
  );
  const [choice, setChoice] = useState(null); // a preset, or "other"
  const [custom, setCustom] = useState("");

  const reason = choice === "other" ? custom.trim() : choice;
  const valid = Boolean(reason) && reason.length >= 3;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Reject order ${orderCode(order)}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-[20px] bg-ds-card p-6 shadow-e3">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">Reject {orderCode(order)}?</h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="grid h-10 w-10 place-items-center rounded-full text-ds-text2 hover:bg-ds-n75 hover:text-ds-text"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mb-4 text-sm text-ds-text3">
          The order will be cancelled and the customer will see this reason.
          {order.paymentMethod === "online" && order.paymentStatus === "paid"
            ? " They paid online, so it will be flagged for a refund."
            : ""}
        </p>

        <div className="flex flex-wrap gap-2">
          {presets.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setChoice(r)}
              className={cn(
                "h-10 rounded-full border px-3 text-sm font-medium transition-colors",
                choice === r
                  ? "border-ds-e500 bg-ds-e100 font-semibold text-ds-e700"
                  : "border-ds-border bg-ds-n0 text-ds-text2 hover:border-ds-p200 hover:bg-ds-p50 hover:text-ds-p700",
              )}
            >
              {r}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setChoice("other")}
            className={cn(
              "h-10 rounded-full border px-3 text-sm font-medium transition-colors",
              choice === "other"
                ? "border-ds-e500 bg-ds-e100 font-semibold text-ds-e700"
                : "border-ds-border bg-ds-n0 text-ds-text2 hover:border-ds-p200 hover:bg-ds-p50 hover:text-ds-p700",
            )}
          >
            Other…
          </button>
        </div>

        {choice === "other" ? (
          <textarea
            autoFocus
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            maxLength={200}
            rows={3}
            placeholder="Tell the customer why (at least 3 characters)"
            className="mt-3 w-full resize-none rounded-2xl border border-ds-border bg-ds-n25 px-4 py-3 text-sm text-ds-text outline-none transition-colors focus:border-ds-p500 focus:bg-ds-n0"
          />
        ) : null}

        {error ? (
          <p className={cn("mt-3", oc.errNote)}>{error}</p>
        ) : null}

        <div className="mt-6 flex gap-3">
          <Button type="button" variant="secondary" size="lg" className="flex-1" onClick={onCancel} disabled={busy}>
            Keep order
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="lg"
            className="flex-1"
            disabled={!valid || busy}
            onClick={() => onConfirm(reason)}
          >
            {busy ? "Rejecting…" : "Reject order"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ── One pending order ── */
function ApprovalCard({ order, now, timeoutMinutes, busy, onAccept, onReject, onView }) {
  const waited = minutesSince(order.createdAt, now);
  const left = Math.max(0, timeoutMinutes - waited);
  const urgent = left <= URGENT_MINUTES;
  const payment = paymentInfo(order);
  const items = order.items ?? [];
  const who = customerLabel(order);
  const address = order.type === "delivery" ? addressLine(order.deliveryAddress) : null;
  const total = order.grandTotal ?? order.subtotal;

  const count = items.reduce((n, i) => n + (i.quantity ?? 0), 0);
  const round = order.round ?? order.batchNumber;

  return (
    <article
      className={cn(
        oc.card,
        // `.ocard.late`: a red ring and a red header band once it is about to auto-cancel.
        urgent && "shadow-[0_0_0_2px_var(--error-500),var(--elevation-1)]",
      )}
    >
      <div className={cn(oc.top, urgent && "-mx-6 -mt-6 rounded-t-[20px] bg-ds-e100 px-6 py-4")}>
        <div className="min-w-0">
          <p className={cn(oc.who, "flex items-center gap-1.5")}>
            {order.type === "dine_in" ? (
              <UtensilsCrossed className="h-4 w-4 shrink-0 text-ds-text3" />
            ) : (
              <Bike className="h-4 w-4 shrink-0 text-ds-text3" />
            )}
            <span className="truncate">
              {whereLabel(order)}
              {order.type === "dine_in" && round > 1 ? ` · Round ${round}` : ""}
            </span>
          </p>
          <p className={oc.sub}>
            Order {orderCode(order)} / {who ?? "Customer"}
          </p>
          <p className={oc.when}>{formatDateTime(order.createdAt)}</p>
        </div>
        <div className={oc.rt}>
          <Badge variant="default" className={cn(urgent && "owner:bg-ds-n0")}>{statusLabel("placed")}</Badge>
          <OAgo late={urgent} title={`Placed at ${formatTime(order.createdAt)}`}>
            {waited === 0 ? "Placed just now" : `Placed ${waited} min ago`}
          </OAgo>
          <span className={cn("text-xs font-medium", urgent ? "font-semibold text-ds-e700" : "text-ds-text3")}>
            {left === 0 ? "auto-cancelling…" : `auto-cancels in ${left}m`}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={payment.variant}>{payment.label}</Badge>
        </div>
        <p className="text-xs text-ds-text3">{placedByLabel(order)}</p>
        {address ? (
          <p className="flex items-start gap-1 text-xs text-ds-text3">
            <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
            <span>{address}</span>
          </p>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-2xl border border-ds-border-card">
        {items.map((item, i) => (
          <div
            key={item.menuItemId ?? i}
            className="flex items-start justify-between gap-3 border-b border-ds-border-card px-4 py-2.5 last:border-0"
          >
            <div className="min-w-0">
              <p className="text-sm text-ds-text">
                <span className="font-semibold">{item.quantity}×</span> {item.name}
              </p>
              {item.note ? <p className="text-xs text-ds-text3">“{item.note}”</p> : null}
            </div>
            <span className="shrink-0 text-sm tabular-nums text-ds-text2">
              {formatPrice((item.price ?? 0) * (item.quantity ?? 0))}
            </span>
          </div>
        ))}
      </div>

      {order.specialInstructions ? (
        <p className="text-xs italic text-ds-text3">
          Kitchen note: “{order.specialInstructions}”
        </p>
      ) : null}

      {order.cookingInstructions ? (
        <p className="text-xs italic text-ds-text3">
          Cooking request: “{order.cookingInstructions}”
        </p>
      ) : null}

      {order.cookingRequests || order.extraCutlery || order.vegFleetOptIn ? (
        <div className="flex flex-wrap gap-1.5">
          {order.cookingRequests ? <Badge variant="muted">Cooking requests</Badge> : null}
          {order.extraCutlery ? <Badge variant="muted">Extra cutlery</Badge> : null}
          {order.vegFleetOptIn ? (
            <Badge variant="ok" className="gap-1">
              <Leaf className="h-3 w-3" /> Veg-only delivery
            </Badge>
          ) : null}
        </div>
      ) : null}

      <div className={cn(oc.mid, "mt-auto")}>
        <span className="flex flex-col">
          <span className={oc.icount}>
            {count} {count === 1 ? "item" : "items"}
          </span>
          <button
            type="button"
            onClick={onView}
            className="w-fit text-xs font-semibold text-ds-p700 underline-offset-2 hover:underline"
          >
            View full details
          </button>
        </span>
        <span className={oc.amt}>{formatPrice(total)}</span>
      </div>

      {order.awaitingPayment ? (
        <p className={cn(oc.warnNote, "text-xs")}>
          The customer hasn't finished paying online yet. You can accept it once the payment
          goes through — or reject it now.
        </p>
      ) : null}

      <div className={cn(oc.acts, "flex-nowrap")}>
        <button type="button" onClick={onReject} disabled={busy} className={oc.textBtn}>
          <X className="h-4 w-4" /> Reject
        </button>
        <Button
          type="button"
          size="lg"
          className="flex-1"
          onClick={onAccept}
          disabled={busy || order.awaitingPayment}
          title={order.awaitingPayment ? "Waiting for the customer's online payment" : undefined}
        >
          <Check /> {busy ? "Working…" : "Accept order"}
        </Button>
      </div>
    </article>
  );
}

export default function IncomingOrders() {
  const { restaurantId } = useOwnerAuth();
  const now = useNow();

  const { data, isLoading, isError, error, dataUpdatedAt } = usePendingOrders(restaurantId);
  const accept = useAcceptOrder(restaurantId);
  const reject = useRejectOrder(restaurantId);

  // Several cards can be mid-request at once (accept one, then another before the first
  // answers) — each keeps its own busy state until its own request settles.
  const [busyIds, setBusyIds] = useState(() => new Set());
  const setBusy = (id, on) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const [notice, setNotice] = useState(null); // { tone: "ok" | "error", text }
  const [rejecting, setRejecting] = useState(null);
  const [rejectError, setRejectError] = useState("");
  const [viewing, setViewing] = useState(null);
  const [soundOn, setSoundOn] = useOrderSound();

  const orders = useMemo(() => data?.orders ?? [], [data]);
  const timeoutMinutes = data?.approvalTimeoutMinutes ?? DEFAULT_TIMEOUT_MINUTES;
  const count = data?.count ?? orders.length;

  // A notice is about one action — let it fade rather than linger over later ones.
  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  async function handleAccept(order) {
    setBusy(order._id, true);
    setNotice(null);
    try {
      await accept.mutateAsync({ orderId: order._id });
      setNotice({
        tone: "ok",
        text: `${orderCode(order)} accepted — sent to the kitchen${order.type === "delivery" ? " and rider search has started" : ""}.`,
      });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, "Couldn't accept that order. Please try again.") });
    } finally {
      setBusy(order._id, false);
    }
  }

  async function handleReject(reason) {
    const order = rejecting;
    setBusy(order._id, true);
    setRejectError("");
    try {
      await reject.mutateAsync({ orderId: order._id, reason });
      setRejecting(null);
      setNotice({ tone: "ok", text: `${orderCode(order)} rejected. The customer has been told why.` });
    } catch (err) {
      if (err?.code === "ORDER_ALREADY_DECIDED") {
        setRejecting(null);
        setNotice({ tone: "error", text: errorMessage(err) });
      } else {
        setRejectError(errorMessage(err, "Couldn't reject that order. Please try again."));
      }
    } finally {
      setBusy(order._id, false);
    }
  }

  function toggleSound() {
    setSoundOn(!soundOn);
  }

  return (
    <DashboardLayout>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-ds-text2">
          New customer orders wait here until you accept them — only then do they reach the
          kitchen and your waiters. Unanswered orders are cancelled automatically after{" "}
          {timeoutMinutes} minutes.
        </p>
        <div className="flex items-center gap-3">
          <span className="text-xs text-ds-text3">
            Refreshes every {Math.round(PENDING_POLL_MS / 1000)}s
            {dataUpdatedAt ? ` · updated ${formatTime(dataUpdatedAt)}` : ""}
          </span>
          <Button type="button" variant="secondary" onClick={toggleSound} aria-pressed={soundOn}>
            {soundOn ? <Volume2 /> : <VolumeX />}
            Sound {soundOn ? "on" : "off"}
          </Button>
        </div>
      </div>

      {notice ? (
        <p className={notice.tone === "ok" ? oc.okNote : oc.errNote} role="status">
          {notice.text}
        </p>
      ) : null}

      {isError ? (
        <p className={oc.errNote}>
          {errorMessage(error, "Couldn't load incoming orders. Retrying…")}
        </p>
      ) : null}

      {isLoading ? (
        <p className="animate-pulse py-10 text-center text-sm text-ds-text3">
          Loading incoming orders…
        </p>
      ) : orders.length === 0 && !isError ? (
        <div className="rounded-[20px] bg-ds-card shadow-e1">
          <OEmpty icon={BellRing} title="No orders waiting">
            New orders will appear here with a sound alert. Keep this portal open during
            service.
          </OEmpty>
        </div>
      ) : (
        <OSection tone="new">
          <OSectionHead title="New orders" count={count} tone="new" />
          <div className={oc.grid}>
            {orders.map((order) => (
              <ApprovalCard
                key={order._id}
                order={order}
                now={now}
                timeoutMinutes={timeoutMinutes}
                busy={busyIds.has(order._id)}
                onAccept={() => handleAccept(order)}
                onReject={() => {
                  setRejectError("");
                  setRejecting(order);
                }}
                onView={() => setViewing(order)}
              />
            ))}
          </div>
        </OSection>
      )}

      {count > orders.length ? (
        <p className="text-center text-xs text-ds-text3">
          Showing the {orders.length} oldest of {count} waiting orders.
        </p>
      ) : null}

      {rejecting ? (
        <RejectDialog
          order={rejecting}
          reasons={data?.rejectionReasons}
          busy={busyIds.has(rejecting._id)}
          error={rejectError}
          onCancel={() => setRejecting(null)}
          onConfirm={handleReject}
        />
      ) : null}

      {viewing ? <OrderDetailsDialog order={viewing} onClose={() => setViewing(null)} /> : null}
    </DashboardLayout>
  );
}
