import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  LogOut,
  QrCode,
  ReceiptText,
  XCircle,
  ChefHat,
  PlusCircle,
  TicketPercent,
  ChartSpline,
  Receipt,
  Store,
  UserRound,
  Users,
  Lock,
  CircleCheck,
  X,
  BellRing,
  Wallet,
  FileText, FileSpreadsheet
} from "lucide-react";

import ConfirmDialog from "@/components/ConfirmDialog";
import RestaurantLogo from "@/components/RestaurantLogo";

import { cn } from "@/lib/utils";
import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { isAlwaysAllowed } from "@/lib/approval";
import { usePendingOrders } from "@/hooks/owner/useOrderApproval";

const NAV_SECTIONS = [
  {
    title: "Home",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    ],
  },
  {
    title: "QR management",
    items: [
      { to: "/qr", label: "Generate QR Code", icon: QrCode },
    ],
  },
  {
    title: "Orders management",
    items: [
      // Customer orders wait here for accept/reject before reaching the kitchen.
      { to: "/incoming-orders", label: "Incoming Orders", icon: BellRing, badge: "pending" },
      { to: "/orders", label: "Manage Orders", icon: ReceiptText },
      { to: "/bill", label: "Bills", icon: Receipt },
      { to: "/cancellations", label: "Cancellations", icon: XCircle },
    ],
  },
  {
    title: "Menu management",
    items: [
      { to: "/menu-items", label: "Menu Items", icon: ChefHat },
      { to: "/menu-management", label: "Add Items", icon: PlusCircle },
      { to: "/menu-items/import", label: "Upload from Excel", icon: FileSpreadsheet },
    ],
  },
  {
    title: "Coupons & offers",
    items: [
      { to: "/offers", label: "Create Offers", icon: TicketPercent },
    ],
  },
  {
    title: "Live monitoring",
    items: [
      { to: "/live-monitor", label: "Visitors Analysis", icon: ChartSpline },
    ],
  },
  {
    title: "Account",
    items: [
      { to: "/payments", label: "Payments & Payouts", icon: Wallet },
      // Tax invoices for what the restaurant bought from Yulo (platform plan, QR stands…).
      { to: "/invoices", label: "Invoices", icon: FileText },
      { to: "/staff", label: "Staff Management", icon: Users },
      { to: "/store-settings", label: "Store Settings", icon: Store },
      { to: "/profile", label: "Profile", icon: UserRound },
    ],
  },
];

function isActive(pathname, to) {
  if (to === "/dashboard") return pathname === "/" || pathname === "/dashboard";
  // Every Payments screen (overview, statements, order details, bank settings).
  if (to === "/payments") return pathname === "/payments" || pathname.startsWith("/payments/");
  return pathname === to;
}

// The redesign's `.nav-item`: 56 px tall, 20 px corners; orange-tinted on hover, solid
// orange when it's the page you're on.
function NavItem({ icon: Icon, label, active, locked, onClick, badge }) {
  // Keep the current page visible when it sits below the fold of a long menu.
  const ref = useRef(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [active]);
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={locked}
      title={locked ? "Unlocks once a Yulo admin approves your restaurant" : undefined}
      aria-disabled={locked || undefined}
      aria-current={active && !locked ? "page" : undefined}
      className={cn(
        "flex h-14 w-full shrink-0 items-center gap-3 rounded-[20px] px-4 text-left text-base font-medium text-ds-text transition-[background-color,color,transform] duration-150 active:scale-[.98]",
        locked
          ? "cursor-not-allowed opacity-40 active:scale-100"
          : "hover:bg-ds-p50 hover:text-ds-p700",
        active && !locked && "bg-ds-p700 font-semibold text-white hover:bg-ds-p700 hover:text-white owner-dark:bg-[#e85500]",
      )}
    >
      <Icon className="h-5 w-5 shrink-0" strokeWidth={1.9} />
      <span className="min-w-0 flex-1 truncate leading-tight">{label}</span>
      {!locked && badge > 0 ? (
        <span
          className={cn(
            "grid h-[18px] min-w-[18px] place-items-center rounded-full px-[5px] text-[11px] font-bold leading-none",
            active ? "bg-white text-ds-p700" : "bg-ds-p500 text-white",
          )}
        >
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
      {locked ? <Lock className="h-3.5 w-3.5 shrink-0" /> : null}
    </button>
  );
}

export default function Sidebar({ isOpen, onClose }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { logout, restaurant, restaurantId, isApproved } = useOwnerAuth();
  // Same polled query as the Incoming Orders page and the alert strip (one request).
  const { data: pending } = usePendingOrders(restaurantId, { enabled: isApproved });
  const badges = { pending: pending?.count ?? 0 };

  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      setConfirmLogout(false);
    }
    navigate("/owner/login", { replace: true });
  }

  function handleNav(to) {
    navigate(to);
    onClose?.();
  }

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[rgba(26,26,26,.45)] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "fixed left-0 top-0 z-50 flex h-screen w-64 shrink-0 flex-col gap-4 border-r border-ds-border bg-ds-n0 px-4 py-5 transition-transform duration-300",
          "lg:sticky lg:translate-x-0",
          isOpen ? "translate-x-0 shadow-e3 lg:shadow-none" : "-translate-x-full lg:translate-x-0",
        )}
      >
        {/* The restaurant you're managing, and whether Yulo has approved it (`.store`). */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-3">
            <RestaurantLogo name={restaurant?.name} src={restaurant?.logo} className="h-10 w-10" />
            <span className="min-w-0">
              <span className="block truncate text-lg font-semibold leading-snug text-ds-p700">
                {restaurant?.name ?? "Your restaurant"}
              </span>
              {isApproved ? (
                <span className="flex items-center gap-1 text-xs font-medium text-ds-s700">
                  <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Approved
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs font-medium text-ds-w700">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {restaurant ? "Awaiting approval" : "Setup incomplete"}
                </span>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full text-ds-text2 hover:bg-ds-n75 hover:text-ds-text lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Locked owners get the explainer; an approved one just the green tick above. */}
        {isApproved ? null : (
          <p className="rounded-2xl bg-ds-w100 px-3 py-2.5 text-xs leading-snug text-ds-w700">
            {restaurant
              ? "A Yulo admin is reviewing your restaurant. These sections unlock as soon as it's approved."
              : "Add your restaurant in Store Settings to send it for admin review."}
          </p>
        )}

        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto" aria-label="Main">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="flex flex-col gap-0.5">
              <p className="px-4 pb-0.5 pt-1 text-xs font-medium text-ds-text3">{section.title}</p>
              {section.items.map((item) => (
                <NavItem
                  key={item.to + item.label}
                  icon={item.icon}
                  label={item.label}
                  active={isActive(pathname, item.to)}
                  // Mirrors ApprovalGate: everything but Store Settings and
                  // Profile stays locked until the restaurant is approved.
                  locked={!isApproved && !isAlwaysAllowed(item.to)}
                  badge={item.badge ? badges[item.badge] : undefined}
                  onClick={() => handleNav(item.to)}
                />
              ))}
            </div>
          ))}
        </nav>

        <div className="border-t border-ds-border pt-3">
          <NavItem icon={LogOut} label="Logout" onClick={() => setConfirmLogout(true)} />
        </div>
      </aside>

      <ConfirmDialog
        open={confirmLogout}
        title="Log out of Yulo?"
        description="You'll be signed out of the restaurant portal on this device and will need your email and password to sign back in. New order alerts stop on this screen until you do."
        icon={<LogOut className="size-5" />}
        confirmLabel="Log out"
        pendingLabel="Logging out…"
        pending={loggingOut}
        onConfirm={handleLogout}
        onCancel={() => setConfirmLogout(false)}
      />
    </>
  );
}
