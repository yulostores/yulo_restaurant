// Manage Orders (/orders).
//
// Two views over the same data, because the floor and the back office ask different
// questions of it:
//
//   By table  — GET /api/owner/:rId/orders/by-table. The table is the unit; under each
//               one sit that sitting's rounds in the order they were placed, each with
//               its time, quantity, the staff member who took it and its own status.
//               This is the view the floor actually works in, and the one that answers
//               "what is table 4 waiting on".
//   All orders — GET /api/owner/:rId/orders. The flat, paginated audit list, now carrying
//               the table and the staff member on every row.
//
// Accepting or rejecting a new customer order happens on Incoming Orders (/incoming-orders).
// After that the chef KDS and the waiter portal move orders on — and so can the owner, from
// here, when they are busy: each row carries its next step, and the order details add the
// rest plus Cancel (components/OwnerOrderActions.jsx). QR and customer-app orders alike.

import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Check, ChevronDown, ChevronUp, Filter, LayoutList, Receipt, Search, UtensilsCrossed, Users, Wallet,
} from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { useOrdersByTable, useOwnerOrdersPage } from "@/hooks/owner/useOrders";
import DashboardLayout from "@/components/DashboardLayout";
import OrderDetailsDialog, {
  OEmpty, OSection, OSectionHead, SearchField, customerLabel, formatDateTime, formatPrice,
  formatTime, oc, orderCode, placedByLabel, statusLabel, statusVariant,
} from "@/components/OrderDetailsDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import RiderPickupOtp from "@/components/RiderPickupOtp";
import OwnerOrderActions, { ownerCanCancel, ownerSteps, riderHasIt } from "@/components/OwnerOrderActions";
import { cn } from "@/lib/utils";

// The order lifecycle exactly as the API documents it, plus the waiter-owned 'served'.
const FILTERS = [
  { value: "",                 label: "All Orders" },
  { value: "placed",           label: "Awaiting acceptance" },
  { value: "confirmed",        label: "Accepted" },
  { value: "preparing",        label: "Preparing" },
  { value: "ready",            label: "Ready" },
  { value: "served",           label: "Served" },
  { value: "out_for_delivery", label: "Out for delivery" },
  { value: "delivered",        label: "Delivered" },
  { value: "cancelled",        label: "Cancelled" },
];

const TYPES = [
  { value: "",         label: "All types" },
  { value: "dine_in",  label: "Dine-in" },
  { value: "delivery", label: "Delivery" },
];

const SCOPES = [
  { value: "active", label: "Active tables", hint: "Anything still being cooked, served or billed" },
  { value: "today",  label: "Today",         hint: "Every table that ordered since midnight" },
  { value: "all",    label: "All time",      hint: "The full dine-in history" },
];

function itemSummary(items = [], max = 3) {
  const shown = items.slice(0, max).map((i) => `${i.quantity}× ${i.name}`).join(", ");
  const extra = items.length - max;
  return extra > 0 ? `${shown} +${extra} more` : shown || "No items";
}

function itemCount(items = []) {
  return items.reduce((n, i) => n + (i.quantity ?? 0), 0);
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Where an order sits on the design's Orders board: waiting, in progress, done or cancelled.
// `served` is the end of a dine-in round (the waiter app treats it as terminal), just as
// `delivered` is for delivery.
function bucketOf(status) {
  if (status === "placed") return "new";
  if (status === "served" || status === "delivered" || status === "completed") return "completed";
  if (status === "cancelled") return "cancelled";
  return "active";
}

const BUCKETS = [
  { key: "new",       title: "Awaiting acceptance", tone: "new" },
  { key: "active",    title: "Active Orders" },
  { key: "completed", title: "Completed Orders" },
  { key: "cancelled", title: "Cancelled" },
];

// The design's `.tabs`: a pill segmented control on the soft grey fill.
function PillTabs({ options, value, onChange, label }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-full bg-ds-n75 p-1">
      {options.map((o) => {
        const Icon = o.icon;
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors",
              on ? "bg-ds-p500 text-white" : "text-ds-text2 hover:text-ds-text",
            )}
          >
            {Icon ? <Icon className="h-4 w-4" /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// "Status: All" — the design's orange outline filter button with a menu of statuses.
function StatusFilter({ value, onChange }) {
  const active = FILTERS.find((f) => f.value === value) ?? FILTERS[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="group">
          <Filter />
          Status: {active.value ? active.label : "All"}
          <ChevronDown className="text-ds-text2 transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[230px]">
        {FILTERS.map((f) => (
          <DropdownMenuItem key={f.value || "all"} onClick={() => onChange(f.value)}>
            {f.label}
            {f.value === value ? <Check className="ml-auto h-4 w-4 text-ds-p700" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const selectClass =
  "h-11 rounded-full border border-ds-border bg-ds-n25 px-4 text-sm text-ds-text outline-none transition-colors hover:border-ds-n500 focus:border-ds-p500 focus:bg-ds-n0";

// ── By-table view ────────────────────────────────────────────────────

function RoundRow({ order, onView }) {
  const { restaurantId } = useOwnerAuth();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ds-border-card px-4 py-3 last:border-0 sm:flex-nowrap">
      <div className="flex w-[92px] shrink-0 flex-col">
        <span className="text-sm font-semibold text-ds-text">Round {order.round ?? order.batchNumber ?? "—"}</span>
        <span className="text-xs text-ds-text3">{formatTime(order.createdAt)}</span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-ds-text">{itemSummary(order.items)}</p>
        <p className="text-xs text-ds-text3">
          {[
            plural(itemCount(order.items), "item", "items"),
            orderCode(order),
            placedByLabel(order),
            customerLabel(order),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      <Badge variant={statusVariant(order.status)} className="shrink-0">
        {statusLabel(order.status)}
      </Badge>

      <span className="w-[76px] shrink-0 text-right text-sm font-bold tabular-nums text-ds-text">
        {formatPrice(order.subtotal)}
      </span>

      <OwnerOrderActions order={order} restaurantId={restaurantId} code={orderCode(order)} compact className="shrink-0" />

      <Button variant="outline" size="sm" className="shrink-0" onClick={() => onView(order)}>
        View details
      </Button>
    </div>
  );
}

// One table as an order card; opening it spans the whole row so its rounds have room.
function TableGroup({ group, expanded, onToggle, onView, onViewBill }) {
  const { summary, session } = group;
  const sittings = group.sittings ?? [];
  const staffNames = summary.staff.map((s) => s.name).filter(Boolean);

  return (
    <article className={cn(oc.card, expanded && "md:col-span-2 xl:col-span-3")}>
      <div className={oc.top}>
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-11 min-w-[2.75rem] shrink-0 place-items-center rounded-xl bg-ds-w100 px-2 text-base font-semibold text-ds-p700">
            {group.tableNumber}
          </span>
          <div className="min-w-0">
            <p className={oc.who}>Table {group.tableNumber}</p>
            <p className={cn(oc.sub, "capitalize")}>
              {session ? (session.status ?? "").replace(/_/g, " ") : "no open sitting"}
            </p>
            {summary.lastOrderAt ? (
              <p className={oc.when}>Last order {formatTime(summary.lastOrderAt)}</p>
            ) : null}
          </div>
        </div>
        <div className={oc.rt}>
          <Badge variant={statusVariant(summary.status)}>{statusLabel(summary.status)}</Badge>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-ds-text2">
        {session?.guestCount ? (
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            {plural(session.guestCount, "guest", "guests")}
          </span>
        ) : null}
        {/* Whose table this is. A sitting is one party, so the name belongs on the table
            card itself rather than being repeated on every round underneath it. */}
        {session?.customer?.name || session?.customer?.phone ? (
          <span className="truncate">
            {[session.customer.name, session.customer.phone].filter(Boolean).join(" · ")}
          </span>
        ) : null}
        {staffNames.length > 0 ? (
          <span className="truncate">Served by {staffNames.join(", ")}</span>
        ) : (
          <span>No staff attributed</span>
        )}
      </div>

      <div className={oc.mid}>
        <span className={cn(oc.icount, "inline-flex items-center gap-1.5")}>
          <UtensilsCrossed className="h-4 w-4" />
          {plural(summary.orderCount, "round", "rounds")} · {summary.itemCount} items
          {sittings.length > 1 ? ` · ${sittings.length} sittings` : ""}
        </span>
        <span className={oc.amt}>{formatPrice(summary.subtotal)}</span>
      </div>

      <div className={oc.acts}>
        <Button variant="outline" className="flex-1" onClick={onToggle} aria-expanded={expanded}>
          {expanded ? <ChevronUp /> : <ChevronDown />}
          {expanded ? "Hide rounds" : "View rounds"}
        </Button>
      </div>

      {expanded ? (
        <div className="overflow-hidden rounded-2xl border border-ds-border-card bg-ds-n25">
          {sittings.length === 0 ? (
            <p className="px-4 py-5 text-sm text-ds-text3">
              No orders on this table in this period.
            </p>
          ) : (
            sittings.map((sitting, i) => (
              <div key={String(sitting.sessionId ?? i)}>
                {/* A table is reused all evening and each party's rounds restart at 1, so
                    the sitting has to be named — otherwise "Round 1" appears twice under
                    one table and means two different things. */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-ds-border-card bg-ds-n75 px-4 py-2.5">
                  <span className="text-xs font-semibold text-ds-p700">
                    {sitting.isOpen ? "Current sitting" : "Earlier sitting"}
                  </span>
                  <span className="text-xs text-ds-text3">
                    opened {formatDateTime(sitting.openedAt)}
                  </span>
                  {sitting.guestCount ? (
                    <span className="text-xs text-ds-text3">
                      · {plural(sitting.guestCount, "guest", "guests")}
                    </span>
                  ) : null}
                  {sitting.waiter?.name ? (
                    <span className="text-xs text-ds-text3">
                      · waiter {sitting.waiter.name}
                    </span>
                  ) : null}
                  {/* Each sitting is a different party, so an earlier one on the same
                      table is a different customer — named per sitting, not per table. */}
                  {sitting.customer?.name || sitting.customer?.phone ? (
                    <span className="truncate text-xs text-ds-text3">
                      · {[sitting.customer.name, sitting.customer.phone].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                  <span className="ml-auto text-xs font-semibold text-ds-text">
                    {plural(sitting.orders.length, "round", "rounds")} ·{" "}
                    {formatPrice(sitting.subtotal)}
                  </span>
                  {/* A sitting IS the unit a bill is raised for, so any of its orders
                      resolves to the same receipt — see GET .../orders/:orderId/bill. */}
                  {sitting.orders.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => onViewBill(sitting.orders[0]._id)}
                      className="flex items-center gap-1 text-xs font-semibold text-ds-p700 hover:underline"
                    >
                      <Receipt className="h-3.5 w-3.5" /> View bill
                    </button>
                  ) : null}
                </div>
                {sitting.orders.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-ds-text3">
                    This table is occupied but hasn’t ordered yet.
                  </p>
                ) : (
                  <div className="bg-ds-card">
                    {sitting.orders.map((order) => (
                      <RoundRow key={order._id} order={order} onView={onView} />
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : null}
    </article>
  );
}

// ── All-orders view: one `.ocard` per order ──────────────────────────

function OrderCard({ order, onView, onViewBill }) {
  const { restaurantId } = useOwnerAuth();
  const round = order.round ?? order.batchNumber;
  const who = order.tableNumber
    ? `Table ${order.tableNumber}${round ? ` · Round ${round}` : ""}`
    : customerLabel(order) ?? "Customer";
  const type = (order.type ?? "").replace("_", " ") || "—";
  const count = itemCount(order.items);

  return (
    <article className={oc.card}>
      <div className={oc.top}>
        <div className="min-w-0">
          <p className={oc.who}>{who}</p>
          <p className={cn(oc.sub, "[&>span]:capitalize")}>
            Order {orderCode(order)} / <span>{type}</span>
          </p>
          <p className={oc.when}>{formatDateTime(order.createdAt)}</p>
        </div>
        <div className={oc.rt}>
          <Badge variant={statusVariant(order.status)}>{statusLabel(order.status)}</Badge>
          <RiderPickupOtp order={order} compact />
        </div>
      </div>

      <div className="flex flex-col gap-0.5 text-xs text-ds-text3">
        <p className="truncate text-sm text-ds-text2" title={itemSummary(order.items, 99)}>
          {itemSummary(order.items)}
        </p>
        {/* Who the order is for, beside who rang it in — the two questions the old table
            answered in their own columns. */}
        {order.tableNumber ? <p className="truncate">Customer: {customerLabel(order) ?? "—"}</p> : null}
        <p className="truncate">Taken by {placedByLabel(order)}</p>
      </div>

      <div className={oc.mid}>
        <span className={oc.icount}>{plural(count, "item", "items")}</span>
        <span className={oc.amt}>{formatPrice(order.subtotal)}</span>
      </div>

      <OwnerOrderActions order={order} restaurantId={restaurantId} code={orderCode(order)} compact className="[&>button]:flex-1" />

      <div className={cn(oc.acts, "flex-nowrap")}>
        <Button variant="outline" className="min-w-0 flex-1" onClick={() => onView(order)}>
          View Order Details
        </Button>
        <Button variant="outline" size="icon" onClick={onViewBill} aria-label="View bill" title="View bill">
          <Receipt />
        </Button>
        {/* A dine-in round's money is on its table's bill (Bills → Payment details). */}
        {order.type !== "dine_in" ? (
          <Button asChild variant="outline" size="icon">
            <Link to={`/payments/orders/${order._id}`} aria-label="Payment details" title="Payment details">
              <Wallet />
            </Link>
          </Button>
        ) : null}
      </div>
    </article>
  );
}

// ── Screen ───────────────────────────────────────────────────────────

export default function ManageOrders() {
  const navigate = useNavigate();
  const { restaurantId } = useOwnerAuth();

  const [view, setView]     = useState("tables"); // "tables" | "list"
  const [scope, setScope]   = useState("active");
  const [status, setStatus] = useState("");
  const [type, setType]     = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage]     = useState(1);
  const [expanded, setExpanded]   = useState({});
  const [detailOrder, setDetail]  = useState(null);

  // The by-table view searches server-side, so the raw box can't drive the query key —
  // every keystroke would be its own request. The flat view filters locally and is
  // unaffected, hence one debounced value alongside the live one.
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const listParams = {
    page,
    limit: 20,
    ...(status ? { status } : {}),
    ...(type ? { type } : {}),
  };

  const byTable = useOrdersByTable(restaurantId, {
    scope,
    ...(debouncedSearch.trim() ? { search: debouncedSearch } : {}),
  });
  const flat = useOwnerOrdersPage(restaurantId, listParams);

  const groups = byTable.data ?? [];
  const orders = flat.data?.orders ?? [];

  // The flat endpoint has no search param — filter the loaded page locally, now including
  // the table number and the staff member so the search box means the same thing in both
  // views.
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return orders;
    return orders.filter(
      (o) =>
        String(o._id).toLowerCase().includes(term) ||
        String(o.tableNumber ?? "").toLowerCase().includes(term) ||
        (o.staff?.name ?? "").toLowerCase().includes(term) ||
        (o.items ?? []).some((i) => (i.name ?? "").toLowerCase().includes(term)),
    );
  }, [orders, search]);

  // The loaded page, split the way the design's board is: waiting, active, completed, cancelled.
  const sections = useMemo(
    () =>
      BUCKETS.map((b) => ({ ...b, orders: visible.filter((o) => bucketOf(o.status) === b.key) })).filter(
        (b) => b.orders.length > 0,
      ),
    [visible],
  );

  const activeScope = SCOPES.find((s) => s.value === scope);

  if (!restaurantId) {
    return (
      <DashboardLayout>
        <p className="text-ds-text3">No restaurant is linked to this account yet.</p>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      subtitle={
        view === "tables"
          ? "Each table with its rounds — who took them, when, and where they are now."
          : "Every order across dine-in and delivery."
      }
    >
      {/* `.o-toolbar`: search pill, then the filters and the primary action at the right. */}
      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={view === "tables" ? "Table, customer, item, staff or order id…" : "Filter this page…"}
          label="Search orders"
        />
        <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
          <PillTabs
            label="View"
            value={view}
            onChange={setView}
            options={[
              { value: "tables", label: "By table", icon: UtensilsCrossed },
              { value: "list",   label: "All orders", icon: LayoutList },
            ]}
          />
          {view === "list" ? (
            <>
              <select
                value={type}
                aria-label="Order type"
                onChange={(e) => { setType(e.target.value); setPage(1); }}
                className={selectClass}
              >
                {TYPES.map((t) => (
                  <option key={t.value || "all"} value={t.value}>{t.label}</option>
                ))}
              </select>
              <StatusFilter value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
            </>
          ) : null}
          <Button size="lg" onClick={() => navigate("/bill")}>
            <Receipt /> View bills
          </Button>
        </div>
      </div>

      {view === "tables" ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <PillTabs label="Period" value={scope} onChange={setScope} options={SCOPES} />
            <p className="text-sm text-ds-text3">{activeScope?.hint}</p>
          </div>

          {byTable.isError ? (
            <p className={oc.errNote}>
              Failed to load tables: {byTable.error.message}
            </p>
          ) : null}

          {byTable.isLoading ? (
            <div className={oc.grid}>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[220px] animate-pulse rounded-[20px] bg-ds-n75" />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <OEmpty icon={UtensilsCrossed}>
              {scope === "active"
                ? "No tables are active right now."
                : "No dine-in orders match this filter."}
            </OEmpty>
          ) : (
            <OSection>
              <OSectionHead title={activeScope?.label ?? "Tables"} count={groups.length} />
              <div className={oc.grid}>
                {groups.map((group) => {
                  const key = String(group.tableId ?? group.tableNumber);
                  return (
                    <TableGroup
                      key={key}
                      group={group}
                      expanded={Boolean(expanded[key])}
                      onToggle={() => setExpanded((e) => ({ ...e, [key]: !e[key] }))}
                      onView={setDetail}
                      onViewBill={(orderId) => navigate(`/bill?orderId=${orderId}`)}
                    />
                  );
                })}
              </div>
            </OSection>
          )}
        </>
      ) : (
        <>
          {flat.isError ? (
            <p className={oc.errNote}>Failed to load: {flat.error.message}</p>
          ) : null}

          <p className="text-sm text-ds-text3">
            {flat.data ? plural(flat.data.total, "order", "orders") : "Orders"}
          </p>

          {visible.length === 0 ? (
            flat.isLoading ? (
              <div className={oc.grid}>
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-[260px] animate-pulse rounded-[20px] bg-ds-n75" />
                ))}
              </div>
            ) : (
              <OEmpty icon={Search}>No orders match these filters.</OEmpty>
            )
          ) : (
            sections.map((sec) => (
              <OSection key={sec.key} tone={sec.tone}>
                <OSectionHead title={sec.title} count={sec.orders.length} tone={sec.tone} />
                <div className={oc.grid}>
                  {sec.orders.map((order) => (
                    <OrderCard
                      key={order._id}
                      order={order}
                      onView={setDetail}
                      onViewBill={() => navigate(`/bill?orderId=${order._id}`)}
                    />
                  ))}
                </div>
              </OSection>
            ))
          )}

          {flat.data && flat.data.pages > 1 ? (
            <div className="flex items-center justify-center gap-3">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="text-sm text-ds-text3">
                Page {flat.data.page} of {flat.data.pages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= flat.data.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </>
      )}

      <OrderDetailsDialog
        order={detailOrder}
        onClose={() => setDetail(null)}
        footer={
          detailOrder && (ownerSteps(detailOrder).length || ownerCanCancel(detailOrder) || riderHasIt(detailOrder)) ? (
            <OwnerOrderActions
              order={detailOrder}
              restaurantId={restaurantId}
              code={orderCode(detailOrder)}
              onUpdated={(updated) => setDetail((current) => (current ? { ...current, ...updated } : current))}
            />
          ) : null
        }
      />
    </DashboardLayout>
  );
}
