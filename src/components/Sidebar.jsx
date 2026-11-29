import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  LogOut,
  QrCode,
  ReceiptText,
  XCircle,
  UtensilsCrossed,
  PlusCircle,
  BadgePercent,
  Monitor,
  Receipt,
  Store,
  UserRound,
  Users,
  Lock,
  CheckCircle2,
  X,
  BellRing,
  Wallet,
  FileText,
} from "lucide-react";

import ConfirmDialog from "@/components/ConfirmDialog";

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
    title: "QR Management",
    items: [
      { to: "/qr", label: "Generate QR Code", icon: QrCode },
    ],
  },
  {
    title: "Orders Management",
    items: [
      // Customer orders wait here for accept/reject before reaching the kitchen.
      { to: "/incoming-orders", label: "Incoming Orders", icon: BellRing, badge: "pending" },
      { to: "/orders", label: "Manage Orders", icon: ReceiptText },
      { to: "/bill", label: "Bills", icon: Receipt },
      { to: "/cancellations", label: "Cancellations", icon: XCircle },
    ],
  },
  {
    title: "Menu Management",
    items: [
      { to: "/menu-items", label: "Menu Items", icon: UtensilsCrossed },
      { to: "/menu-management", label: "Add Items", icon: PlusCircle },
    ],
  },
  {
    title: "Coupons & Offers",
    items: [
      { to: "/offers", label: "Create Offers", icon: BadgePercent },
    ],
  },
  {
    title: "Live Monitoring",
    items: [
      { to: "/live-monitor", label: "Visitors Analysis", icon: Monitor },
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

function NavItem({ icon: Icon, label, active, locked, onClick, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={locked}
      title={locked ? "Unlocks once a Yulo admin approves your restaurant" : undefined}
      aria-disabled={locked || undefined}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-4 py-2 text-left text-sm font-medium text-brand-cream/80 transition-colors",
        locked
          ? "cursor-not-allowed text-brand-cream/35 hover:bg-transparent"
          : "hover:bg-brand-cream/10 hover:text-brand-cream",
        active && !locked && "bg-brand-cream/10 text-brand-cream",
      )}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
      <span className="flex-1">{label}</span>
      {!locked && badge > 0 ? (
        <span className="min-w-[20px] rounded-full bg-brand-maroon px-1.5 py-0.5 text-center text-[11px] font-bold leading-none text-white">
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
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "fixed top-0 left-0 z-50 flex h-screen w-[280px] shrink-0 flex-col justify-between overflow-y-auto bg-sidebar-gradient shadow-[0_20px_25px_-5px_rgba(0,0,0,0.1)] transition-transform duration-300",
          "lg:sticky lg:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div>
          <div className="flex items-center justify-between gap-3 px-6 pb-6 pt-6">
            <div className="flex min-w-0 items-center gap-3">
              {/* The platform's brand, not the restaurant's — the store's own name and logo
                  are in the top bar. */}
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-gradient text-white">
                <Store className="h-5 w-5" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-xl font-bold text-brand-cream2">
                  Yulo<span className="text-[#F2A65A]">Stores</span>
                </span>
                <span className="flex items-center gap-1 text-[11px] text-brand-cream/60">
                  <span className="truncate">Restaurant Partner</span>
                  {/* Approved: just a green tick — the locked states below explain themselves. */}
                  {isApproved ? (
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]"
                      aria-label="Approved"
                      role="img"
                    >
                      <title>Approved</title>
                    </CheckCircle2>
                  ) : null}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-lg text-brand-cream/60 hover:bg-brand-cream/10 hover:text-brand-cream lg:hidden"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Locked owners get the explainer; an approved one just the green tick by the
              brand name above. */}
          {isApproved ? null : (
            <div className="mx-4 mb-4 rounded-lg border border-brand-cream/20 bg-brand-cream/10 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-cream/90">
                <Lock className="h-3 w-3" />
                {restaurant ? "Awaiting approval" : "Setup incomplete"}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-brand-cream/60">
                {restaurant
                  ? "A Yulo admin is reviewing your restaurant. These sections unlock as soon as it's approved."
                  : "Add your restaurant in Store Settings to send it for admin review."}
              </p>
            </div>
          )}

          <nav className="flex flex-col gap-4 px-4 pb-6">
            {NAV_SECTIONS.map((section) => (
              <div key={section.title} className="flex flex-col gap-1">
                <p className="px-4 pb-1 text-[10px] uppercase tracking-widest text-brand-cream/40">
                  {section.title}
                </p>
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
        </div>

        <div className="border-t border-brand-cream/10 p-4">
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
