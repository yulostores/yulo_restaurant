import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { useStaff, useCreateStaff, useRemoveStaff, useUpdateStaff } from "@/hooks/owner/useStaff";
import { errorMessage, isNotApprovedError } from "@/lib/errors";
import { formatPhone, isValidPhone, sanitizePhoneInput, toPhoneDigits } from "@/lib/phone";
import ConfirmDialog from "@/components/ConfirmDialog";
import DashboardLayout from "@/components/DashboardLayout";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

// The two roles the API accepts for a staff member (API.md — Create Staff Member).
const ROLES = [
  { value: "waiter", label: "Waiter", hint: "Tables & orders" },
  { value: "chef",   label: "Chef",   hint: "Kitchen display" },
];

const EMPTY_FORM = { name: "", role: "waiter", phone: "", pin: "" };

// Staff sign in at /staff/login with this phone number and the 4-digit PIN set here. The
// owner can look the PIN up and change it on the member's card at any time.
const PHONE_HINT = "They sign in with this number and the PIN below.";
const PIN_RE = /^\d{4}$/;
const randomPin = () => String(Math.floor(Math.random() * 10000)).padStart(4, "0");
const digitsOnly4 = (v) => v.replace(/\D/g, "").slice(0, 4);

function phoneError(err) {
  if (err?.code === "PHONE_TAKEN") return "Another active staff member here already uses this number.";
  return null;
}

// What the owner sees while the restaurant isn't `active` yet — the staff routes
// stay locked until then, so say it in their terms instead of showing a 403.
const STATUS_NOTICE = {
  pending:   "Your restaurant is still under review. You can add chefs and waiters as soon as it's approved.",
  rejected:  "Your restaurant wasn't approved, so staff accounts can't be created yet. Update your store details and resubmit for review.",
  suspended: "This restaurant is suspended. Staff accounts are locked until it's reactivated.",
  expired:   "This restaurant's listing has expired. Renew it to manage staff again.",
};

function RoleBadge({ role }) {
  return (
    <Badge variant={role === "chef" ? "warn" : "info"}>
      {role === "chef" ? "Chef" : "Waiter"}
    </Badge>
  );
}

export default function StaffManagement() {
  const { restaurantId, approvalStatus, isApproved } = useOwnerAuth();

  // Don't even fire the request before approval — it would only 403.
  const { data: staff = [], isLoading, isError, error } = useStaff(restaurantId, {
    enabled: isApproved,
  });
  const createMutation = useCreateStaff(restaurantId);
  const removeMutation = useRemoveStaff(restaurantId);
  const updateMutation = useUpdateStaff(restaurantId);

  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  // The member just added — shown once so the owner can tell them how to sign in.
  const [issued, setIssued] = useState(null);
  // Members awaiting a confirm: both remove and deactivate sign them out everywhere at once.
  const [removing, setRemoving] = useState(null);
  const [deactivating, setDeactivating] = useState(null);

  const canManage = isApproved && !!restaurantId;

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleAdd(e) {
    e.preventDefault();
    setFormError("");
    const phone = toPhoneDigits(form.phone);
    if (!isValidPhone(phone)) {
      setFormError("Enter the staff member's 10-digit mobile number — it's how they sign in.");
      return;
    }
    if (!PIN_RE.test(form.pin)) {
      setFormError("Set a 4-digit PIN — they sign in with it.");
      return;
    }
    try {
      const { data } = await createMutation.mutateAsync({
        name:  form.name.trim(),
        role:  form.role,
        phone,
        pin:   form.pin,
      });
      setIssued(data.data.staff);
      setForm(EMPTY_FORM);
    } catch (err) {
      setFormError(phoneError(err) ?? errorMessage(err, "Couldn't add this staff member. Please try again."));
    }
  }

  // Activating is harmless and stays one tap; deactivating ends their sessions, so it asks.
  function handleToggleActive(member) {
    if (member.isActive) {
      setDeactivating(member);
      return;
    }
    toggleActive(member);
  }

  async function toggleActive(member) {
    setActionError("");
    try {
      await updateMutation.mutateAsync({
        staffId:  member._id,
        isActive: !member.isActive,
      });
    } catch (err) {
      setActionError(
        err?.code === "PHONE_TAKEN"
          ? `${member.name}'s number now belongs to another active staff member. Give ${member.name} a new number (Edit) to reactivate them.`
          : errorMessage(err, "Couldn't update this staff member. Please try again."),
      );
    } finally {
      setDeactivating(null);
    }
  }

  async function handleSavePin(member, pin) {
    try {
      await updateMutation.mutateAsync({ staffId: member._id, pin });
    } catch (err) {
      throw new Error(errorMessage(err, "Couldn't save the PIN. Please try again."));
    }
  }

  // Resolves on success, throws a user-facing message otherwise (the card shows it).
  async function handleSavePhone(member, phone) {
    try {
      await updateMutation.mutateAsync({ staffId: member._id, phone });
    } catch (err) {
      throw new Error(phoneError(err) ?? errorMessage(err, "Couldn't save this number. Please try again."));
    }
  }

  async function confirmRemove() {
    const member = removing;
    if (!member) return;
    setActionError("");
    try {
      await removeMutation.mutateAsync(member._id);
    } catch (err) {
      setActionError(errorMessage(err, "Couldn't remove this staff member. Please try again."));
    } finally {
      setRemoving(null);
    }
  }

  const chefs   = staff.filter((s) => s.role === "chef");
  const waiters = staff.filter((s) => s.role === "waiter");

  // The lock notice already explains a 403 — don't repeat it as a red banner.
  const listError = isError && !isNotApprovedError(error)
    ? errorMessage(error, "Couldn't load your staff list. Please refresh and try again.")
    : "";

  const statusNotice = !isApproved
    ? (STATUS_NOTICE[approvalStatus] ?? STATUS_NOTICE.pending)
    : "";

  // The design's groups: active chefs, active waiters, then everyone switched off.
  const activeChefs   = chefs.filter((s) => s.isActive);
  const activeWaiters = waiters.filter((s) => s.isActive);
  const inactive      = staff.filter((s) => !s.isActive);

  const sectionProps = {
    onToggle: handleToggleActive,
    onRemove: setRemoving,
    onSavePhone: handleSavePhone,
    onSavePin: handleSavePin,
    updatePending: updateMutation.isPending,
    removePending: removeMutation.isPending,
  };

  return (
    <DashboardLayout subtitle="Staff sign in at /staff/login with their mobile number and PIN · each sign-in lasts 24 hours">
      {!restaurantId ? (
        <Notice>Set up your restaurant in Store Settings first — staff are added per restaurant.</Notice>
      ) : statusNotice ? (
        <Notice>{statusNotice}</Notice>
      ) : null}

      {listError ? <ErrorNote>{listError}</ErrorNote> : null}

      {/* Add Staff Form */}
      <Card className="flex flex-col gap-4 p-6">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">
            New staff member
          </h2>
          <p className="mt-1 text-sm text-ds-text3">
            Add chefs and waiters with their mobile number. They sign in at{" "}
            <a href="/staff/login" className="font-semibold text-ds-p700 hover:underline">
              /staff/login
            </a>{" "}
            with that number and the 4-digit PIN you set. You can see and change a PIN on the
            member&apos;s card any time. Each sign-in lasts 24 hours.
          </p>
        </div>
        <form
          onSubmit={handleAdd}
          className={`flex flex-col gap-4 ${canManage ? "" : "opacity-60"}`}
        >
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            <Field id="staff-new-name" label="Name">
              <Input id="staff-new-name"
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Full name"
                required
                disabled={!canManage}
                className={PILL}
              />
            </Field>

            <Field id="staff-new-role" label="Role">
              <div className="relative">
                <select id="staff-new-role"
                  name="role"
                  value={form.role}
                  onChange={handleChange}
                  disabled={!canManage}
                  className={`w-full appearance-none rounded-full border border-ds-border bg-ds-n25 pl-5 pr-12 text-ds-text outline-none transition-colors hover:border-ds-p200 focus:border-2 focus:border-ds-p500 focus:bg-ds-n0 focus:pl-[19px] disabled:cursor-not-allowed h-12 text-base`}
                >
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label} — {r.hint}
                    </option>
                  ))}
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ds-text2" />
              </div>
            </Field>

            <Field id="staff-new-phone" label="Mobile number" help={PHONE_HINT}>
              <PhoneInput
                id="staff-new-phone"
                value={form.phone}
                onChange={(phone) => setForm((prev) => ({ ...prev, phone }))}
                disabled={!canManage}
              />
            </Field>

            <Field id="staff-new-pin" label="4-digit PIN" help="Share it with them — you can view or change it later.">
              <div className="flex gap-2">
                <Input id="staff-new-pin"
                  name="pin"
                  inputMode="numeric"
                  maxLength={4}
                  value={form.pin}
                  onChange={(e) => setForm((prev) => ({ ...prev, pin: digitsOnly4(e.target.value) }))}
                  placeholder="e.g. 4821"
                  required
                  disabled={!canManage}
                  className={`${PILL} min-w-0 flex-1 font-mono tracking-[0.3em] placeholder:font-sans placeholder:tracking-normal`}
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!canManage}
                  onClick={() => setForm((prev) => ({ ...prev, pin: randomPin() }))}
                  className="h-12 shrink-0"
                >
                  Generate
                </Button>
              </div>
            </Field>
          </div>

          {formError && <ErrorNote>{formError}</ErrorNote>}

          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={!canManage || createMutation.isPending}>
              <Plus aria-hidden="true" />
              {createMutation.isPending ? "Adding…" : "Add staff member"}
            </Button>
          </div>
        </form>
      </Card>

      {issued && <SignInHandover issued={issued} onDismiss={() => setIssued(null)} />}

      {staff.some((m) => m.isActive && !m.phone) && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-ds-w100 px-4 py-3 text-sm text-ds-w700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Staff sign in with their phone number and a PIN. Members marked{" "}
            <strong>No phone</strong> below can&apos;t sign in until you add their number.
          </p>
        </div>
      )}

      {actionError ? <ErrorNote>{actionError}</ErrorNote> : null}

      {isLoading ? (
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-[20px] bg-ds-n75" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <StaffSection
            title="Chefs"
            members={activeChefs}
            emptyText={
              chefs.length
                ? "No active chefs."
                : canManage ? "No chefs added yet." : "Chefs you add will appear here."
            }
            {...sectionProps}
          />

          <StaffSection
            title="Waiters"
            members={activeWaiters}
            emptyText={
              waiters.length
                ? "No active waiters."
                : canManage ? "No waiters added yet." : "Waiters you add will appear here."
            }
            {...sectionProps}
          />

          {inactive.length > 0 && (
            <StaffSection title="Inactive" members={inactive} showRole {...sectionProps} />
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!removing}
        tone="danger"
        title={`Remove ${removing?.name ?? "this staff member"}?`}
        description={`${removing?.name ?? "They"} will be signed out on every device right away and won't be able to sign in. Their account stays on the list as Inactive — signing them out can't be undone.`}
        confirmLabel="Remove"
        pendingLabel="Removing…"
        pending={removeMutation.isPending}
        onConfirm={confirmRemove}
        onCancel={() => setRemoving(null)}
      />
      <ConfirmDialog
        open={!!deactivating}
        tone="danger"
        title={`Deactivate ${deactivating?.name ?? "this staff member"}?`}
        description={`${deactivating?.name ?? "They"} will be signed out on every device right away and can't sign in until you activate them again. Signing them out can't be undone.`}
        confirmLabel="Deactivate"
        pendingLabel="Deactivating…"
        pending={updateMutation.isPending}
        onConfirm={() => toggleActive(deactivating)}
        onCancel={() => setDeactivating(null)}
      />
    </DashboardLayout>
  );
}

// Design `.m-input`: a 48 px pill with 16 px text.
const PILL = "owner:h-12 owner:px-5 owner:text-base h-12 text-base";

function Notice({ children }) {
  return (
    <div className="rounded-2xl bg-ds-w100 px-4 py-3 text-sm text-ds-w700">{children}</div>
  );
}

function ErrorNote({ children }) {
  return (
    <p role="alert" className="rounded-2xl bg-ds-e100 px-4 py-3 text-sm text-ds-e700">{children}</p>
  );
}

// Design `.m-field`: label (with a red required star), control, help line.
function Field({ id, label, help, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold leading-[1.3] text-ds-text">
        {label} <span className="text-ds-e500">*</span>
      </label>
      {children}
      {help ? <p className="-mt-1 text-sm leading-[1.4] text-ds-text3">{help}</p> : null}
    </div>
  );
}

function StaffSection({ title, members, emptyText, showRole, onToggle, onRemove, onSavePhone, onSavePin, updatePending, removePending }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-ds-text2">
        {title} · {members.length}
      </h2>
      {members.length === 0 ? (
        <p className="text-sm text-ds-text3">{emptyText}</p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
          {members.map((s) => (
            <StaffCard
              key={s._id}
              member={s}
              showRole={showRole}
              onToggle={onToggle}
              onRemove={onRemove}
              onSavePhone={onSavePhone}
              onSavePin={onSavePin}
              updatePending={updatePending}
              removePending={removePending}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// "+91" prefix + the number as typed. The text is kept exactly as entered (no
// auto-formatting, which would fight the caret) and the 10 digits are read from it with
// toPhoneDigits when it's saved.
function PhoneInput({ id, value, onChange, disabled, autoFocus }) {
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-base font-medium text-ds-text"
      >
        +91
      </span>
      <Input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(sanitizePhoneInput(e.target.value))}
        placeholder="9876543210"
        required
        disabled={disabled}
        className={`${PILL} owner:pl-14 pl-14 tabular-nums tracking-wider`}
      />
    </div>
  );
}

// Design `.st-line`: icon, value, trailing actions.
const LINE = "flex min-h-8 items-center gap-3 text-sm text-ds-text2";
const LINE_ICON = "h-4 w-4 shrink-0 text-ds-n500";
// Small round icon button on a line (the design's `.st-pencil`).
const ICON_BTN =
  "grid h-8 w-8 shrink-0 place-items-center rounded-full text-ds-text2 transition-colors hover:bg-ds-p50 hover:text-ds-p700 disabled:opacity-50";
// Design `.st-text`: text button in the card footer.
const TEXT_BTN =
  "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4";

// The member's PIN: hidden until the owner reveals it; changed in place. A new PIN signs
// them out everywhere (the server ends their sessions).
function PinRow({ member, onSavePin }) {
  const [shown, setShown] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(e) {
    e.preventDefault();
    if (!PIN_RE.test(draft)) {
      setError("Enter 4 digits.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSavePin(member, draft);
      setEditing(false);
      setShown(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <form onSubmit={save} className="flex flex-col gap-2 rounded-2xl bg-ds-n25 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label={`New PIN for ${member.name}`}
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={draft}
            onChange={(e) => setDraft(digitsOnly4(e.target.value))}
            className="w-24 owner:h-10 h-10 text-center font-mono tracking-[0.3em] owner:bg-ds-n0"
          />
          <button type="button" onClick={() => setDraft(randomPin())} className="h-10 rounded-full px-3 text-sm font-semibold text-ds-p700 hover:bg-ds-p50">
            Generate
          </button>
        </div>
        <span className="text-xs text-ds-text3">They&apos;ll be signed out and use the new PIN next time.</span>
        {error ? <span className="text-xs text-ds-e700">{error}</span> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={saving}>{saving ? "Saving…" : "Save PIN"}</Button>
        </div>
      </form>
    );
  }

  return (
    <div className={LINE}>
      <KeyRound className={LINE_ICON} />
      {member.pin ? (
        <>
          <span className="font-mono tracking-[0.3em] text-ds-text">{shown ? member.pin : "••••"}</span>
          <button
            type="button"
            onClick={() => setShown((v) => !v)}
            aria-label={shown ? `Hide ${member.name}'s PIN` : `Show ${member.name}'s PIN`}
            className={ICON_BTN}
          >
            {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </>
      ) : (
        <span className="rounded-full bg-ds-w100 px-3 py-1 text-xs font-semibold text-ds-w700">
          No PIN — set one so they can sign in
        </span>
      )}
      <button
        type="button"
        onClick={() => {
          setDraft("");
          setError("");
          setEditing(true);
        }}
        title="Change PIN"
        aria-label={`Change ${member.name}'s PIN`}
        className={`${ICON_BTN} ml-auto`}
      >
        <Pencil className="h-4 w-4" />
      </button>
    </div>
  );
}

function StaffCard({ member, showRole, onToggle, onRemove, onSavePhone, onSavePin, updatePending, removePending }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");
  // A replacement number waiting on the "signs them out" confirm.
  const [pendingPhone, setPendingPhone] = useState(null);

  function startEdit() {
    setDraft(member.phone ?? "");
    setEditError("");
    setEditing(true);
  }

  async function save(e) {
    e.preventDefault();
    const phone = toPhoneDigits(draft);
    if (!isValidPhone(phone)) {
      setEditError("Enter a 10-digit mobile number.");
      return;
    }
    if (phone === member.phone) {
      setEditing(false);
      return;
    }
    // Replacing a number they sign in with ends their sessions — ask first. Adding one to a
    // member who has none signs nobody out, so it saves straight away.
    if (member.phone) {
      setPendingPhone(phone);
      return;
    }
    await commitPhone(phone);
  }

  async function commitPhone(phone) {
    setSaving(true);
    setEditError("");
    try {
      await onSavePhone(member, phone);
      setEditing(false);
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSaving(false);
      setPendingPhone(null);
    }
  }

  const off = !member.isActive;
  const isChef = member.role === "chef";

  return (
    <article
      className={cn(
        "group flex flex-col gap-4 rounded-[20px] border border-ds-border-card px-6 pb-4 pt-5 transition-[border-color,box-shadow]",
        off ? "bg-ds-n25" : "bg-ds-card shadow-e1",
        editing && "border-ds-p500 ring-1 ring-ds-p500",
      )}
    >
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className={cn(
            "grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold",
            isChef ? "bg-ds-p100 text-ds-p700" : "bg-ds-i100 text-ds-i700",
            off && "opacity-60",
          )}
        >
          {(member.name?.trim()[0] || "?").toUpperCase()}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <p className={cn("truncate text-lg font-semibold leading-[1.4] text-ds-text", off && "opacity-60")}>
            {member.name}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {/* Short display id (W01, C02) — handy for rosters; not a login credential any more. */}
            {member.staffCode && <CopyableCode value={member.staffCode} />}
            {showRole && <RoleBadge role={member.role} />}
            <Badge variant={member.isActive ? "ok" : "muted"}>
              {member.isActive ? "Active" : "Inactive"}
            </Badge>
          </div>
        </div>
      </div>

      {editing ? (
        <form onSubmit={save} className="flex flex-col gap-2">
          <label htmlFor={`staff-phone-${member._id}`} className="text-sm font-semibold text-ds-text">
            Mobile number
          </label>
          <PhoneInput
            id={`staff-phone-${member._id}`}
            value={draft}
            onChange={setDraft}
            disabled={saving}
            autoFocus
          />
          {member.phone && (
            <p className="text-xs text-ds-text3">
              Saving a new number signs {member.name} out on every device straight away.
            </p>
          )}
          {editError && <p className="text-xs text-ds-e700">{editError}</p>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      ) : (
        <div className={cn("flex flex-col gap-2", off && "[&>*]:opacity-60 [&>*:focus-within]:opacity-100")}>
          {member.phone ? (
            <div className={LINE}>
              <Smartphone className={LINE_ICON} />
              <span className="truncate tabular-nums text-ds-text">+91 {formatPhone(member.phone)}</span>
              <button
                type="button"
                onClick={startEdit}
                title="Change phone number"
                aria-label={`Change ${member.name}'s phone number`}
                className={`${ICON_BTN} ml-auto`}
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-ds-w100 py-1 pl-3 pr-1 text-sm leading-[1.4] text-ds-w700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="flex-1">No phone — add one so they can sign in</span>
              <button
                type="button"
                onClick={startEdit}
                aria-label={`Add ${member.name}'s phone number`}
                className="h-10 shrink-0 rounded-full px-4 text-sm font-semibold text-ds-p700 hover:bg-white/70"
              >
                Add
              </button>
            </div>
          )}
          <PinRow member={member} onSavePin={onSavePin} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ds-border pt-3">
        <button
          type="button"
          onClick={() => onRemove(member)}
          disabled={removePending}
          title="Remove staff member"
          aria-label={`Remove ${member.name}`}
          className={`${TEXT_BTN} mr-auto px-3 text-ds-text3 hover:bg-ds-e100 hover:text-ds-e700`}
        >
          <Trash2 />
        </button>
        {!editing && (
          <button
            type="button"
            onClick={startEdit}
            aria-label={`Edit ${member.name}'s phone number`}
            className={`${TEXT_BTN} text-ds-text2 hover:bg-ds-n75 hover:text-ds-text`}
          >
            <Pencil /> Edit
          </button>
        )}
        {member.isActive ? (
          <button
            type="button"
            onClick={() => onToggle(member)}
            disabled={updatePending}
            className={`${TEXT_BTN} text-ds-e700 hover:bg-ds-e100`}
          >
            Deactivate
          </button>
        ) : (
          <Button type="button" variant="outline" onClick={() => onToggle(member)} disabled={updatePending}>
            Activate
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={!!pendingPhone}
        tone="danger"
        title={`Change ${member.name}'s number?`}
        description={`${member.name} will sign in with +91 ${formatPhone(pendingPhone ?? "")} from now on, and is signed out on every device straight away. Signing them out can't be undone.`}
        confirmLabel="Change number"
        pendingLabel="Saving…"
        pending={saving}
        onConfirm={() => commitPhone(pendingPhone)}
        onCancel={() => setPendingPhone(null)}
      />
    </article>
  );
}

// Clipboard writes need a secure context and can be blocked outright; the code is
// still selectable text either way, so a failure just leaves the button idle.
function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* no clipboard permission — the owner can select the text manually */
    }
  };
  return { copied, copy };
}

// Design: the code as a neutral badge; copying stays one tap.
function CopyableCode({ value }) {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={() => copy(value)}
      title="Copy staff code"
      className="inline-flex h-7 items-center gap-1.5 rounded-full bg-ds-n75 px-3 text-[13px] font-semibold text-ds-n600 tabular-nums transition-colors hover:bg-ds-p50 hover:text-ds-p700"
    >
      {value}
      {copied ? (
        <Check className="h-3.5 w-3.5 text-ds-s700" />
      ) : (
        <Copy className="h-3.5 w-3.5 opacity-60" />
      )}
    </button>
  );
}

// Shown once, straight after a staff member is created: how they sign in. Nothing on
// it is secret — the phone itself is the credential.
function SignInHandover({ issued, onDismiss }) {
  const { copied, copy } = useCopy();
  const loginUrl = `${window.location.origin}/staff/login`;
  const message =
    `Hi ${issued.name}, you've been added as ${issued.role === "chef" ? "a chef" : "a waiter"}. ` +
    `Sign in at ${loginUrl} with your number ${formatPhone(issued.phone)} and PIN ${issued.pin}.`;

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-ds-s100 text-ds-s700">
            <Smartphone className="h-5 w-5" />
          </span>
          <div>
            <p className="text-base font-semibold text-ds-text">
              {issued.name} can now sign in
            </p>
            <p className="mt-0.5 text-sm text-ds-text2">
              At /staff/login with +91 {formatPhone(issued.phone)} and PIN{" "}
              <span className="font-mono font-bold text-ds-text">{issued.pin}</span>.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ds-text2 transition-colors hover:bg-ds-n75 hover:text-ds-text"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div>
        <Button type="button" variant="outline" onClick={() => copy(message)}>
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy sign-in instructions"}
        </Button>
      </div>
    </Card>
  );
}
