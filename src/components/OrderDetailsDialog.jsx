// Everything known about a single order, in one panel.
//
// The list views deliberately show a summary line per order — a table with four rounds
// on it is unreadable if every line item is inlined. This is where the rest lives: which
// table and sitting the order belongs to, which round of that sitting it is, who rang it
// in, every line item with its quantity, price and note, and the full status timeline
// with the time and person behind each transition.
//
// The timeline comes from the server's Order.statusHistory. Orders placed before that
// field existed carry only their 'placed' entry (see the backfill script), so the panel
// degrades to showing the current status alone rather than pretending to a history it
// doesn't have.

import { Search, X } from "lucide-react";
import RiderPickupOtp from "@/components/RiderPickupOtp";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// 'placed' is a customer order the restaurant hasn't accepted yet (Incoming Orders);
// 'confirmed' is accepted, not yet started by the kitchen.
const STATUS_LABEL = {
  placed: "Awaiting acceptance",
  confirmed: "Accepted",
  preparing: "Preparing",
  ready: "Ready to serve",
  served: "Served",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export function statusLabel(status) {
  return STATUS_LABEL[status] ?? String(status ?? "").replace(/_/g, " ") ?? "—";
}

// Badge colour per status. The chef screen also renders these (outside the owner theme),
// so the original colours stay the default; the four statuses the redesign colours
// differently use `status-*` Badge variants that switch only under `owner:` — awaiting
// acceptance in the brand tint, ready green, served blue, completed green.
export function statusVariant(status) {
  const key = String(status ?? "").toLowerCase();
  if (key === "served") return "statusServed";
  if (key === "delivered") return "ok";
  if (key === "ready") return "statusReady";
  if (key === "completed") return "statusCompleted";
  if (key === "preparing" || key === "out_for_delivery") return "warn";
  if (key === "cancelled") return "danger";
  if (key === "placed") return "statusPlaced";
  return "muted";
}

export function formatPrice(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

export function formatTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Whole minutes since `value` (0 for missing/future). `now` is injectable so a ticking
// screen can pass one clock to every card.
export function minutesSince(value, now = Date.now()) {
  if (!value) return 0;
  return Math.max(0, Math.floor((now - new Date(value).getTime()) / 60_000));
}

export function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// "Waiter Ravi", "Guest (QR)", "Customer app" — one line that answers "who put this in".
export function placedByLabel(order) {
  if (order?.staff?.name) {
    const role = order.staff.role ? order.staff.role[0].toUpperCase() + order.staff.role.slice(1) : "Staff";
    return `${role} · ${order.staff.name}`;
  }
  if (order?.placedBy === "guest") return "Guest · table QR";
  if (order?.placedBy === "customer") return "Customer · app";
  return "—";
}

// "Priya Sharma · 9876543210", or "Guest" when a walk-in gave nothing. The one line that
// answers "whose order is this", which no order screen could answer at all before the API
// started resolving it (services/orderView.service.js's enrichOrders).
//
// Deliberately distinct from placedByLabel above: that says which DOOR the order came
// through (waiter / table QR / app), this says WHO it is for. A waiter-placed order has a
// customer too, and an app order placed by the customer themselves still needs naming.
export function customerLabel(order) {
  const customer = order?.customer;
  const name = customer?.name ?? order?.customerName ?? null;
  const phone = customer?.phone ?? order?.customerPhone ?? null;

  if (name && phone) return `${name} · ${phone}`;
  if (name) return name;
  if (phone) return phone;
  // A dine-in walk-in who ordered without giving details is genuinely anonymous — say so
  // plainly rather than showing an em dash that reads as missing data.
  return order?.type === "dine_in" ? "Walk-in guest" : null;
}

const CANCELLED_BY = {
  restaurant: "Rejected by the restaurant",
  customer: "Cancelled by the customer",
  system: "Cancelled automatically — not accepted in time",
  kitchen: "Cancelled by the kitchen",
  waiter: "Cancelled by a waiter",
  admin: "Cancelled by Yulo support",
};

// Who ended a cancelled order, in words. Orders cancelled before the field existed have no
// `cancelledBy` and read simply "Cancelled".
export function cancelledByLabel(order) {
  return CANCELLED_BY[order?.cancelledBy] ?? "Cancelled";
}

// The reason as the restaurant should read it. A customer's own cancellation is stored in
// the customer's voice ("Cancelled by you …", which their app shows them), so on these
// screens it read as if the restaurant had cancelled. "Cancelled by the customer" is already
// the label above it; only what the reason adds is kept.
export function ownerCancellationReason(order) {
  const reason = order?.cancellationReason;
  if (!reason) return null;
  if (order.cancelledBy === "customer" && /^Cancelled by you\b/i.test(reason)) {
    const rest = reason.replace(/^Cancelled by you\s*/i, "").replace(/^[—–-]\s*/, "");
    if (!rest) return null;
    return rest.replace(/^after/i, "After").replace(/no refund$/i, "no refund to the customer");
  }
  return reason;
}

// ── The redesign's order-card vocabulary (design `.o-section`, `.ocard`) ──
// Shared by Manage Orders, Incoming Orders, Cancellations and Bills so the four read as one.
export const oc = {
  // `.ocard`: white, radius 20, elevation-1, p-24, gap-16.
  card: "flex min-w-0 flex-col gap-4 rounded-[20px] bg-ds-card p-6 shadow-e1",
  top: "flex items-start justify-between gap-3",
  who: "text-base font-medium leading-normal text-ds-text",
  sub: "text-sm leading-snug text-ds-text3",
  when: "mt-0.5 text-xs font-medium text-ds-text2",
  rt: "flex shrink-0 flex-col items-end gap-1.5",
  // `.mid`: top-bordered row, item count left, `.amt` right.
  mid: "flex items-center justify-between gap-3 border-t border-ds-n200 pt-4",
  icount: "text-base text-ds-text2",
  amt: "text-xl font-bold tabular-nums text-ds-text",
  acts: "flex flex-wrap items-center gap-3",
  // `.o-grid`: three across on a wide screen.
  grid: "grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3",
  // `.btn-text` (Reject): neutral text pill that turns red on hover.
  textBtn:
    "inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold text-ds-text2 transition-[background-color,color,transform] duration-150 hover:bg-ds-e100 hover:text-ds-e700 active:scale-[.98] disabled:pointer-events-none disabled:opacity-40",
  meta: "text-sm text-ds-text3",
  // Notices: soft status fills.
  okNote: "rounded-2xl bg-ds-s100 px-4 py-3 text-sm text-ds-s700",
  errNote: "rounded-2xl bg-ds-e100 px-4 py-3 text-sm text-ds-e700",
  warnNote: "rounded-2xl bg-ds-w100 px-4 py-3 text-sm text-ds-w700",
};

// `.ago`: 12 px with an orange dot (red and blinking once it is late).
export function OAgo({ late = false, className, children, ...rest }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-ds-text2",
        "before:h-1.5 before:w-1.5 before:shrink-0 before:rounded-full before:bg-ds-p500 before:content-['']",
        late && "font-semibold text-ds-e700 before:animate-pulse before:bg-ds-e500",
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

// `.o-head`: 20/600 title with a count pill. `tone="req"` paints the title primary-700.
export function OSectionHead({ title, count, icon: Icon, tone, children }) {
  const tinted = tone === "req" || tone === "new";
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {Icon ? <Icon className="h-5 w-5 text-ds-p700" /> : null}
      <h2 className={cn("text-xl font-semibold leading-[1.3]", tone === "req" ? "text-ds-p700" : "text-ds-text")}>
        {title}
      </h2>
      {count != null ? (
        <span
          className={cn(
            "grid h-6 min-w-6 place-items-center rounded-full px-2 text-xs font-semibold text-ds-text2",
            tinted ? "bg-ds-n0" : "bg-ds-n75",
          )}
        >
          {count}
        </span>
      ) : null}
      {children}
    </div>
  );
}

// `.o-section` (and `.tinted.req` / `.tinted.new`).
export function OSection({ tone, className, children, ...rest }) {
  return (
    <section
      className={cn(
        "flex flex-col gap-4",
        tone && "rounded-[20px] px-3 pb-5 pt-4",
        tone === "req" && "border border-[#FBEFC9] bg-ds-w100 owner-dark:border-ds-w100",
        tone === "new" && "border border-ds-p50 bg-ds-n50",
        className,
      )}
      {...rest}
    >
      {children}
    </section>
  );
}

// The design's `.search`: a 48 px pill, 20 px icon at the left, 16 px text, orange focus.
export function SearchField({ value, onChange, placeholder, label, className }) {
  return (
    <div className={cn("relative w-full sm:w-[420px]", className)}>
      <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ds-n500" />
      <input
        type="search"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        autoComplete="off"
        className="h-12 w-full rounded-full border border-ds-border bg-ds-n0 pl-[52px] pr-5 text-base text-ds-text outline-none transition-colors placeholder:text-ds-text3 hover:border-ds-p200 focus:border-2 focus:border-ds-p500 focus:pl-[51px] focus:pr-[19px]"
      />
    </div>
  );
}

// `.o-empty`: centred, a faded 96 px icon tile, then the message.
export function OEmpty({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      {Icon ? (
        <span className="mb-2 grid h-24 w-24 place-items-center rounded-[20px] bg-ds-p50 text-ds-p700 opacity-50">
          <Icon className="h-10 w-10" />
        </span>
      ) : null}
      {title ? <p className="text-base font-semibold text-ds-text">{title}</p> : null}
      {children ? <div className="max-w-sm text-sm text-ds-text3">{children}</div> : null}
    </div>
  );
}

export function orderCode(order) {
  return `#${String(order?._id ?? "").slice(-6).toUpperCase()}`;
}

function Field({ label, children }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground owner:text-xs owner:font-medium owner:normal-case owner:tracking-normal owner:text-ds-text3">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-[#24190f] owner:text-ds-text">{children ?? "—"}</p>
    </div>
  );
}

function Timeline({ history, currentStatus }) {
  // Nothing recorded (a pre-statusHistory order) — the current status is all there is.
  if (!history || history.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No transition history recorded for this order. Current status:{" "}
        <span className="font-medium text-[#24190f] owner:text-ds-text">{statusLabel(currentStatus)}</span>.
      </p>
    );
  }

  return (
    <ol className="space-y-0">
      {history.map((entry, i) => {
        const last = i === history.length - 1;
        const who = entry.staff?.name
          ? `${entry.staff.name}${entry.staff.role ? ` (${entry.staff.role})` : ""}`
          : entry.byRole && entry.byRole !== "system"
            ? entry.byRole
            : null;
        return (
          <li key={`${entry.status}-${entry.at ?? i}`} className="flex gap-3">
            {/* Rail: dot + connector, so each step reads as a step and not a table row. */}
            <div className="flex flex-col items-center">
              <span
                className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                  last ? "bg-brand-orange owner:bg-ds-p500" : "bg-brand-cream owner:bg-ds-n200"
                }`}
              />
              {!last ? <span className="w-px flex-1 bg-brand-cream owner:bg-ds-n200" /> : null}
            </div>
            <div className={last ? "pb-0" : "pb-4"}>
              <p className="text-sm font-semibold text-[#24190f] owner:text-ds-text">{statusLabel(entry.status)}</p>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(entry.at)}
                {who ? ` · by ${who}` : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// `footer` (optional): extra controls under the order, e.g. the owner's status buttons
// (components/OwnerOrderActions.jsx) on Manage Orders.
export default function OrderDetailsDialog({ order, onClose, action, footer }) {
  if (!order) return null;

  const items = order.items ?? [];
  const itemCount = items.reduce((n, i) => n + (i.quantity ?? 0), 0);
  const tableLabel = order.tableNumber ? `Table ${order.tableNumber}` : null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/60 p-3 sm:p-6 owner:bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label={`Order ${orderCode(order)}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mx-auto flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl owner:rounded-[20px] owner:bg-ds-card owner:shadow-e3">
        <div className="flex items-start justify-between gap-3 border-b border-brand-cream/60 px-5 py-4 owner:border-ds-border-card owner:px-6 owner:py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-bold owner:text-xl owner:leading-[1.3] owner:tracking-[-0.2px] owner:text-ds-text">{orderCode(order)}</p>
              <Badge variant={statusVariant(order.status)}>{statusLabel(order.status)}</Badge>
              {tableLabel ? (
                <span className="rounded-full bg-brand-cream/50 px-2.5 py-1 text-[11px] font-bold text-[#5a403e] owner:bg-ds-p50 owner:px-3 owner:text-[13px] owner:font-semibold owner:text-ds-p700">
                  {tableLabel}
                </span>
              ) : null}
              {order.round ?? order.batchNumber ? (
                <span className="rounded-full bg-[#F3F4F6] px-2.5 py-1 text-[11px] font-bold text-[#5F5F5F] owner:bg-ds-n75 owner:px-3 owner:text-[13px] owner:font-semibold owner:text-ds-n600">
                  Round {order.round ?? order.batchNumber}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {(order.type ?? "").replace("_", " ")} · placed {formatDateTime(order.createdAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-brand-cream/40 owner:h-10 owner:w-10 owner:rounded-full owner:text-ds-text2 owner:hover:bg-ds-n75 owner:hover:text-ds-text"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 owner:px-6 owner:py-5">
          <RiderPickupOtp order={order} className="mb-4" />
          {order.status === "placed" ? (
            <p className="mb-4 rounded-xl bg-[#FCE9E4] px-3.5 py-2.5 text-sm text-brand-maroon owner:rounded-2xl owner:bg-ds-p50 owner:px-4 owner:py-3 owner:text-ds-p700">
              Waiting for the restaurant to accept this order — accept or reject it from
              Incoming Orders. The kitchen and waiters can't see it until then.
            </p>
          ) : null}
          {order.status === "cancelled" ? (
            <div className="mb-4 rounded-xl bg-[#FCE9E4] px-3.5 py-2.5 text-sm text-brand-maroon owner:rounded-2xl owner:bg-ds-e100 owner:px-4 owner:py-3 owner:text-ds-e700">
              <p className="font-semibold">{cancelledByLabel(order)}</p>
              {ownerCancellationReason(order) ? <p>Reason: {ownerCancellationReason(order)}</p> : null}
              {order.refundStatus === "pending" ? (
                <p className="mt-1 font-semibold">Paid online — refund pending.</p>
              ) : null}
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Table">{order.tableNumber ? `Table ${order.tableNumber}` : "—"}</Field>
            <Field label="Customer">{customerLabel(order)}</Field>
            <Field label="Taken by">{placedByLabel(order)}</Field>
            <Field label="Table waiter">{order.waiter?.name ?? "Not assigned"}</Field>
            <Field label="Round">{order.round ?? order.batchNumber ?? "—"}</Field>
            <Field label="Placed at">{formatDateTime(order.createdAt)}</Field>
            {order.acceptedAt ? (
              <Field label="Accepted at">{formatDateTime(order.acceptedAt)}</Field>
            ) : null}
            <Field label="Served at">{order.servedAt ? formatDateTime(order.servedAt) : "—"}</Field>
            {order.session ? (
              <>
                <Field label="Sitting opened">{formatDateTime(order.session.openedAt)}</Field>
                <Field label="Guests">{order.session.guestCount ?? "—"}</Field>
                <Field label="Sitting status">
                  {(order.session.status ?? "").replace(/_/g, " ") || "—"}
                </Field>
              </>
            ) : null}
          </div>

          <div className="mt-5">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground owner:text-base owner:font-semibold owner:normal-case owner:tracking-normal owner:text-ds-text">
              Items ({itemCount})
            </p>
            <div className="rounded-xl border border-brand-cream/60 owner:rounded-2xl owner:border-ds-border-card">
              {items.map((item, i) => (
                <div
                  key={item.menuItemId ?? i}
                  className="flex items-start justify-between gap-3 border-b border-brand-cream/50 px-3.5 py-2.5 last:border-0 owner:border-ds-border-card owner:px-4 owner:py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      <span className="text-muted-foreground">{item.quantity} ×</span> {item.name}
                    </p>
                    {item.note ? (
                      <p className="text-xs text-muted-foreground">“{item.note}”</p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">{formatPrice(item.price)} each</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold">
                    {formatPrice((item.price ?? 0) * (item.quantity ?? 0))}
                  </span>
                </div>
              ))}
              {items.length === 0 ? (
                <p className="px-3.5 py-4 text-sm text-muted-foreground">No items on this order.</p>
              ) : null}
            </div>
            <div className="mt-2 flex justify-between px-1 text-sm font-bold owner:mt-3 owner:text-base owner:text-ds-text">
              <span>Subtotal</span>
              <span>{formatPrice(order.subtotal)}</span>
            </div>
          </div>

          {order.specialInstructions ? (
            <div className="mt-5">
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground owner:text-base owner:font-semibold owner:normal-case owner:tracking-normal owner:text-ds-text">
                Kitchen instructions
              </p>
              <p className="text-sm text-muted-foreground">“{order.specialInstructions}”</p>
            </div>
          ) : null}

          {order.cookingInstructions ? (
            <div className="mt-5">
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground owner:text-base owner:font-semibold owner:normal-case owner:tracking-normal owner:text-ds-text">
                Cooking request
              </p>
              <p className="text-sm text-muted-foreground">“{order.cookingInstructions}”</p>
            </div>
          ) : null}

          {order.deliveryAddress?.street ? (
            <div className="mt-5">
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground owner:text-base owner:font-semibold owner:normal-case owner:tracking-normal owner:text-ds-text">
                Delivery address
              </p>
              {/* The flat number on its own line, in bold. It is the one part of an address
                  that decides whether a delivery succeeds, and it used to be buried in the
                  middle of a comma-joined line because the app sent the whole address as one
                  string. Orders placed before the parts were stored separately have no
                  `houseNumber` — those fall back to the composed line below, which still
                  contains it. */}
              {order.deliveryAddress.houseNumber ? (
                <p className="text-sm font-semibold text-foreground">
                  {[order.deliveryAddress.houseNumber, order.deliveryAddress.building]
                    .filter(Boolean)
                    .join(", ")}
                  {order.deliveryAddress.floor ? ` · Floor ${order.deliveryAddress.floor}` : ""}
                </p>
              ) : null}
              <p className="text-sm text-muted-foreground">
                {/* The whole postal address, not just street and city — the PIN is what a
                    delivery partner navigates by, and the order now carries it. */}
                {[
                  order.deliveryAddress.street,
                  order.deliveryAddress.area,
                  order.deliveryAddress.city,
                  order.deliveryAddress.state,
                  order.deliveryAddress.pincode,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              {order.deliveryAddress.landmark ? (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Landmark: {order.deliveryAddress.landmark}
                </p>
              ) : null}
              {/* Who is at the door, when that isn't the account holder — an order sent to
                  a parent's house reaches a different person than the one who paid. */}
              {order.deliveryAddress.contactName || order.deliveryAddress.contactPhone ? (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Hand to{" "}
                  {[order.deliveryAddress.contactName, order.deliveryAddress.contactPhone]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-5">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground owner:text-base owner:font-semibold owner:normal-case owner:tracking-normal owner:text-ds-text">
              Status timeline
            </p>
            <Timeline history={order.statusHistory} currentStatus={order.status} />
          </div>
        </div>

        {footer ? <div className="border-t border-brand-cream/60 px-5 py-4 owner:border-ds-border-card owner:px-6">{footer}</div> : null}

        {/* Optional quick action (e.g. Kitchen Display's "Mark as Ready"). */}
        {action ? (
          <div className="border-t border-brand-cream/60 px-5 py-4 owner:border-ds-border-card owner:px-6">
            <button
              type="button"
              disabled={action.busy}
              onClick={action.onClick}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-gradient py-3 text-sm font-bold text-white transition hover:brightness-105 disabled:opacity-60 owner:h-12 owner:rounded-full owner:bg-ds-p500 owner:py-0 owner:font-semibold owner:shadow-e2-primary owner:hover:bg-ds-p700 owner:hover:brightness-100"
            >
              {action.busy ? "Updating…" : action.label}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
