// Store Settings, the redesign's last four sections (restaurant_redesign.html `.ss-bank`,
// `.ss-rows`, `.ss-plan`, `.ss-me`, `.ss-rowx`): Payout account, Plan & billing, Personal
// details and Account. None of them is part of the page's save bar:
//
//   Payout account    read from GET /owner/:rId/payout-account (+ /payments/settings for the
//                     next scheduled payout, approved restaurants only); changed on its own page
//   Plan & billing    the plan's name only (GET …/settings/account) — no prices exist yet
//   Personal details  the signed-in owner; edited on /profile
//   Account           log out, and "Request closure", which opens a support ticket
//                     (POST …/settings/account/closure-request) — nothing is closed by it

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Landmark, Lock, LogOut, X } from "lucide-react";

import { ownerApi } from "@/api/owner.api";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toaster";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { usePayoutAccount, usePaymentSettings } from "@/hooks/owner/usePayoutAccount";
import { payoutDay, rupees } from "@/lib/payments";
import { cn } from "@/lib/utils";

const PLAN_LABEL = { trial: "Free trial", basic: "Basic", standard: "Standard", premium: "Premium" };
const ACCOUNT_BADGE = {
  verified: { label: "Verified", variant: "ok" },
  pending_verification: { label: "Verifying…", variant: "warn" },
  rejected: { label: "Rejected", variant: "danger" },
};

const accountKey = (rId) => ["owner-account", rId];

function useOwnerAccount(restaurantId) {
  return useQuery({
    queryKey: accountKey(restaurantId),
    queryFn: () => ownerApi.getOwnerAccount(restaurantId).then((r) => r.data.data),
    enabled: !!restaurantId,
    staleTime: 60_000,
  });
}

// The redesign's `.ss-card` (same as StoreSettings' SectionCard).
function Section({ title, children }) {
  return (
    <Card className="flex flex-col gap-5 p-6">
      <h2 className="text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">{title}</h2>
      {children}
    </Card>
  );
}

// `.ti`: the 40 px icon tile.
function Tile({ icon: Icon, danger }) {
  return (
    <span
      className={cn(
        "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
        danger ? "bg-ds-e100 text-ds-e700" : "bg-ds-n75 text-ds-text2",
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}

function Help({ children }) {
  return <p className="flex items-center gap-1.5 text-xs leading-snug text-ds-text3">{children}</p>;
}

// ── Payout account ──────────────────────────────────────────────────────────────

function PayoutAccount({ restaurantId, isApproved }) {
  const { data: account, isLoading } = usePayoutAccount(restaurantId);
  const { data: settings } = usePaymentSettings(restaurantId, { enabled: isApproved });

  if (isLoading) return <Section title="Payout account"><div className="h-20 animate-pulse rounded-2xl bg-ds-n75" /></Section>;

  const added = account && account.status !== "not_added" && account.accountNumberLast4;
  const badge = ACCOUNT_BADGE[account?.status];
  const next = settings?.nextScheduledPayout;
  const anytime = settings?.frequency === "anytime";

  return (
    <Section title="Payout account">
      {added ? (
        <div className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-ds-border-card p-4">
          <Tile icon={Landmark} />
          <div className="min-w-0 flex-1">
            <b className="block text-sm font-semibold text-ds-text">
              {account.bankName ? `${account.bankName} ` : "Account "}••{account.accountNumberLast4}
            </b>
            <span className="block text-[13px] text-ds-text2">
              {[
                account.accountType ? `${account.accountType[0].toUpperCase()}${account.accountType.slice(1)} account` : null,
                account.accountHolderName,
                account.ifsc ? `IFSC ${account.ifsc}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          {badge ? <Badge variant={badge.variant}>{badge.label}</Badge> : null}
          <Button asChild variant="outline">
            <Link to="/payments/settings">Change account</Link>
          </Button>
        </div>
      ) : (
        <Link
          to="/payments/settings"
          className="flex items-center gap-3.5 rounded-2xl border border-ds-border-card p-4 transition-colors hover:bg-ds-n25"
        >
          <Tile icon={Landmark} />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ds-text">Add your payout bank account</span>
            <span className="block text-[13px] text-ds-text2">Yulo sends your earnings to this account.</span>
          </span>
          <ChevronRight className="h-5 w-5 text-ds-text3" aria-hidden="true" />
        </Link>
      )}

      {added && isApproved && settings ? (
        // `.ss-rows`
        <dl className="flex flex-col text-sm">
          <div className="flex justify-between gap-4 border-b border-ds-border py-2.5">
            <dt className="text-ds-text2">Payout cycle</dt>
            <dd className="text-right font-semibold text-ds-text">
              {anytime ? "Paid by Yulo any day" : "Weekly statements, paid by Yulo"}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-ds-text2">Next payout</dt>
            <dd className="text-right font-semibold text-ds-text">
              {next?.scheduledFor
                ? `${payoutDay(next.scheduledFor)} · ${rupees(next.netPaise)} to ••${next.destinationLast4 ?? account.accountNumberLast4}`
                : "None scheduled yet"}
            </dd>
          </div>
        </dl>
      ) : null}

      {added && account.hasPendingChange ? (
        <Help>A change to this account is waiting for Yulo&apos;s review.</Help>
      ) : (
        <Help>
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          A new payout account is checked by Yulo before any money is sent to it.
        </Help>
      )}
    </Section>
  );
}

// ── Plan & billing ──────────────────────────────────────────────────────────────

function PlanBilling({ plan }) {
  return (
    <Section title="Plan & billing">
      {/* `.ss-plan` */}
      <div className="flex flex-wrap items-center gap-6 rounded-2xl border border-ds-border-card bg-ds-n25 p-5">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <Badge variant="muted">Current plan</Badge>
          <div className="text-2xl font-bold tracking-[-0.3px] text-ds-text">{PLAN_LABEL[plan] ?? plan}</div>
          <p className="text-sm text-ds-text3">To change your plan, contact Yulo support.</p>
        </div>
      </div>
    </Section>
  );
}

// ── Personal details ────────────────────────────────────────────────────────────

const initialsOf = (name) =>
  String(name ?? "")
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

function ReadOnly({ label, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium text-ds-text">{label}</span>
      <div className="flex h-11 min-w-0 items-center gap-2.5 rounded-full border border-ds-border bg-ds-n25 px-4 text-sm text-ds-text2">
        <span className="truncate">{children}</span>
      </div>
    </div>
  );
}

function PersonalDetails({ user, restaurantName }) {
  return (
    <Section title="Personal details">
      <div className="flex flex-wrap items-center gap-3.5">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-ds-p700 text-lg font-semibold text-ds-n0">
          {initialsOf(user?.name)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <b className="text-base text-ds-text">{user?.name || "—"}</b>
          <span className="text-[13px] text-ds-text3">
            Restaurant owner{restaurantName ? ` · ${restaurantName}` : ""}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/profile#change-password">Change password</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/profile">Edit details</Link>
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <ReadOnly label="Full name">{user?.name || "—"}</ReadOnly>
        <ReadOnly label="Your email">{user?.email || "Not added"}</ReadOnly>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-sm font-medium text-ds-text">Role</span>
          <div className="flex h-11 items-center gap-2.5 text-sm text-ds-text">
            Restaurant owner <Badge variant="muted">Full access</Badge>
          </div>
        </div>
      </div>
    </Section>
  );
}

// ── Account ─────────────────────────────────────────────────────────────────────

function Row({ icon, danger, title, sub, action }) {
  return (
    <div className="flex flex-wrap items-center gap-3.5 border-b border-ds-border py-3.5 last:border-b-0">
      <Tile icon={icon} danger={danger} />
      <div className="flex min-w-0 flex-1 flex-col">
        <b className="text-sm font-semibold text-ds-text">{title}</b>
        {sub ? <span className="text-[13px] text-ds-text3">{sub}</span> : null}
      </div>
      {action}
    </div>
  );
}

function AccountSection({ restaurantId, closureRequest }) {
  const { logout } = useOwnerAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState("");

  const closure = useMutation({
    mutationFn: (body) => ownerApi.requestClosure(restaurantId, body).then((r) => r.data.data),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: accountKey(restaurantId) });
      toast.success(
        data.alreadyRequested
          ? "You've already asked to close — Yulo support will call you."
          : "Closure requested. Yulo support will call you before anything is closed.",
      );
    },
  });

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

  async function handleClosure() {
    try {
      await closure.mutateAsync(reason.trim() ? { reason: reason.trim() } : {});
      setClosing(false);
      setReason("");
    } catch (err) {
      toast.error(err);
    }
  }

  const requestedOn = closureRequest?.requestedAt
    ? new Date(closureRequest.requestedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : null;

  return (
    <Section title="Account">
      <div className="flex flex-col">
        <Row
          icon={LogOut}
          title="Log out"
          action={
            <Button variant="outline" onClick={() => setConfirmLogout(true)}>
              Log out
            </Button>
          }
        />
        <Row
          icon={X}
          danger
          title="Close this restaurant's account"
          sub={
            closureRequest
              ? `Requested on ${requestedOn}. Yulo support will call you before anything is closed.`
              : "Stops orders and payouts. Yulo support calls you before anything is closed."
          }
          action={
            closureRequest ? (
              <Badge variant="warn">Closure requested</Badge>
            ) : (
              <Button
                variant="outline"
                onClick={() => setClosing(true)}
                className="owner:text-ds-e700 owner:hover:border-ds-e500 owner:hover:bg-ds-e100 owner:hover:text-ds-e700"
              >
                Request closure
              </Button>
            )
          }
        />
      </div>

      <ConfirmDialog
        open={confirmLogout}
        title="Log out of Yulo?"
        description="You'll be signed out of the restaurant portal on this device and will need your email and password to sign back in. New order alerts stop on this screen until you do."
        confirmLabel="Log out"
        pendingLabel="Logging out…"
        pending={loggingOut}
        onConfirm={handleLogout}
        onCancel={() => setConfirmLogout(false)}
      />
      <ConfirmDialog
        open={closing}
        tone="danger"
        title="Ask Yulo to close this restaurant?"
        description={
          <>
            <p>
              Nothing closes yet. Yulo support will call you to confirm, settle any money owed and
              then stop orders and payouts.
            </p>
            <label htmlFor="closure-reason" className="block pt-1 text-sm font-medium text-ds-text">
              Reason <span className="font-normal text-ds-text3">(optional)</span>
            </label>
            <Textarea
              id="closure-reason"
              value={reason}
              maxLength={1000}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Tell us why you're closing"
              disabled={closure.isPending}
            />
          </>
        }
        confirmLabel="Request closure"
        pendingLabel="Sending…"
        pending={closure.isPending}
        onConfirm={handleClosure}
        onCancel={() => {
          setClosing(false);
          setReason("");
        }}
      />
    </Section>
  );
}

export default function StoreAccountSections({ restaurantId, isApproved, user, restaurantName }) {
  const { data: account } = useOwnerAccount(restaurantId);
  return (
    <>
      <PayoutAccount restaurantId={restaurantId} isApproved={isApproved} />
      {account ? <PlanBilling plan={account.plan} /> : null}
      <PersonalDetails user={user} restaurantName={restaurantName} />
      <AccountSection restaurantId={restaurantId} closureRequest={account?.closureRequest ?? null} />
    </>
  );
}
