// One page for Live Monitor (/live-monitor) and Manager · Live Monitoring (/manager/live) —
// both run on the owner's login. The live customer dashboard, plus the restaurant figures the
// old page had that still carry data: open tables, pending orders, today's GMV, and repeat
// customers (first name and order count only — never email or phone).
// Styled to the owner redesign's Visitors Analysis screen; the top bar carries the page title.

import { useState } from "react";
import { Repeat } from "lucide-react";

import DashboardLayout from "@/components/DashboardLayout";
import LiveDashboard from "@/components/live/LiveDashboard";
import OffersTab from "@/components/live/OffersTab";
import { Card } from "@/components/ui/card";
import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { useLiveRepeat, useLiveStats } from "@/hooks/owner/useLiveMonitor";
import { formatMoney } from "@/lib/bill";
import { cn } from "@/lib/utils";

const SUBTITLE = "Customers browsing your menu right now — first names only.";

function StatCard({ title, value, caption }) {
  return (
    <Card className="flex flex-col gap-1 p-6">
      <p className="text-base leading-normal text-ds-text2">{title}</p>
      <p className="text-[32px] font-bold leading-[1.25] tracking-[-0.64px] text-ds-text tabular-nums">{value}</p>
      <p className="text-sm leading-snug text-ds-text3">{caption}</p>
    </Card>
  );
}

export default function LiveMonitorPage({ title }) {
  const { restaurantId } = useOwnerAuth();
  const { data: stats, isLoading: statsLoading } = useLiveStats(restaurantId);
  const { data: repeat = [], isLoading: repeatLoading } = useLiveRepeat(restaurantId);
  const [tab, setTab] = useState("customers");

  if (!restaurantId) {
    return (
      <DashboardLayout>
        <p className="text-sm text-ds-text3">No restaurant is linked to this account yet.</p>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout subtitle={SUBTITLE}>
      <div role="tablist" aria-label={title} className="inline-flex self-start rounded-full bg-ds-n75 p-1">
        {[
          ["customers", "Customers"],
          ["offers", "Offers"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "h-10 rounded-full px-5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ds-p500",
              tab === key ? "bg-ds-p500 text-white" : "text-ds-text2 hover:text-ds-text",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "customers" ? <LiveDashboard restaurantId={restaurantId} /> : <OffersTab restaurantId={restaurantId} />}

      <section className="grid grid-cols-1 gap-6 sm:grid-cols-3" aria-label="Restaurant today">
        <StatCard title="Open tables" value={statsLoading ? "…" : stats?.openSessions ?? 0} caption="Tables currently seated" />
        <StatCard title="Pending orders" value={statsLoading ? "…" : stats?.pendingOrders ?? 0} caption="Awaiting the kitchen" />
        <StatCard title="Today's GMV" value={statsLoading ? "…" : formatMoney(stats?.gmv)} caption="Gross merchandise value" />
      </section>

      <Card className="flex flex-col gap-4 p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-ds-p50 text-ds-p700">
            <Repeat className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">Repeat customers</h2>
            <p className="text-sm text-ds-text3">Customers who have ordered here more than once.</p>
          </div>
        </div>
        {repeatLoading ? (
          <p className="text-sm text-ds-text3">Loading…</p>
        ) : repeat.length === 0 ? (
          <p className="text-sm text-ds-text3">No repeat customers yet.</p>
        ) : (
          <ul className="divide-y divide-ds-border-card">
            {repeat.map((v) => (
              <li key={v._id} className="flex items-center justify-between gap-3 py-3">
                <span className="flex min-w-0 items-center gap-3">
                  <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ds-p700 text-sm font-semibold text-white">
                    {(v.name ?? "?").trim().charAt(0).toUpperCase() || "?"}
                  </span>
                  <span className="truncate text-base font-medium text-ds-text">{v.name}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-ds-p700 tabular-nums">{v.orderCount} orders</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </DashboardLayout>
  );
}
