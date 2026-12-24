// Owner dashboard — GET /api/owner/:rId/dashboard (+ /sales, /top-items,
// /recent-orders) and the live-monitor + restaurant records for the two stats
// the KPI endpoint doesn't carry.

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { ArrowRight, CalendarDays, Check, ChevronDown, Flame, Star, UtensilsCrossed } from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import {
  useDashboardKPIs,
  useSalesChart,
  useTopItems,
  useRecentOrders,
} from "@/hooks/owner/useDashboard";
import { useLiveStats } from "@/hooks/owner/useLiveMonitor";
import { useSettings } from "@/hooks/owner/useSettings";
import { useMenuItems } from "@/hooks/owner/useMenuItems";
import { useDiscounts } from "@/hooks/owner/useDiscounts";
import { offerStatus } from "@/lib/offerStatus";
import offerIllustration from "@/assets/offer-illustration.svg";
import { cn } from "@/lib/utils";
import DashboardLayout from "@/components/DashboardLayout";
import OrderDetailsDialog, {
  customerLabel, formatPrice, orderCode, placedByLabel, statusLabel, statusVariant,
} from "@/components/OrderDetailsDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table, TableBody, TableCell,
  TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

// The API's period vocabulary, with the labels shown in the dropdown.
const PERIODS = [
  { label: "Today",      value: "today",  sub: "Today so far" },
  { label: "This week",  value: "week",   sub: "Last 7 days" },
  { label: "This month", value: "month",  sub: "This month" },
  { label: "This year",  value: "year",   sub: "This year" },
];

// The order mix — the redesign's palette (orange, its light tint, success, error).
const BREAKDOWN_COLORS = {
  "Dine-in":   "var(--primary-500)",
  Delivery:    "var(--primary-300)",
  Takeaway:    "var(--info-500)",
  Cancelled:   "var(--error-500)",
};

// The redesign's period button: an orange outline pill with a calendar and a chevron.
function PeriodDropdown({ value, onChange }) {
  const active = PERIODS.find((p) => p.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="group">
          <CalendarDays />
          {active?.label ?? "Period"}
          <ChevronDown className="text-ds-text2 transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[160px]">
        {PERIODS.map((p) => (
          <DropdownMenuItem key={p.value} onClick={() => onChange(p.value)}>
            {p.label}
            {p.value === value ? <Check className="ml-auto h-4 w-4 text-ds-p700" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// `.card.stat`: label, a 36 px figure, then a tertiary caption.
function StatCard({ title, value, caption, rating }) {
  return (
    <Card className="flex flex-col gap-1 p-6">
      <span className="text-base leading-normal text-ds-text2">{title}</span>
      <strong className="whitespace-nowrap text-[36px] font-bold leading-[1.2] tracking-[-0.36px] tabular-nums">
        {value ?? "—"}
      </strong>
      {rating != null ? (
        <div className="flex gap-0.5 text-ds-p300">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className={cn("h-4 w-4", i < Math.round(rating) ? "fill-current" : "opacity-30")} />
          ))}
        </div>
      ) : null}
      <div className="text-sm leading-snug text-ds-text3">{caption}</div>
    </Card>
  );
}

function SkeletonCard() {
  return <div className="h-[132px] animate-pulse rounded-[20px] bg-ds-n75" />;
}

// The sales chart as the redesign draws it: slim rounded bars, the latest one solid orange,
// the value in a tooltip on hover.
function SalesBars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.revenue));
  const lastIndex = rows.length - 1;
  // A month is ~30 bars: they share the card's width and only every few days is labelled,
  // instead of overflowing it. A week or a year keeps the design's fixed 20 px bars.
  const dense = rows.length > 12;
  const labelEvery = dense ? Math.ceil(rows.length / 8) : 1;
  return (
    <div
      className={cn("flex items-end", dense ? "w-full justify-between gap-1" : "gap-3")}
      role="img"
      aria-label="Sales by day"
    >
      {rows.map((r, i) => {
        const current = i === lastIndex;
        // Skip a regular label that would sit right against the always-shown latest one.
        const showLabel = !dense || current || (i % labelEvery === 0 && lastIndex - i >= labelEvery / 2);
        // Tooltips near either edge open inward so they stay inside the card.
        const tipEdge = i < 2 ? "left-0" : i > lastIndex - 2 ? "right-0" : "left-1/2 -translate-x-1/2";
        return (
          <div
            key={`${r.label}-${i}`}
            className={cn("group relative flex flex-col items-center gap-1.5", dense && "min-w-0 flex-1")}
          >
            <span className={cn("pointer-events-none absolute bottom-[calc(100%+8px)] z-10 translate-y-1 whitespace-nowrap rounded-lg bg-ds-n900 px-3 py-2 text-xs font-semibold text-ds-n0 opacity-0 transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100", tipEdge)}>
              {r.label} · {formatPrice(r.revenue)}
              <span className="block text-[11px] font-medium opacity-80">
                {r.orders} order{r.orders === 1 ? "" : "s"}
              </span>
            </span>
            <div className={cn("flex h-24 items-end", dense ? "w-full max-w-5 justify-center" : "w-5")}>
              <div
                className={cn(
                  "w-full rounded-md transition-[height,background-color] duration-500",
                  dense && "rounded",
                  current ? "bg-ds-p700 owner-dark:bg-ds-p500" : "bg-ds-p50 group-hover:bg-ds-p200",
                )}
                style={{ height: `${Math.max(r.revenue ? 8 : 4, (r.revenue / max) * 96)}px` }}
              />
            </div>
            {dense ? (
              // Zero-width slot so a label never widens its column; the text overhangs it.
              <span className="relative h-[17px] w-full" aria-hidden={!showLabel}>
                {showLabel ? (
                  <span
                    className={cn(
                      "absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap text-xs font-medium leading-snug",
                      current ? "text-ds-text" : "text-ds-text3",
                    )}
                  >
                    {String(r.label).split(" ")[0]}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className={cn("whitespace-nowrap text-xs font-medium leading-snug", current ? "text-ds-text" : "text-ds-text3")}>
                {r.label}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

const h2 = "text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text";
const meta = "text-sm leading-snug text-ds-text3";

export default function OwnerDashboard() {
  const navigate = useNavigate();
  const { restaurantId, approvalStatus } = useOwnerAuth();

  const [detailOrder, setDetail]      = useState(null);
  const [kpiPeriod, setKpiPeriod]     = useState("today");
  const [salesPeriod, setSalesPeriod] = useState("week");
  const [hovered, setHovered]         = useState(null);

  const { data: kpis,         isLoading: kpisLoading }   = useDashboardKPIs(restaurantId, kpiPeriod);
  const { data: salesChart,   isLoading: salesLoading }  = useSalesChart(restaurantId, salesPeriod);
  const { data: topItems = [], isLoading: topLoading }   = useTopItems(restaurantId, "month");
  const { data: recentOrders = [], isLoading: ordersLoading } = useRecentOrders(restaurantId);
  // The KPI payload carries no live-table count or rating — those come from the
  // live-monitor and restaurant records.
  const { data: liveStats }  = useLiveStats(restaurantId);
  const { data: restaurant } = useSettings(restaurantId);
  const { user } = useOwnerAuth();
  // Photos for the top-selling tiles (the sales aggregate carries names only).
  const { data: menuItems = [] } = useMenuItems(restaurantId);
  const { data: offers = [] } = useDiscounts(restaurantId);
  const liveOffers = useMemo(() => offers.filter((o) => offerStatus(o).key === "active"), [offers]);
  const imageById = useMemo(
    () => Object.fromEntries(menuItems.map((m) => [String(m._id), m.image])),
    [menuItems],
  );

  // The sales endpoint returns parallel arrays; recharts wants row objects.
  const salesRows = useMemo(() => {
    if (!salesChart?.labels) return [];
    return salesChart.labels.map((label, i) => ({
      label,
      revenue: salesChart.revenue?.[i] ?? 0,
      orders: salesChart.orders?.[i] ?? 0,
    }));
  }, [salesChart]);
  const salesTotal = salesRows.reduce((sum, r) => sum + r.revenue, 0);
  const salesOrders = salesRows.reduce((sum, r) => sum + r.orders, 0);

  const breakdown = useMemo(() => {
    if (!kpis) return [];
    const raw = [
      { label: "Dine-in",   value: Number(kpis.dineIn) || 0 },
      { label: "Delivery",  value: Number(kpis.delivery) || 0 },
      // Takeaway was left out, so the donut's total disagreed with the Total Orders card.
      { label: "Takeaway",  value: Number(kpis.takeaway) || 0 },
      { label: "Cancelled", value: Number(kpis.cancelledOrders) || 0 },
    ].filter((s) => s.value > 0);
    const total = raw.reduce((sum, s) => sum + s.value, 0);
    return raw.map((s) => ({
      ...s,
      color: BREAKDOWN_COLORS[s.label],
      percent: total ? Math.round((s.value / total) * 100) : 0,
    }));
  }, [kpis]);

  // ── No restaurant yet ─────────────────────────────────────────────
  if (!restaurantId && !kpisLoading) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <p className="mb-2 text-xl font-bold text-ds-text">No restaurant yet</p>
          <p className="mb-6 max-w-sm text-sm text-ds-text3">
            Submit your restaurant for review to unlock the menu, staff and
            ordering tools.
          </p>
          <Button size="lg" onClick={() => navigate("/store-settings")}>
            Add your restaurant
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  const firstName = (user?.name ?? "").trim().split(/\s+/)[0];
  const salesSub = PERIODS.find((p) => p.value === salesPeriod)?.sub;
  const headline = liveOffers[0];

  return (
    <DashboardLayout>
      {/* Approval banner — menu/staff routes stay locked until an admin approves. */}
      {approvalStatus && approvalStatus !== "active" ? (
        <div className="rounded-2xl border border-ds-w100 bg-ds-w100 px-4 py-3 text-sm text-ds-w700">
          <strong className="capitalize">{approvalStatus}</strong> — menu, category and
          staff management unlock once a platform admin approves this restaurant.
        </div>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {firstName ? (
            <p className="text-base font-medium leading-normal text-ds-p700">Welcome back, {firstName}</p>
          ) : null}
          <h2 className="text-[32px] font-bold leading-tight tracking-[-0.64px] text-ds-text">Overview</h2>
        </div>
      </div>

      <section className="grid grid-cols-1 items-stretch gap-6 xl:grid-cols-2">
        {/* ── Left column ── */}
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="flex flex-col gap-4 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[180px] flex-1">
                <h3 className={h2}>Sales overview</h3>
                <p className={meta}>{salesSub}</p>
              </div>
              <PeriodDropdown value={salesPeriod} onChange={setSalesPeriod} />
            </div>
            {salesLoading ? (
              <div className="h-[140px] animate-pulse rounded-2xl bg-ds-n75" />
            ) : (
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-2">
                  <strong className="whitespace-nowrap text-[36px] font-bold leading-[1.2] tracking-[-0.36px] tabular-nums">
                    {formatPrice(salesTotal)}
                  </strong>
                  <span className="text-sm leading-snug text-ds-text2">
                    {salesOrders} order{salesOrders === 1 ? "" : "s"}
                    {salesOrders ? ` · Avg order ${formatPrice(salesTotal / salesOrders)}` : ""}
                  </span>
                </div>
                {salesRows.every((r) => !r.revenue) ? (
                  <p className={cn(meta, "pb-2")}>No sales in this period.</p>
                ) : (
                  <div className={cn("max-w-full pt-14", salesRows.length > 12 ? "w-full" : "overflow-x-auto")}>
                    <SalesBars rows={salesRows} />
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Recent orders */}
          <Card className="flex flex-1 flex-col gap-4 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-ds-p50 text-ds-p700">
                <Flame className="h-5 w-5" />
              </span>
              <div className="min-w-[180px] flex-1">
                <h3 className={h2}>Live Kitchen Activity</h3>
                <p className={meta}>Latest 10 orders — click one for details</p>
              </div>
              <Button variant="ghost" className="px-3" onClick={() => navigate("/orders")}>
                <ArrowRight /> View all orders
              </Button>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Table</TableHead>
                    <TableHead>Type</TableHead>
                    {/* Two-column layout: the design's five columns (no items, staff or status); the row opens the order with all of them. */}
                    <TableHead className="xl:hidden">Items</TableHead>
                    <TableHead className="xl:hidden">Taken by</TableHead>
                    <TableHead className="xl:hidden">Status</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead className="text-right">Subtotal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ordersLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="animate-pulse py-8 text-center text-sm text-ds-text3">
                        Loading orders…
                      </TableCell>
                    </TableRow>
                  ) : recentOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-8 text-center text-sm text-ds-text3">
                        No recent orders.
                      </TableCell>
                    </TableRow>
                  ) : (
                    recentOrders.map((o) => (
                      <TableRow key={o._id} onClick={() => setDetail(o)} className="group cursor-pointer text-ds-text2">
                        <TableCell className="whitespace-nowrap text-base font-semibold text-ds-text group-hover:text-ds-p700">
                          {orderCode(o)}
                          {o.batchNumber > 1 ? (
                            <span className="block text-xs font-normal text-ds-text3">Round {o.batchNumber}</span>
                          ) : null}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {o.tableNumber ? `Table ${o.tableNumber}` : <span className="text-ds-text3">—</span>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap capitalize">
                          {(o.type ?? "").replace("_", " ") || "—"}
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate xl:hidden">
                          {(o.items ?? []).map((i) => `${i.quantity}× ${i.name}`).join(", ") || "—"}
                        </TableCell>
                        {/* Both halves of "who": which door the order came through, and the
                            customer it's for — stacked so the items summary keeps its width. */}
                        <TableCell className="max-w-[150px] xl:hidden">
                          <span className="block truncate">{placedByLabel(o)}</span>
                          {customerLabel(o) ? (
                            <span className="block truncate text-xs text-ds-text3">{customerLabel(o)}</span>
                          ) : null}
                        </TableCell>
                        <TableCell className="xl:hidden">
                          <Badge variant={statusVariant(o.status)}>{statusLabel(o.status)}</Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {o.createdAt
                            ? new Date(o.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right text-base font-semibold text-ds-text">
                          {formatPrice(o.subtotal)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </div>

        {/* ── Right column ── */}
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="flex flex-col gap-4 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[180px] flex-1">
                <h3 className={h2}>Top selling items</h3>
                <p className={meta}>This month</p>
              </div>
              <Button variant="ghost" className="px-3" onClick={() => navigate("/menu-items")}>
                View all
              </Button>
            </div>
            {topLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-[126px] animate-pulse rounded-[14px] bg-ds-n75" />
                ))}
              </div>
            ) : topItems.length === 0 ? (
              <p className={cn(meta, "py-6 text-center")}>No sales data yet.</p>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-3">
                {topItems.map((item) => {
                  const img = imageById[String(item.menuItemId)];
                  return (
                    <div
                      key={item.menuItemId}
                      className="group flex min-w-0 flex-col gap-2.5 rounded-[14px] bg-ds-n75 px-2 pb-3 pt-2 text-left"
                      title={`${item.name} · ${item.totalQuantity} sold · ${formatPrice(item.totalRevenue)}`}
                    >
                      <div className="h-[84px] overflow-hidden rounded-[10px] bg-ds-p50">
                        {img ? (
                          <img
                            src={img}
                            alt=""
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <span className="grid h-full w-full place-items-center text-ds-p300">
                            <UtensilsCrossed className="h-7 w-7" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 px-1">
                        <p className="truncate text-sm font-semibold leading-tight text-ds-text">{item.name}</p>
                        <p className="truncate text-xs text-ds-text3">
                          {item.totalQuantity} sold · {formatPrice(item.totalRevenue)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="flex items-center justify-between gap-3">
            <h3 className={h2}>At a glance</h3>
            <PeriodDropdown value={kpiPeriod} onChange={setKpiPeriod} />
          </div>
          <section className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            {kpisLoading ? (
              Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
            ) : (
              <>
                <StatCard
                  title="Total Orders"
                  value={kpis?.orders ?? 0}
                  caption={[
                    `${kpis?.dineIn ?? 0} dine-in`,
                    `${kpis?.delivery ?? 0} delivery`,
                    ...(kpis?.takeaway ? [`${kpis.takeaway} takeaway`] : []),
                    ...(kpis?.cancelledOrders ? [`${kpis.cancelledOrders} cancelled not counted`] : []),
                  ].join(" · ")}
                />
                <StatCard
                  title="Revenue"
                  value={formatPrice(kpis?.revenue)}
                  caption={`Avg order ${formatPrice(kpis?.avgOrderValue)}`}
                />
                <StatCard
                  title="Live Tables"
                  value={liveStats?.openSessions ?? "—"}
                  caption={`${liveStats?.activeVisitors ?? 0} active visitors`}
                />
                <StatCard
                  title="Average Rating"
                  value={restaurant?.totalRatings ? Number(restaurant.avgRating ?? 0).toFixed(1) : "—"}
                  caption={restaurant?.totalRatings === 1 ? "1 rating" : `${restaurant?.totalRatings ?? 0} ratings`}
                  rating={restaurant?.totalRatings ? restaurant.avgRating ?? 0 : 0}
                />
              </>
            )}
          </section>

          {/* The order mix for the same period as the stat cards. */}
          <Card className="flex flex-col gap-4 p-6">
            <h3 className={h2}>Order breakdown</h3>
            {breakdown.length > 0 ? (
              <div className="flex flex-wrap items-center gap-6">
                <div className="relative h-[160px] w-[160px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={breakdown}
                        dataKey="value"
                        nameKey="label"
                        innerRadius={54} outerRadius={78}
                        paddingAngle={2} startAngle={90} endAngle={-270}
                        stroke="none"
                        onMouseEnter={(_, i) => setHovered(breakdown[i])}
                        onMouseLeave={() => setHovered(null)}
                      >
                        {breakdown.map((s) => <Cell key={s.label} fill={s.color} />)}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <strong className="text-2xl font-bold" style={hovered ? { color: hovered.color } : undefined}>
                      {hovered ? hovered.value : breakdown.reduce((s, i) => s + i.value, 0)}
                    </strong>
                    <span className="max-w-[90px] text-center text-xs leading-tight text-ds-text3">
                      {hovered ? hovered.label : "Orders placed"}
                    </span>
                  </div>
                </div>
                <div className="flex min-w-[180px] flex-1 flex-col gap-3">
                  {breakdown.map((s) => (
                    <div key={s.label} className="flex items-center gap-2 text-sm">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
                      <span className="text-ds-text2">{s.label}</span>
                      <span className="ml-auto font-semibold tabular-nums">
                        {s.value} <span className="font-normal text-ds-text3">({s.percent}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className={cn(meta, "py-6 text-center")}>{kpisLoading ? "Loading…" : "No orders in this period."}</p>
            )}
          </Card>

          {/* The offer customers see right now (`.offer`). */}
          {headline ? (
            <div className="relative flex min-h-[160px] items-center overflow-visible rounded-[20px] bg-ds-p700 p-6 owner-dark:bg-[#c2410c]">
              <div className="relative z-[2] flex max-w-[300px] flex-col gap-1.5 text-white">
                <span className="text-[11px] font-medium uppercase tracking-[0.66px] opacity-80">Running offer</span>
                <span className="truncate text-2xl font-semibold">{headline.offerName || "Untitled offer"}</span>
                <span className="text-xs opacity-85">
                  {[
                    headline.code ? `Code ${headline.code}` : null,
                    (headline.type ?? "").replace("_", " ").replace(/^\w/, (c) => c.toUpperCase()) || null,
                    headline.endDate
                      ? `Ends ${new Date(headline.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                      : null,
                  ].filter(Boolean).join(" · ")}
                </span>
                <div className="mt-0.5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate("/offers")}
                    className="h-10 rounded-full border border-ds-n100 bg-white px-4 text-xs font-medium text-[#d9480f] transition-transform active:scale-[.98]"
                  >
                    Manage offers
                  </button>
                  {liveOffers.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => navigate("/offers")}
                      className="rounded-full px-2 py-1.5 text-xs font-medium text-white opacity-90 hover:opacity-100"
                    >
                      +{liveOffers.length - 1} more active
                    </button>
                  ) : null}
                </div>
              </div>
              <img
                src={offerIllustration}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute -top-[58px] right-0 hidden h-[210px] w-[230px] transition-transform duration-300 sm:block"
              />
            </div>
          ) : null}
        </div>
      </section>

      <OrderDetailsDialog order={detailOrder} onClose={() => setDetail(null)} />
    </DashboardLayout>
  );
}
