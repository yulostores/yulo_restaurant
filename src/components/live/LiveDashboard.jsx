// The live customer dashboard (Live Monitor and Manager · Live Monitoring — one owner login).
// Styled to the redesign's Visitors Analysis (`.vi-*`): KPI cards, then one table card with
// underline filter tabs, a name search, the customer rows and the open visit beside them.
// Who is browsing right now, what is in their cart, and each visit's timeline, kept current
// over the socket (useLiveSocket). Customers appear by first name only.
// API.md § Live Activity & Personal Offers.

import { useEffect, useRef, useState } from "react";
import { RefreshCw, Search, ShoppingBag, ShoppingCart, Tag, UtensilsCrossed, Users } from "lucide-react";

import RevokeOfferButton from "@/components/live/RevokeOfferButton";
import SendOfferDialog from "@/components/live/SendOfferDialog";
import { OFFER_STATUS_CHIP } from "@/components/live/OffersTab";
import { NOT_ELIGIBLE_TEXT, isAtTable, offerValueText, sessionName } from "@/lib/offerRules";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatMoney, formatTime } from "@/lib/bill";
import { SOCKET_STATES, useOwnerSocketState } from "@/lib/socket";
import { cn } from "@/lib/utils";
import {
  SESSION_FILTERS,
  timeAgo,
  useLiveSessions,
  useLiveSocket,
  useNow,
  useOfferMetrics,
  useSessionDetail,
  useSessionEvents,
} from "@/hooks/owner/useLiveSessions";

/** Paise from the API, shown with the portal's one money format. */
export const formatPaise = (paise) => formatMoney((paise ?? 0) / 100);

// Text on every chip — the colour is never the only signal.
export const STATUS_CHIP = {
  active: { label: "Active", variant: "ok" },
  idle: { label: "Idle", variant: "muted" },
  abandoned: { label: "Abandoned", variant: "warn" },
  converted: { label: "Ordered", variant: "info" },
  ended: { label: "Left", variant: "muted" },
};

const isNotEnabled = (error) => error?.status === 404;

function StatusChip({ status }) {
  const chip = STATUS_CHIP[status] ?? { label: status, variant: "muted" };
  return <Badge variant={chip.variant}>{chip.label}</Badge>;
}

/** The design's `.vi-av`: a round initial. Guests show a "G". */
function Avatar({ name, large = false }) {
  const initial = (name ?? "").trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-ds-p700 font-semibold text-white",
        large ? "h-12 w-12 text-lg" : "h-8 w-8 text-sm",
      )}
    >
      {initial}
    </span>
  );
}

function ConnectionDot() {
  const state = useOwnerSocketState();
  const live = state === SOCKET_STATES.CONNECTED;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium text-ds-text2" role="status">
      <span className={cn("h-2 w-2 rounded-full", live ? "bg-ds-s500" : "animate-pulse bg-ds-w500")} aria-hidden />
      {live ? "Live" : state === SOCKET_STATES.RECONNECTING ? "Reconnecting…" : "Offline — refreshing every 30 s"}
    </span>
  );
}

function HeaderStrip({ summary, metrics }) {
  const items = [
    { label: "Browsing now", value: summary?.live ?? 0 },
    {
      label: "Carts in progress",
      value: summary?.cartsInProgress ?? 0,
      sub: formatPaise(summary?.cartsTotalPaise),
    },
    { label: "Abandoned (last 30 min)", value: summary?.abandonedLastHour ?? 0 },
    {
      label: "Offers today",
      value: metrics ? `${metrics.sent} sent → ${metrics.redeemed} used` : "—",
      sub: metrics ? `${Math.round((metrics.conversionRate ?? 0) * 100)}% converted` : null,
      compact: true,
    },
  ];
  return (
    <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4" aria-label="Live summary">
      {items.map((item) => (
        <Card key={item.label} className="flex flex-col gap-1 p-6">
          <p className="text-base leading-normal text-ds-text2">{item.label}</p>
          <p
            className={cn(
              "font-bold text-ds-text tabular-nums",
              item.compact
                ? "text-2xl leading-[1.5] tracking-[-0.24px]"
                : "text-[36px] leading-[1.2] tracking-[-0.36px]",
            )}
          >
            {item.value}
          </p>
          {item.sub ? <p className="text-sm leading-snug text-ds-text3">{item.sub}</p> : null}
        </Card>
      ))}
    </section>
  );
}

// Column widths shared by the header band and every row (the design's `.vi-table`).
const ROW_GRID = "sm:grid sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_minmax(0,1fr)_7rem] sm:items-center sm:gap-3";

function SessionRowView({ row, selected, now, onSelect, onKeyDown, buttonRef }) {
  const hasCart = row.cart.itemCount > 0;
  return (
    <li role="option" aria-selected={selected} className="border-b border-ds-border-card last:border-b-0">
      <button
        type="button"
        ref={buttonRef}
        tabIndex={selected ? 0 : -1}
        onClick={() => onSelect(row.id)}
        onKeyDown={onKeyDown}
        className={cn(
          "flex w-full flex-col gap-2 px-6 py-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ds-p500 sm:min-h-[72px]",
          ROW_GRID,
          selected ? "bg-ds-p50" : "hover:bg-ds-n25",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={row.displayName} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-medium leading-[1.4] text-ds-text">
              {isAtTable(row) ? (
                <span className="mr-1.5 inline-flex items-center gap-1 rounded-full bg-ds-s100 px-2 py-0.5 align-middle text-xs font-semibold text-ds-s700">
                  <UtensilsCrossed className="h-3 w-3" /> Table {row.tableNumber}
                </span>
              ) : null}
              {row.displayName}
            </p>
            <p className="truncate text-xs leading-[1.4] text-ds-text3">
              {timeAgo(row.lastActivityAt, now)}
              {row.pastOrderCount > 0 ? (
                <span className="ml-1.5 font-medium text-ds-p700">
                  Returning · {row.pastOrderCount} past order{row.pastOrderCount === 1 ? "" : "s"}
                </span>
              ) : null}
            </p>
          </div>
        </div>
        <div className="min-w-0">
          <p
            className={cn(
              "inline-flex max-w-full items-center gap-1.5 truncate text-sm font-semibold",
              hasCart ? "text-ds-p700" : "text-ds-text2",
            )}
          >
            {hasCart ? <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden /> : null}
            <span className="truncate">{row.lastEvent?.label ?? "Just arrived"}</span>
          </p>
          {!row.offerEligible && row.notEligibleReason ? (
            <p className="truncate text-xs leading-[1.4] text-ds-text3">{NOT_ELIGIBLE_TEXT[row.notEligibleReason]}</p>
          ) : null}
        </div>
        <p className={cn("text-sm tabular-nums", hasCart ? "font-semibold text-ds-text" : "text-ds-text3")}>
          {hasCart
            ? `${row.cart.itemCount} item${row.cart.itemCount === 1 ? "" : "s"} · ${formatPaise(row.cart.totalPaise)}`
            : "Empty cart"}
        </p>
        <span>
          <StatusChip status={row.status} />
        </span>
      </button>
    </li>
  );
}

function SessionList({ sessions, selectedId, onSelect }) {
  const now = useNow();
  const buttons = useRef([]);
  const index = Math.max(0, sessions.findIndex((s) => s.id === selectedId));

  // Arrow keys move through the list (and open the row); Home / End jump.
  const onKeyDown = (event) => {
    const moves = { ArrowDown: 1, ArrowUp: -1 };
    let next = null;
    if (event.key in moves) next = Math.min(sessions.length - 1, Math.max(0, index + moves[event.key]));
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = sessions.length - 1;
    if (next === null) return;
    event.preventDefault();
    onSelect(sessions[next].id);
    buttons.current[next]?.focus();
  };

  return (
    <ul role="listbox" aria-label="Customers browsing now">
      {sessions.map((row, i) => (
        <SessionRowView
          key={row.id}
          row={row}
          now={now}
          selected={row.id === selectedId || (!selectedId && i === 0)}
          onSelect={onSelect}
          onKeyDown={onKeyDown}
          buttonRef={(el) => {
            buttons.current[i] = el;
          }}
        />
      ))}
    </ul>
  );
}

function SessionDetail({ restaurantId, sessionId }) {
  const detail = useSessionDetail(restaurantId, sessionId);
  const events = useSessionEvents(restaurantId, sessionId);
  const now = useNow();
  const [sending, setSending] = useState(false);

  if (detail.isLoading) {
    return <div className="m-6 h-64 animate-pulse rounded-2xl bg-ds-n75" aria-label="Loading visit" />;
  }
  if (detail.isError) {
    return <p className="p-6 text-sm text-ds-text3">This visit is no longer available.</p>;
  }
  const { session, cart, offers } = detail.data;
  const timeline = events.data?.pages.flatMap((page) => page.events) ?? [];
  const sectionTitle = "mb-2 flex items-center gap-1.5 text-base font-semibold text-ds-text";

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Avatar name={session.displayName} large />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 break-words text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">{sessionName(session)}</h2>
              <StatusChip status={session.status} />
            </div>
            {isAtTable(session) ? (
              <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-ds-s700">
                <UtensilsCrossed className="h-3 w-3" /> Ordering from the QR at Table {session.tableNumber} — an offer comes off the table's bill
              </p>
            ) : null}
            <p className="mt-0.5 text-sm text-ds-text3">
              {session.pastOrderCount > 0 ? `Returning · ${session.pastOrderCount} past orders · ` : "First visit · "}
              Started {formatTime(session.startedAt)} · active {timeAgo(session.lastActivityAt, now)}
            </p>
            {session.cameFromSearch ? (
              <p className="mt-1 inline-flex items-center gap-1 text-sm text-ds-text2">
                <Search className="h-3.5 w-3.5" /> Came from search: “{session.cameFromSearch}”
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            className="h-10 gap-1.5 px-3.5"
            disabled={!session.offerEligible}
            onClick={() => setSending(true)}
            aria-describedby={session.offerEligible ? undefined : `why-${session.id}`}
          >
            <Tag /> Send offer
          </Button>
          {!session.offerEligible && session.notEligibleReason ? (
            <span id={`why-${session.id}`} className="text-sm text-ds-text3">
              {NOT_ELIGIBLE_TEXT[session.notEligibleReason]}
            </span>
          ) : null}
        </div>
        {sending ? (
          <SendOfferDialog restaurantId={restaurantId} session={session} onClose={() => setSending(false)} />
        ) : null}
      </div>

      <section aria-label="Cart">
        <h3 className={sectionTitle}>
          <ShoppingBag className="h-4 w-4 text-ds-p700" /> Cart
        </h3>
        {cart.items.length === 0 ? (
          <p className="text-sm text-ds-text3">Nothing in the cart.</p>
        ) : (
          <table className="w-full text-sm text-ds-text2">
            <thead>
              <tr className="bg-ds-n75 text-left text-ds-text3">
                <th className="h-10 rounded-l-[10px] px-3 font-medium">Item</th>
                <th className="h-10 px-3 text-right font-medium">Qty</th>
                <th className="h-10 px-3 text-right font-medium">Price</th>
                <th className="h-10 rounded-r-[10px] px-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {cart.items.map((line) => (
                <tr key={line.menuItemId} className="border-b border-ds-border-card">
                  <td className="px-3 py-2.5 text-ds-text">{line.name}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{line.qty}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatPaise(line.unitPricePaise)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatPaise(line.unitPricePaise * line.qty)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="text-base font-semibold text-ds-text">
                <td className="px-3 pt-3" colSpan={3}>
                  {isAtTable(session) ? "Cart total" : "Cart total (with charges)"}
                </td>
                <td className="px-3 pt-3 text-right tabular-nums">{formatPaise(cart.totalPaise)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      {offers.length > 0 ? (
        <section aria-label="Offers in this visit">
          <h3 className={sectionTitle}>Offers sent</h3>
          <ul className="divide-y divide-ds-border-card">
            {offers.map((offer) => (
              <li key={offer.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                <span className="min-w-0 truncate font-medium text-ds-text">
                  {offer.title} · <span className="font-normal text-ds-text3">{offerValueText(offer)}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge variant={OFFER_STATUS_CHIP[offer.status]?.variant ?? "muted"}>
                    {offer.status === "applied" && isAtTable(session) ? "On the bill" : OFFER_STATUS_CHIP[offer.status]?.label ?? offer.status}
                  </Badge>
                  <RevokeOfferButton restaurantId={restaurantId} offer={offer} customerName={sessionName(session)} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Timeline">
        <h3 className={sectionTitle}>Timeline</h3>
        {events.isLoading ? (
          <p className="text-sm text-ds-text3">Loading…</p>
        ) : (
          <ol className="flex flex-col">
            {timeline.map((event) => (
              <li key={event.id} className="flex justify-between gap-3 border-b border-ds-border-card py-2 text-sm text-ds-text2 last:border-b-0">
                <span>{event.label}</span>
                <span className="shrink-0 text-xs text-ds-text3 tabular-nums">{formatTime(event.at)}</span>
              </li>
            ))}
          </ol>
        )}
        {events.hasNextPage ? (
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            disabled={events.isFetchingNextPage}
            onClick={() => events.fetchNextPage()}
          >
            {events.isFetchingNextPage ? "Loading…" : "Load earlier"}
          </Button>
        ) : null}
      </section>
    </div>
  );
}

export default function LiveDashboard({ restaurantId }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const detailRef = useRef(null);

  useLiveSocket(restaurantId, {
    onSessionRemoved: (sessionId) => setSelectedId((current) => (current === sessionId ? null : current)),
  });
  const list = useLiveSessions(restaurantId, filter);
  const metrics = useOfferMetrics(restaurantId, "today");
  const allSessions = list.data?.sessions ?? [];
  // The search box only narrows the rows already loaded — first names, on this device.
  const q = query.trim().toLowerCase();
  const sessions = q ? allSessions.filter((s) => (s.displayName ?? "").toLowerCase().includes(q)) : allSessions;
  const openId = selectedId && sessions.some((s) => s.id === selectedId) ? selectedId : sessions[0]?.id ?? null;

  const select = (id) => {
    setSelectedId(id);
    // Narrow screens stack the detail under the list: bring it into view.
    if (window.matchMedia?.("(max-width: 1279px)").matches) detailRef.current?.scrollIntoView?.({ behavior: "smooth" });
  };

  // A row that left the current filter (or the list) no longer holds the selection.
  useEffect(() => {
    if (selectedId && list.data && !allSessions.some((s) => s.id === selectedId)) setSelectedId(null);
  }, [list.data, selectedId, allSessions]);

  if (isNotEnabled(list.error)) {
    return (
      <Card className="flex flex-col items-center gap-1.5 px-4 py-12 text-center">
        <span className="mb-2 grid h-16 w-16 place-items-center rounded-full bg-ds-p50 text-ds-p700 opacity-50">
          <Users className="h-7 w-7" />
        </span>
        <h2 className="text-lg font-semibold text-ds-text">Live customer activity isn't switched on yet</h2>
        <p className="max-w-[440px] text-base leading-normal text-ds-text3">
          Ask the Yulo team to turn it on for your restaurant. Then you'll see customers browsing
          your menu here as it happens.
        </p>
      </Card>
    );
  }

  const emptyState = (text, action = null) => (
    <div className="flex flex-col items-center gap-1.5 px-4 py-12 text-center">
      <span className="mb-2 grid h-16 w-16 place-items-center rounded-full bg-ds-p50 text-ds-p700 opacity-50">
        <Users className="h-7 w-7" />
      </span>
      <p className="max-w-[440px] text-base leading-normal text-ds-text3">{text}</p>
      {action}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <HeaderStrip summary={list.data?.summary} metrics={metrics.data} />

      <Card className="gap-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-ds-border px-6 pt-4">
          <div className="flex flex-wrap gap-x-6" role="group" aria-label="Filter customers">
            {Object.entries(SESSION_FILTERS).map(([key, f]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  "relative inline-flex h-12 items-center text-base transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ds-p500",
                  "after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-sm after:bg-ds-p500 after:transition-transform",
                  filter === key ? "font-semibold text-ds-p500 after:scale-x-100" : "font-medium text-ds-text2 after:scale-x-0 hover:text-ds-text",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-4 pb-3">
            <ConnectionDot />
            <label className="relative block w-full sm:w-[260px]">
              <span className="sr-only">Search customers by name</span>
              <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ds-text3" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name…"
                className="h-12 w-full rounded-full border border-ds-border bg-ds-n0 pl-[52px] pr-4 text-base text-ds-text outline-none transition-colors placeholder:text-ds-text3 hover:border-ds-p200 focus:border-2 focus:border-ds-p500 focus:pl-[51px] focus:pr-[15px]"
              />
            </label>
          </div>
        </div>

        {list.isLoading ? (
          <div className="flex flex-col gap-2 p-6" aria-label="Loading customers">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-ds-n75" />
            ))}
          </div>
        ) : list.isError ? (
          emptyState(
            `Couldn't load live customers: ${list.error.message}`,
            <Button variant="outline" size="sm" className="mt-2" onClick={() => list.refetch()}>
              <RefreshCw /> Try again
            </Button>,
          )
        ) : allSessions.length === 0 ? (
          emptyState("No customers browsing right now.")
        ) : sessions.length === 0 ? (
          emptyState(`No customers named “${query.trim()}” in this list.`)
        ) : (
          <div className="grid xl:grid-cols-5">
            <div className="min-w-0 xl:col-span-3">
              <div
                aria-hidden
                className={cn("hidden h-12 bg-ds-n25 px-6 text-sm font-medium text-ds-text2 sm:grid", ROW_GRID)}
              >
                <span>Customer</span>
                <span>Activity</span>
                <span>Cart</span>
                <span>Status</span>
              </div>
              <div className="border-t border-ds-border-card">
                <SessionList sessions={sessions} selectedId={openId} onSelect={select} />
              </div>
            </div>
            <div className="min-w-0 border-t border-ds-border xl:col-span-2 xl:border-l xl:border-t-0" ref={detailRef}>
              {openId ? <SessionDetail restaurantId={restaurantId} sessionId={openId} /> : null}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
