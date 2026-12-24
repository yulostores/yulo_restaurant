// Cancellations (/cancellations) — GET /api/owner/:rId/orders?status=cancelled.
//
// Each order carries who ended it (`cancelledBy`: restaurant / customer / system — the
// approval timeout — / kitchen …), the reason the customer was shown, and
// `refundStatus: "pending"` when it had already been paid online. Orders cancelled before
// those fields existed show "Cancelled" with no reason.

import { useMemo, useState } from "react";
import { XCircle } from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { useOwnerOrdersPage } from "@/hooks/owner/useOrders";
import DashboardLayout from "@/components/DashboardLayout";
import {
  OEmpty, OSection, OSectionHead, SearchField, cancelledByLabel, oc, orderCode, ownerCancellationReason,
} from "@/components/OrderDetailsDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const TYPES = [
  { value: "",         label: "All types" },
  { value: "dine_in",  label: "Dine-in" },
  { value: "delivery", label: "Delivery" },
];

function formatPrice(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
}

// `.card.stat`: label, a 32 px figure.
function StatCard({ label, value }) {
  return (
    <Card className="flex flex-col gap-1 p-6">
      <span className="text-base leading-normal text-ds-text2">{label}</span>
      <strong className="whitespace-nowrap text-[32px] font-bold leading-[1.2] tracking-[-0.64px] tabular-nums text-ds-text">
        {value}
      </strong>
    </Card>
  );
}

function CancelledCard({ order: o }) {
  const count = (o.items ?? []).reduce((n, i) => n + (i.quantity ?? 0), 0);
  const items = (o.items ?? []).map((i) => `${i.quantity}× ${i.name}`).join(", ") || "—";
  const reason = ownerCancellationReason(o);
  return (
    <article className={oc.card}>
      <div className={oc.top}>
        <div className="min-w-0">
          <p className={cn(oc.who, "flex items-center gap-1.5")}>
            <XCircle className="h-4 w-4 shrink-0 text-ds-e500" />
            {orderCode(o)}
          </p>
          <p className={cn(oc.sub, "capitalize")}>{(o.type ?? "").replace("_", " ") || "—"}</p>
          <p className={oc.when}>Placed {formatDateTime(o.createdAt)}</p>
        </div>
        <div className={oc.rt}>
          <Badge variant="danger">Cancelled</Badge>
          {o.refundStatus === "pending" ? <Badge variant="warn">Refund pending</Badge> : null}
        </div>
      </div>

      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium text-ds-text">{cancelledByLabel(o)}</p>
        {reason ? (
          <p className="line-clamp-2 text-sm text-ds-text3" title={reason}>
            {reason}
          </p>
        ) : null}
        <p className="truncate text-xs text-ds-text3" title={items}>{items}</p>
      </div>

      <div className={cn(oc.mid, "mt-auto")}>
        <span className={oc.icount}>{count} {count === 1 ? "item" : "items"}</span>
        <span className={oc.amt}>{formatPrice(o.subtotal)}</span>
      </div>
    </article>
  );
}

export default function Cancellations() {
  const { restaurantId } = useOwnerAuth();

  const [type, setType]     = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage]     = useState(1);

  const params = {
    status: "cancelled",
    page,
    limit: 20,
    ...(type ? { type } : {}),
  };

  const { data, isLoading, isError, error } = useOwnerOrdersPage(restaurantId, params);
  const orders = data?.orders ?? [];

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return orders;
    return orders.filter((o) =>
      String(o._id).toLowerCase().includes(term) ||
      (o.items ?? []).some((i) => (i.name ?? "").toLowerCase().includes(term)) ||
      (ownerCancellationReason(o) ?? "").toLowerCase().includes(term),
    );
  }, [orders, search]);

  const lostValue = useMemo(
    () => orders.reduce((sum, o) => sum + (Number(o.subtotal) || 0), 0),
    [orders],
  );

  if (!restaurantId) {
    return (
      <DashboardLayout>
        <p className="text-ds-text3">No restaurant is linked to this account yet.</p>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout subtitle="Orders that were cancelled before they could be fulfilled.">
      {isError ? <p className={oc.errNote}>Failed to load: {error.message}</p> : null}

      <section className="grid grid-cols-2 gap-6 lg:grid-cols-3">
        <StatCard label="Cancelled orders" value={data?.total ?? "—"} />
        <StatCard label="Value on this page" value={formatPrice(lostValue)} />
        <StatCard label="On this page" value={orders.length} />
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter this page…"
          label="Filter cancelled orders"
        />
        <select
          value={type}
          aria-label="Order type"
          onChange={(e) => { setType(e.target.value); setPage(1); }}
          className="ml-auto h-11 rounded-full border border-ds-border bg-ds-n25 px-4 text-sm text-ds-text outline-none transition-colors hover:border-ds-n500 focus:border-ds-p500 focus:bg-ds-n0"
        >
          {TYPES.map((t) => (
            <option key={t.value || "all"} value={t.value}>{t.label}</option>
          ))}
        </select>
      </div>

      <OSection>
        <OSectionHead title="Cancelled orders" count={visible.length} />
        {visible.length === 0 ? (
          isLoading ? (
            <div className={oc.grid}>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[220px] animate-pulse rounded-[20px] bg-ds-n75" />
              ))}
            </div>
          ) : (
            <OEmpty icon={XCircle}>No cancelled orders. Nice.</OEmpty>
          )
        ) : (
          <div className={oc.grid}>
            {visible.map((o) => (
              <CancelledCard key={o._id} order={o} />
            ))}
          </div>
        )}
      </OSection>

      {data && data.pages > 1 ? (
        <div className="flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-sm text-ds-text3">Page {data.page} of {data.pages}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= data.pages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
