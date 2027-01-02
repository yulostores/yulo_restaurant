// Shared shell for the owner-facing screens: Sidebar + top bar + content — the restaurant
// portal redesign (Downloads/restaurant_redesign.html): a white top bar with the page title,
// the light/dark switch, the new-order sound, the pending-orders bell and who is signed in.

import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Menu, Moon, Sun, Volume2, VolumeX } from "lucide-react";

import Sidebar from "@/components/Sidebar";
import IncomingOrdersAlert from "@/components/IncomingOrdersAlert";
import OnlineOrdersToggle from "@/components/OnlineOrdersToggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useOwnerAuthSafe } from "@/context/OwnerAuthContext";
import { usePendingOrders } from "@/hooks/owner/useOrderApproval";
import { useOrderSound } from "@/lib/orderAlert";
import { useOwnerThemeChoice } from "@/lib/ownerTheme";
import { cn } from "@/lib/utils";

// The top bar's title for each screen, unless the screen passes its own.
const TITLES = [
  [/^\/(dashboard)?$/, "Dashboard"],
  [/^\/qr/, "QR Codes"],
  [/^\/incoming-orders/, "Incoming Orders"],
  [/^\/orders/, "Orders"],
  [/^\/bill/, "Bills"],
  [/^\/cancellations/, "Cancellations"],
  [/^\/menu-items\/import/, "Upload menu from Excel"],
  [/^\/menu-items/, "Menu Items"],
  [/^\/menu-management/, "Add Items"],
  [/^\/offers/, "Offers & Coupons"],
  [/^\/live-monitor/, "Visitors Analysis"],
  [/^\/payments\/settings/, "Bank & payout settings"],
  [/^\/payments/, "Payments & payouts"],
  [/^\/invoices/, "Invoices"],
  [/^\/staff/, "Staff Management"],
  [/^\/store-settings/, "Store Settings"],
  [/^\/profile/, "Profile"],
  [/^\/manager\/orders/, "Orders"],
  [/^\/manager\/live/, "Live Monitoring"],
  [/^\/manager\/requests/, "Requests"],
  [/^\/manager\/tables/, "Tables"],
  [/^\/manager/, "Dashboard"],
];
const titleFor = (pathname) => TITLES.find(([re]) => re.test(pathname))?.[1] ?? "";

// A 40 px round header control with a border (`.nt-btn`, `.sound-btn.theme-btn`).
const roundBtn =
  "relative grid h-10 w-10 shrink-0 place-items-center rounded-full border border-ds-border bg-ds-n0 text-ds-text transition-colors duration-150 hover:bg-ds-n75 active:scale-[.98]";

export function Topbar({ onMenuToggle, title, subtitle }) {
  // Identity comes from the authenticated session — never from a literal.
  const ownerCtx = useOwnerAuthSafe();
  const user = ownerCtx?.user;
  const restaurantId = ownerCtx?.restaurantId;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { theme, toggle } = useOwnerThemeChoice();
  const [soundOn, setSoundOn] = useOrderSound();
  // The same polled query as the sidebar badge and the alert strip (one request).
  const { data: pending } = usePendingOrders(restaurantId, { enabled: Boolean(ownerCtx?.isApproved) });
  const pendingCount = pending?.count ?? 0;

  const displayName = user?.name ?? "—";
  const displayRole = (user?.role ?? "").replace("_", " ") || "—";
  const initials =
    displayName === "—"
      ? "—"
      : displayName.split(" ").filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const heading = title ?? titleFor(pathname);

  return (
    <header className="sticky top-0 z-30 flex items-center gap-4 border-b border-ds-border bg-ds-n0 px-4 py-4 sm:px-7">
      {onMenuToggle && (
        <button type="button" onClick={onMenuToggle} className={cn(roundBtn, "lg:hidden")} aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-bold leading-tight tracking-[-0.2px] text-ds-text">{heading}</h1>
        {subtitle ? <p className="truncate text-sm leading-snug text-ds-text3">{subtitle}</p> : null}
      </div>

      <div className="flex items-center gap-3">
        {/* Customer-app orders on/off; only an approved restaurant takes orders at all. */}
        {ownerCtx?.isApproved ? <OnlineOrdersToggle restaurantId={restaurantId} /> : null}

        <button
          type="button"
          onClick={toggle}
          className={roundBtn}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Light mode" : "Dark mode"}
        >
          {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        {/* New-order chime on/off (`.sound-btn`) — the same setting as on Incoming Orders. */}
        <button
          type="button"
          onClick={() => setSoundOn(!soundOn)}
          aria-pressed={soundOn}
          className={cn(
            "hidden h-10 items-center gap-2 rounded-full border border-ds-border bg-ds-n0 px-3.5 text-sm font-semibold transition-colors duration-150 hover:border-ds-p200 hover:bg-ds-p50 hover:text-ds-p700 active:scale-[.98] sm:inline-flex",
            soundOn ? "text-ds-text2" : "text-ds-text3",
          )}
        >
          {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          Sound {soundOn ? "on" : "off"}
        </button>

        {/* Orders waiting for you to accept — opens Incoming Orders. */}
        <button
          type="button"
          onClick={() => navigate("/incoming-orders")}
          className={roundBtn}
          aria-label={pendingCount ? `${pendingCount} new order${pendingCount === 1 ? "" : "s"} waiting` : "Incoming orders"}
        >
          <Bell className="h-5 w-5" />
          {pendingCount > 0 ? (
            <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ds-p500 px-[5px] text-[11px] font-bold text-white shadow-[0_0_0_2px_var(--neutral-0)]">
              {pendingCount > 99 ? "99+" : pendingCount}
            </span>
          ) : null}
        </button>

        <div className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3">
          <Avatar className="h-10 w-10">
            {/* Falls back to initials while the image loads, or when the owner has
                never uploaded one — Radix swaps them for us. */}
            {user?.profilePicture ? <AvatarImage src={user.profilePicture} alt={displayName} /> : null}
            <AvatarFallback className="bg-ds-p700 text-sm font-semibold text-white">{initials}</AvatarFallback>
          </Avatar>
          <div className="hidden flex-col leading-tight md:flex">
            <span className="text-base font-semibold leading-normal text-ds-text">{displayName}</span>
            <span className="text-sm capitalize leading-snug text-ds-text3">{displayRole}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

/**
 * @param {object} props
 * @param {string} [props.title]     top bar title (defaults to the screen's name)
 * @param {string} [props.subtitle]  a line under it, e.g. how staff sign in
 */
export default function DashboardLayout({ children, title, subtitle }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-ds-bg font-sans text-ds-text">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenuToggle={() => setSidebarOpen((o) => !o)} title={title} subtitle={subtitle} />
        <main className="ds-page flex flex-col gap-6 px-4 pb-10 pt-7 sm:px-8">
          {/* Customer orders waiting for acceptance — shown on every screen but the inbox
              itself, since an unanswered order auto-cancels after a few minutes. */}
          <IncomingOrdersAlert />
          {children}
        </main>
      </div>
    </div>
  );
}
