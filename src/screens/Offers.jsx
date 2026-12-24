// Offers & Coupons (/offers) — Figma node 149:7. Create coupon/automatic offers
// with a full discount configuration, a live coupon preview, and a managed list
// of active/scheduled/expired offers (PRD §17).

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, CalendarDays, Check, Copy, ImagePlus, Pencil, Search, Tag, TicketPercent, Trash2, X,
} from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import {
  useDiscounts,
  useCreateDiscount,
  useUpdateDiscount,
  useDeleteDiscount,
  usePublishDiscount,
} from "@/hooks/owner/useDiscounts";
import { useMenuItems, useCategories } from "@/hooks/owner/useMenuItems";
import ConfirmDialog from "@/components/ConfirmDialog";
import DashboardLayout from "@/components/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { offerStatus } from "@/lib/offerStatus";

const DESCRIPTION_MAX = 300;
// The server's limits (OFFER_LIMITS in controllers/owner/discount.controller.js).
const NAME_MAX = 100;
const CODE_MAX = 30;
const AMOUNT_MAX = 100000;

// Input sanitisers, applied as the owner types so a bad character never lands in state.
// A number of up to 3 digits, decimals allowed (e.g. a percentage: 5, 12.5, 100).
const limitedNumber = (v) => {
  const [whole = "", ...rest] = v.replace(/[^\d.]/g, "").split(".");
  const w = whole.slice(0, 3);
  return rest.length ? `${w}.${rest.join("").slice(0, Math.max(0, 3 - w.length))}` : w;
};
const wholeNumber = (v) => v.replace(/\D/g, "");

// <input type="date"> lets a 5- or 6-digit year through when typed or picked; keep the
// previous value if the new one's year part is longer than 4 digits.
const YEAR_BOUNDS = { min: "1000-01-01", max: "9999-12-31" };
const yearSafe = (next, prev) => (/^\d{5,}-/.test(next) || /^[-+]\d/.test(next) ? prev : next);

const DISCOUNT_TYPES = [
  { value: "percentage",  label: "Percentage" },
  { value: "flat_amount", label: "Flat Amount" },
  { value: "free_item",   label: "Free Item" },
  { value: "tablewise",   label: "Tablewise offer" },
];

const APPLICABLE = [
  { value: "dine_in",  label: "Dine-in" },
  { value: "delivery", label: "Delivery" },
  { value: "both",     label: "Both" },
];

// The API models exactly two states: draft and active.
const STATUS_VARIANT = { active: "ok", draft: "muted", scheduled: "info", expired: "muted" };

// offerStatus lives in lib so the dashboard can use it without loading this screen.
export { offerStatus };

const EMPTY = {
  name: "",
  // `image` is the File waiting to be uploaded; `imageUrl` the Cloudinary URL already
  // stored on the offer. A pending File wins in the preview.
  image: null,
  imageUrl: "",
  type: "coupon",
  code: "",
  description: "",
  discountType: "percentage",
  discountValue: "",
  discountName: "",
  item: "",
  minOrder: "",
  itemApplicability: "entire_menu",
  tableNumbers: "",
  applicableFor: "dine_in",
  validFrom: "",
  validTo: "",
  applicableCategories: [],
  applicableItems: [],
};

// Reads both the form's shape ({ discountType, discountValue }) and a saved offer as the API
// returns it ({ type, percentage, flatAmount }). The Active Offers table passes the latter, which
// this used to ignore — so every published offer read "Tableware" (a misspelt fallback).
function discountLabel(offer) {
  const type = offer.discountType ?? offer.type;
  const value = offer.discountValue ?? (type === "percentage" ? offer.percentage : offer.flatAmount);
  if (type === "percentage")  return `${value}% Off`;
  if (type === "flat_amount") return `₹${value} Off`;
  if (type === "free_item") return offer.freeItemName ? `Free ${offer.freeItemName}` : "Free Item";
  if (type === "tablewise") return `₹${value} Off · Tables`;
  return "—";
}

const FIELD_LABELS = {
  offerName:              "Offer name",
  code:                   "Coupon code",
  description:            "Description",
  percentage:             "Discount (%)",
  flatAmount:             "Discount amount",
  freeItemId:             "Free item",
  applicableTableNumbers: "Table numbers",
  minimumOrderValue:      "Minimum order value",
  startDate:              "Start date",
  endDate:                "End date",
};

// A rejected body comes back as a generic "Invalid discount data" message with the real
// reason in `details.fieldErrors` (zod's flatten). Showing only the message left the
// screen silent while the network tab showed a 400.
function describeApiError(err) {
  const parts = Object.entries(err?.details?.fieldErrors ?? {})
    .filter(([, messages]) => messages?.length)
    .map(([field, messages]) => `${FIELD_LABELS[field] ?? field}: ${messages[0]}`);
  if (parts.length) return parts.join(" · ");

  const formErrors = err?.details?.formErrors;
  if (formErrors?.length) return formErrors[0];
  return err?.message ?? "Something went wrong";
}

// ISO timestamp → the YYYY-MM-DD an <input type="date"> expects, in local time. Slicing
// the ISO string instead lands a day early anywhere ahead of UTC: an offer starting
// midnight IST is stored as 18:30Z the previous day.
function toDateInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// `.of-chip` toggle, used for discount type and applicable-for.
function Chip({ active, onClick, children, className }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "h-10 rounded-xl border px-4 text-sm font-semibold transition-colors active:scale-[.98]",
        active
          ? "border-ds-p500 bg-ds-p500 text-white hover:border-ds-p700 hover:bg-ds-p700"
          : "border-ds-border bg-ds-n0 text-ds-text2 hover:bg-ds-n75 hover:text-ds-text",
        className,
      )}
    >
      {children}
    </button>
  );
}

// `.m-field`: label row (with an optional right-hand hint or counter), the control, help text.
function Field({ label, htmlFor, hint, help, className, children }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      {label || hint ? (
        <div className="flex items-end justify-between gap-2">
          {label ? (
            <Label htmlFor={htmlFor} className="font-semibold leading-[1.3]">{label}</Label>
          ) : <span />}
          {hint ? <span className="text-xs text-ds-text3 tabular-nums">{hint}</span> : null}
        </div>
      ) : null}
      {children}
      {help ? <p className="-mt-1 text-sm text-ds-text3">{help}</p> : null}
    </div>
  );
}

const cardTitle = "text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text";

// "Your offers" row copy: type, applicability and a day-month-year date.
const typeName = (t) => DISCOUNT_TYPES.find((d) => d.value === t)?.label ?? "Offer";
const APPLICABLE_TEXT = { dine_in: "Dine-in", delivery: "Delivery", both: "Dine-in & delivery" };
const dayLabel = (v) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

// The list's underline tabs; "Inactive" is what offerStatus calls expired (Ended).
const LIST_TABS = [
  { value: "all",       label: "All" },
  { value: "active",    label: "Active" },
  { value: "scheduled", label: "Scheduled" },
  { value: "expired",   label: "Inactive" },
];

// The endpoint accepts JPEG/PNG/WebP up to 2MB (middleware/upload.js on the server).
// Checking here too turns a rejected 400 into an inline message before the round trip.
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function imageProblem(file) {
  if (!IMAGE_TYPES.includes(file.type)) return "Offer image must be a PNG, JPG or WebP";
  if (file.size > MAX_IMAGE_BYTES) return "Offer image must be under 2MB";
  return "";
}

// Blob URL for a freshly picked File, revoked when it is replaced or the screen unmounts.
function useObjectUrl(file) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) {
      setUrl("");
      return undefined;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

// Click-or-drop picker for the offer artwork. `preview` is whatever should be shown right
// now — the pending file's blob URL, or the stored Cloudinary URL.
function ImageDropzone({ preview, hasFile, onSelect, onClear, onError }) {
  const [dragging, setDragging] = useState(false);

  function accept(file) {
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) {
      onError(problem);
      return;
    }
    onError("");
    onSelect(file);
  }

  if (preview) {
    return (
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-ds-n75">
        <img src={preview} alt="Offer artwork" className="h-full w-full object-cover" />
        <div className="absolute right-3 top-3 flex gap-2">
          <label className="inline-flex h-8 cursor-pointer items-center rounded-full bg-ds-n0/90 px-3 text-xs font-semibold text-ds-text shadow-e1 transition-colors focus-within:ring-2 focus-within:ring-ds-p500 hover:bg-ds-n0 hover:text-ds-p700">
            Replace
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                accept(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {hasFile ? (
            <button
              type="button"
              onClick={() => { onError(""); onClear(); }}
              className="grid h-8 w-8 place-items-center rounded-full bg-ds-n0/90 text-ds-text shadow-e1 transition-colors hover:bg-ds-e100 hover:text-ds-e700"
              aria-label="Remove image"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        accept(e.dataTransfer.files?.[0]);
      }}
      className={cn(
        "flex h-[120px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl px-4 text-center text-ds-text transition-colors focus-within:border-ds-p500 hover:border-ds-p400 hover:bg-ds-p50",
        dragging ? "border-2 border-solid border-ds-p400 bg-ds-p50" : "border border-dashed border-ds-border bg-ds-n25",
      )}
    >
      <ImagePlus className="h-5 w-5" />
      <span className="text-base font-medium leading-normal text-ds-text2">Click to upload or drag and drop</span>
      <span className="text-sm leading-snug text-ds-text3">PNG, JPG up to 2MB · 16:9, 1200 × 675 px works best</span>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(e) => {
          accept(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </label>
  );
}

function RupeeInput({ id, value, onChange, placeholder }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-base text-ds-text2">
        ₹
      </span>
      <Input
        id={id}
        inputMode="numeric"
        maxLength={9}
        value={value}
        onChange={(e) => {
          e.target.value = wholeNumber(e.target.value);
          onChange(e);
        }}
        placeholder={placeholder}
        className="pl-7 tabular-nums owner:pl-10"
      />
    </div>
  );
}

// A scrollable multi-select list: the "menu card" for picking categories or items.
function CheckList({ options, selected, onChange, searchable = false, empty }) {
  const [q, setQ] = useState("");
  const shown = options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div className="space-y-2 rounded-2xl border border-ds-border bg-ds-n0 p-3">
      {searchable && (
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items..." />
      )}
      <div className="max-h-56 space-y-0.5 overflow-y-auto">
        {options.length === 0 ? (
          <p className="py-3 text-center text-sm text-ds-text3">{empty}</p>
        ) : shown.length === 0 ? (
          <p className="py-3 text-center text-sm text-ds-text3">No matches.</p>
        ) : (
          shown.map((o) => (
            <label
              key={o.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-ds-text transition-colors hover:bg-ds-n75",
                selected.includes(o.id) && "bg-ds-p50",
              )}
            >
              <input
                type="checkbox"
                checked={selected.includes(o.id)}
                onChange={() => toggle(o.id)}
                className="h-4 w-4 accent-[var(--primary-500)]"
              />
              <span className="flex-1 truncate">{o.label}</span>
              {o.hint ? <span className="text-xs text-ds-text3">{o.hint}</span> : null}
            </label>
          ))
        )}
      </div>
      <p className="text-xs text-ds-text3">{selected.length} selected</p>
    </div>
  );
}

export default function Offers() {
  const { restaurantId } = useOwnerAuth();
  const { data: offers = [], isLoading } = useDiscounts(restaurantId);
  const { data: menuItems = [] }         = useMenuItems(restaurantId);
  const { data: categories = [] }        = useCategories(restaurantId);
  const items = menuItems;

  const createMutation  = useCreateDiscount(restaurantId);
  const updateMutation  = useUpdateDiscount(restaurantId);
  const deleteMutation  = useDeleteDiscount(restaurantId);
  const publishMutation = usePublishDiscount(restaurantId);

  const [form, setForm]               = useState(EMPTY);
  const [search, setSearch]           = useState("");
  const [tab, setTab]                 = useState("all");
  const [error, setError]             = useState("");
  const [editingOffer, setEditingOffer] = useState(null);
  const [editForm, setEditForm]       = useState(null);
  // Deleting an offer and putting one live wait on a confirm:
  // { kind: "delete", id, name, isDraft } | { kind: "publishDraft", draft } | { kind: "publishNew", name }
  const [confirm, setConfirm]         = useState(null);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  // "Coupon code copied" popup, auto-dismissed.
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef();
  useEffect(() => () => clearTimeout(copyTimer.current), []);

  async function copyCode() {
    const code = form.code.trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Clipboard API is unavailable on insecure origins or when permission is denied.
      const ta = document.createElement("textarea");
      ta.value = code;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      if (!ok) { setError("Couldn't copy the coupon code"); return; }
    }
    setCopied(true);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 2000);
  }

  // Blob previews for the pending files, created once here and shared with the dropzone
  // and the live preview so a File is never turned into two object URLs.
  const formImagePreview = useObjectUrl(form.image);
  const editImagePreview = useObjectUrl(editForm?.image ?? null);

  // The form already speaks the API's vocabulary, so this is a straight map
  // onto the discriminated-union body documented for POST /discounts.
  function toPayload(f) {
    const payload = {
      offerName:          f.name,
      type:               f.discountType,
      code:               f.code.trim() || undefined,
      // Sent (and stored) now — it used to be typed, previewed and silently dropped.
      description:        f.description.trim(),
      applicableTo:       f.applicableFor,
      minimumOrderValue:  f.minOrder ? Number(f.minOrder) : 0,
      // Both dates arrive from <input type="date"> as bare YYYY-MM-DD, i.e. midnight. Sent
      // as-is the offer expired the instant its last day began, and a single-day offer was
      // rejected outright — the server requires endDate > startDate.
      startDate:          new Date(`${f.validFrom}T00:00:00`).toISOString(),
      endDate:            new Date(`${f.validTo}T23:59:59.999`).toISOString(),
    };

    if (payload.type === "percentage")  payload.percentage  = Number(f.discountValue);
    if (payload.type === "flat_amount") {
      payload.flatAmount = Number(f.discountValue);
      if (f.itemApplicability === "categories") payload.applicableCategories = f.applicableCategories;
      if (f.itemApplicability === "specific_items") payload.applicableItems = f.applicableItems;
    }
    if (payload.type === "free_item")   payload.freeItemId  = f.item;
    if (payload.type === "tablewise") {
      payload.flatAmount = Number(f.discountValue);
      payload.applicableTableNumbers = f.tableNumbers
        ? f.tableNumbers.split(",").map((s) => s.trim()).filter(Boolean)
        : [];
    }
    return payload;
  }

  // The endpoint takes multipart/form-data when artwork rides along, so the payload is
  // flattened: arrays go over JSON-encoded (the server parses them back) and the file is
  // appended as the `image` part. Without a file it stays a plain JSON body.
  function toBody(f) {
    const payload = toPayload(f);
    if (!(f.image instanceof File)) return payload;

    const fd = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      if (value === undefined || value === null) continue;
      if (typeof value === "object") fd.append(key, JSON.stringify(value));
      else fd.append(key, String(value));
    }
    fd.append("image", f.image);
    return fd;
  }

  // Drafts live on the server: POST /discounts always creates status "draft",
  // and PATCH …/publish promotes it to "active".
  const drafts = useMemo(() => offers.filter((o) => o.status === "draft"), [offers]);

  // Mirrors the server's schema (controllers/owner/discount.controller.js) so an
  // incomplete form is answered here instead of coming back as a bare 400.
  function validate(f) {
    if (!f.name.trim()) return "Add an offer name";
    if (f.name.trim().length > NAME_MAX) return `Offer name must be at most ${NAME_MAX} characters`;
    if (f.type === "coupon" && !f.code.trim()) return "Add a coupon code";
    if (f.type === "coupon" && !/^[A-Za-z0-9_-]+$/.test(f.code.trim()))
      return "Coupon codes use only letters, numbers, - and _";
    if (f.type === "coupon" && f.code.trim().length > CODE_MAX)
      return `Coupon code must be at most ${CODE_MAX} characters`;

    const raw = String(f.discountValue ?? "").trim();
    const value = Number(raw);
    if (f.discountType === "percentage") {
      if (!raw) return "Enter a discount percentage";
      if (!Number.isFinite(value) || value < 1 || value > 100)
        return "Discount must be between 1% and 100%";
    }
    if (f.discountType === "flat_amount" || f.discountType === "tablewise") {
      if (!raw) return "Enter a discount amount";
      if (!Number.isFinite(value) || value <= 0) return "Discount amount must be more than ₹0";
      if (value > AMOUNT_MAX) return `Discount amount can be at most ₹${AMOUNT_MAX.toLocaleString("en-IN")}`;
    }
    if (f.minOrder && Number(f.minOrder) > AMOUNT_MAX)
      return `Minimum order value can be at most ₹${AMOUNT_MAX.toLocaleString("en-IN")}`;
    if (f.discountType === "flat_amount" && f.itemApplicability === "categories" && !f.applicableCategories.length)
      return "Pick at least one category";
    if (f.discountType === "flat_amount" && f.itemApplicability === "specific_items" && !f.applicableItems.length)
      return "Pick at least one item";
    if (f.description.length > DESCRIPTION_MAX)
      return `Description must be at most ${DESCRIPTION_MAX} characters`;
    if (f.discountType === "free_item" && !f.item) return "Pick the free item";
    if (f.discountType === "tablewise" && !f.tableNumbers.trim())
      return "List at least one table number";

    if (!f.validFrom || !f.validTo) return "Start date and end date are required";
    if (f.validTo < f.validFrom) return "End date cannot be before the start date";
    return "";
  }

  async function saveDraft() {
    const problem = validate(form);
    if (problem) { setError(problem); return; }
    setError("");
    try {
      await createMutation.mutateAsync(toBody(form));
      setForm(EMPTY);
    } catch (err) {
      setError(describeApiError(err));
    }
  }

  // Load a server draft back into the composer for editing.
  function loadDraft(draft) {
    setEditingOffer(draft);
    setEditForm(fromOffer(draft));
  }

  async function publishDraft(draft) {
    setError("");
    try {
      await publishMutation.mutateAsync(draft._id);
    } catch (err) {
      setError(describeApiError(err));
    } finally {
      setConfirm(null);
    }
  }

  // Validates, then asks before anything goes live.
  function requestPublish() {
    const problem = validate(form);
    if (problem) { setError(problem); return; }
    setError("");
    setConfirm({ kind: "publishNew", name: form.name.trim() });
  }

  // Create then immediately publish, so "Publish" goes live in one action.
  async function publish() {
    setError("");
    try {
      const res = await createMutation.mutateAsync(toBody(form));
      const created = res.data?.data?.discount;
      if (created?._id) await publishMutation.mutateAsync(created._id);
      setForm(EMPTY);
    } catch (err) {
      setError(describeApiError(err));
    } finally {
      setConfirm(null);
    }
  }

  // Server discount → composer form shape.
  function fromOffer(offer) {
    return {
      ...EMPTY,
      name:          offer.offerName ?? "",
      code:          offer.code ?? "",
      description:   offer.description ?? "",
      imageUrl:      offer.image ?? "",
      type:          offer.code ? "coupon" : "auto",
      discountType:  offer.type ?? "percentage",
      discountValue: String(offer.percentage ?? offer.flatAmount ?? ""),
      item:          offer.freeItemId ?? "",
      minOrder:      offer.minimumOrderValue ? String(offer.minimumOrderValue) : "",
      applicableFor: offer.applicableTo ?? "both",
      tableNumbers:  (offer.applicableTableNumbers ?? []).join(", "),
      applicableCategories: offer.applicableCategories ?? [],
      applicableItems:      offer.applicableItems ?? [],
      itemApplicability:
        offer.applicableItems?.length ? "specific_items"
        : offer.applicableCategories?.length ? "categories"
        : "entire_menu",
      validFrom:     toDateInput(offer.startDate),
      validTo:       toDateInput(offer.endDate),
    };
  }

  function startEdit(offer) {
    setEditForm(fromOffer(offer));
    setEditingOffer(offer);
  }

  function cancelEdit() {
    setEditingOffer(null);
    setEditForm(null);
  }

  async function saveEdit() {
    const problem = validate(editForm);
    if (problem) { setError(problem); return; }
    setError("");
    try {
      await updateMutation.mutateAsync({ dId: editingOffer._id, body: toBody(editForm) });
      cancelEdit();
    } catch (err) {
      setError(describeApiError(err));
    }
  }

  // Drafts and live offers alike; leaves the edit view if that's where it was deleted from.
  async function deleteOffer(id) {
    setError("");
    try {
      await deleteMutation.mutateAsync(id);
      if (editingOffer && (editingOffer._id ?? editingOffer.id) === id) cancelEdit();
    } catch (err) {
      setError(describeApiError(err));
    } finally {
      setConfirm(null);
    }
  }

  function requestDelete(offer) {
    setConfirm({
      kind: "delete",
      id: offer._id ?? offer.id,
      name: offer.offerName || "this offer",
      isDraft: offer.status === "draft",
    });
  }

  const confirmDialog = (
    <ConfirmDialog
      open={!!confirm}
      tone={confirm?.kind === "delete" ? "danger" : "default"}
      title={
        confirm?.kind === "delete"
          ? `Delete "${confirm.name}"?`
          : `Publish "${confirm?.kind === "publishDraft" ? confirm.draft.offerName || "this offer" : confirm?.name}"?`
      }
      description={
        confirm?.kind === "delete"
          ? confirm.isDraft
            ? "This draft will be deleted. It can't be undone."
            : "Customers will no longer be able to use this offer. It's deleted for good — this can't be undone."
          : "It goes live for customers from its start date and lowers what they pay on matching orders. Discounts already given can't be taken back — delete the offer to stop it."
      }
      confirmLabel={confirm?.kind === "delete" ? "Delete offer" : "Publish offer"}
      pendingLabel={confirm?.kind === "delete" ? "Deleting…" : "Publishing…"}
      pending={
        confirm?.kind === "delete"
          ? deleteMutation.isPending
          : createMutation.isPending || publishMutation.isPending
      }
      onConfirm={() => {
        if (confirm?.kind === "delete") deleteOffer(confirm.id);
        else if (confirm?.kind === "publishDraft") publishDraft(confirm.draft);
        else publish();
      }}
      onCancel={() => setConfirm(null)}
    />
  );

  const saving = createMutation.isPending || updateMutation.isPending;

  // The drafts panel already lists drafts — this list shows published offers, filtered by
  // the status tab and the search box.
  const published = useMemo(() => offers.filter((o) => o.status !== "draft"), [offers]);
  const tabCounts = useMemo(() => {
    const counts = { all: published.length, active: 0, scheduled: 0, expired: 0 };
    for (const o of published) counts[offerStatus(o).key] = (counts[offerStatus(o).key] ?? 0) + 1;
    return counts;
  }, [published]);
  const visible = useMemo(
    () =>
      published.filter(
        (o) =>
          (tab === "all" || offerStatus(o).key === tab) &&
          (o.offerName ?? "").toLowerCase().includes(search.toLowerCase()),
      ),
    [published, search, tab],
  );

  if (isLoading) {
    return (
      <DashboardLayout>
        <p className="text-sm text-ds-text3">Loading offers…</p>
      </DashboardLayout>
    );
  }

  const errorBanner = error ? (
    <p role="alert" className="rounded-2xl bg-ds-e100 px-4 py-3 text-sm font-medium text-ds-e700">
      {error}
    </p>
  ) : null;

  /* ── Edit view ── */
  if (editingOffer && editForm) {
    const setEF = (patch) => setEditForm((f) => ({ ...f, ...patch }));
    return (
      <DashboardLayout>
        <button
          type="button"
          onClick={cancelEdit}
          className="flex w-fit items-center gap-1.5 text-sm font-semibold text-ds-p700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Program Overview
        </button>

        {errorBanner}

        <Card className="flex max-w-[760px] flex-col gap-4 p-6">
          <div className="flex flex-col gap-1">
            <h2 className={cardTitle}>Edit coupons and offers</h2>
            <p className="text-sm text-ds-text3">
              Configure rewards and visit requirements for this specific milestone.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Offer Name" htmlFor="offer-offer-name" className="col-span-full">
              <Input id="offer-offer-name"
                value={editForm.name}
                onChange={(e) => setEF({ name: e.target.value })}
                placeholder="Welcome Drink"
              />
            </Field>

            <Field label="Reward Type" htmlFor="offer-reward-type">
              <Select value={editForm.discountType} onValueChange={(v) => setEF({ discountType: v })}>
                <SelectTrigger id="offer-reward-type" className="focus:ring-0 focus:ring-offset-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DISCOUNT_TYPES.map((d) => (
                    <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Minimum Order Value" htmlFor="offer2-minimum-order-value" hint="Optional">
              <RupeeInput id="offer2-minimum-order-value"
                value={editForm.minOrder}
                onChange={(e) => setEF({ minOrder: e.target.value })}
                placeholder="300"
              />
            </Field>

            <Field label="Start Date" htmlFor="offer-start-date">
              <Input id="offer-start-date"
                type="date"
                value={editForm.validFrom}
                {...YEAR_BOUNDS}
                onChange={(e) => setEF({ validFrom: yearSafe(e.target.value, editForm.validFrom) })}
              />
            </Field>

            <Field label="End Date" htmlFor="offer-end-date">
              <Input id="offer-end-date"
                type="date"
                value={editForm.validTo}
                {...YEAR_BOUNDS}
                onChange={(e) => setEF({ validTo: yearSafe(e.target.value, editForm.validTo) })}
              />
            </Field>

            <Field label="Offer Image" hint="Optional" className="col-span-full">
              <ImageDropzone
                preview={editImagePreview || editForm.imageUrl}
                hasFile={!!editForm.image}
                onSelect={(file) => setEF({ image: file })}
                onClear={() => setEF({ image: null })}
                onError={setError}
              />
            </Field>

            <Field
              label="Description"
              htmlFor="offer-description"
              hint={`${editForm.description.length}/${DESCRIPTION_MAX}`}
              className="col-span-full"
            >
              <Textarea id="offer-description"
                value={editForm.description}
                onChange={(e) => setEF({ description: e.target.value.slice(0, DESCRIPTION_MAX) })}
                maxLength={DESCRIPTION_MAX}
                rows={4}
                placeholder="Describe the offer for your customers…"
              />
            </Field>
          </div>

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ds-n200 pt-4">
            <Button
              variant="ghost"
              onClick={() => requestDelete(editingOffer)}
              className="text-ds-e700 owner:text-ds-e700 hover:bg-ds-e100 owner:hover:bg-ds-e100 owner:hover:text-ds-e700"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
            <div className="flex gap-3">
              <Button variant="secondary" onClick={cancelEdit}>
                Cancel
              </Button>
              <Button onClick={saveEdit} disabled={saving}>
                {saving ? "Saving…" : "Save Changes"}
              </Button>
            </div>
          </div>
        </Card>
        {confirmDialog}
      </DashboardLayout>
    );
  }

  const previewImage = formImagePreview || form.imageUrl;
  const hasDiscount = form.discountType === "free_item" || !!form.discountValue;
  const previewSummary = [
    typeName(form.discountType),
    APPLICABLE.find((a) => a.value === form.applicableFor)?.label,
    form.validFrom ? `From ${dayLabel(`${form.validFrom}T00:00:00`)}` : null,
    form.validTo ? `To ${dayLabel(`${form.validTo}T00:00:00`)}` : null,
  ].filter(Boolean).join(" · ");

  return (
    <DashboardLayout>
      <p className="-mt-2 text-sm text-ds-text2">
        Create promotions, reward loyal customers, and increase repeat purchases.
      </p>

      {errorBanner}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        {/* Builder */}
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="flex flex-col gap-4 p-6">
            <h2 className={cardTitle}>Create offer / coupon</h2>

            <Field label="Offer type">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { value: "coupon", title: "Coupon", note: "Requires code at checkout" },
                  { value: "automatic", title: "Automatic", note: "Applies to all eligible orders" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={form.type === opt.value}
                    onClick={() => set({ type: opt.value })}
                    className={cn(
                      "rounded-2xl border p-3 text-left transition-colors active:scale-[.98]",
                      form.type === opt.value
                        ? "border-ds-p500 bg-ds-p50"
                        : "border-ds-border bg-ds-n0 hover:bg-ds-n75",
                    )}
                  >
                    <p className={cn("text-sm font-semibold", form.type === opt.value ? "text-ds-p700" : "text-ds-text")}>
                      {opt.title}
                    </p>
                    <p className="text-xs text-ds-text3">{opt.note}</p>
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Offer name" htmlFor="offer-offer-name-2" hint={`${form.name.length}/${NAME_MAX}`}>
              <Input id="offer-offer-name-2"
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
                placeholder="e.g. Weekend Mandi Feast"
              />
            </Field>

            {form.type === "coupon" ? (
              <Field label="Coupon code" htmlFor="offer-coupon-code" help="Letters, numbers, - and _ only">
                <div className="relative">
                  <Input id="offer-coupon-code"
                    value={form.code}
                    onChange={(e) => set({ code: e.target.value.toUpperCase() })}
                    placeholder="e.g. MANDI20"
                    className="pr-10 font-medium owner:pr-14"
                  />
                  <button
                    type="button"
                    onClick={copyCode}
                    disabled={!form.code.trim()}
                    aria-label="Copy coupon code"
                    className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-ds-n500 transition-colors hover:bg-ds-p50 hover:text-ds-p700 active:scale-[.94] disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
              </Field>
            ) : null}

            <Field label="Offer image" hint="Optional">
              <ImageDropzone
                preview={previewImage}
                hasFile={!!form.image}
                onSelect={(file) => set({ image: file })}
                onClear={() => set({ image: null })}
                onError={setError}
              />
            </Field>

            <Field
              label="Description"
              htmlFor="offer-description-2"
              hint={`${form.description.length}/${DESCRIPTION_MAX}`}
            >
              <Textarea id="offer-description-2"
                value={form.description}
                onChange={(e) => set({ description: e.target.value.slice(0, DESCRIPTION_MAX) })}
                maxLength={DESCRIPTION_MAX}
                className="h-[88px] resize-none"
                placeholder="e.g. 20% off any mandi platter on Saturdays and Sundays."
              />
            </Field>
          </Card>

          <Card className="flex flex-col gap-4 p-6">
            <h2 className={cardTitle}>Discount configuration</h2>

            <Field label="Discount type">
              <div className="flex flex-wrap gap-2">
                {DISCOUNT_TYPES.map((d) => (
                  <Chip key={d.value} active={form.discountType === d.value} onClick={() => set({ discountType: d.value })}>
                    {d.label}
                  </Chip>
                ))}
              </div>
            </Field>

            {/* Percentage */}
            {form.discountType === "percentage" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Discount (%)" htmlFor="offer-discount">
                  <div className="relative">
                    <Input id="offer-discount"
                      inputMode="decimal"
                      maxLength={7}
                      value={form.discountValue}
                      onChange={(e) => set({ discountValue: limitedNumber(e.target.value) })}
                      placeholder="e.g. 20"
                      className="pr-10 tabular-nums owner:pr-10"
                    />
                    <span className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-base text-ds-text2">%</span>
                  </div>
                </Field>
                <Field label="Minimum order value" htmlFor="offer2-minimum-order-value-2" hint="Optional">
                  <RupeeInput id="offer2-minimum-order-value-2"
                    value={form.minOrder}
                    onChange={(e) => set({ minOrder: e.target.value })}
                    placeholder="e.g. 300"
                  />
                </Field>
              </div>
            )}

            {/* Flat Amount */}
            {form.discountType === "flat_amount" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Offer Name" htmlFor="offer-offer-name-3">
                  <Input id="offer-offer-name-3"
                    value={form.discountName}
                    onChange={(e) => set({ discountName: e.target.value })}
                    placeholder="₹ 100 OFF Weekend Deal"
                  />
                </Field>
                <Field label="Discount amount" htmlFor="offer2-discount-amount">
                  <RupeeInput id="offer2-discount-amount"
                    value={form.discountValue}
                    onChange={(e) => set({ discountValue: e.target.value })}
                    placeholder="e.g. 100"
                  />
                </Field>
                <Field label="Item applicability" htmlFor="offer-item-applicability" className="col-span-full">
                  <Select
                    value={form.itemApplicability}
                    onValueChange={(v) => set({ itemApplicability: v })}
                  >
                    <SelectTrigger id="offer-item-applicability" className="focus:ring-0 focus:ring-offset-0">
                      <SelectValue placeholder="Select applicability" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="entire_menu">Entire Menu</SelectItem>
                      <SelectItem value="categories">Categories</SelectItem>
                      <SelectItem value="specific_items">Specific Items</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                {form.itemApplicability === "categories" && (
                  <Field label="Select categories" className="col-span-full">
                    <CheckList
                      options={categories.map((c) => ({ id: c._id, label: c.name }))}
                      selected={form.applicableCategories}
                      onChange={(ids) => set({ applicableCategories: ids })}
                      empty="You haven't created any categories yet."
                    />
                  </Field>
                )}
                {form.itemApplicability === "specific_items" && (
                  <Field label="Select items" className="col-span-full">
                    <CheckList
                      searchable
                      options={items.map((i) => ({
                        id: i._id,
                        label: i.name,
                        hint: categories.find((c) => c._id === i.categoryId)?.name,
                      }))}
                      selected={form.applicableItems}
                      onChange={(ids) => set({ applicableItems: ids })}
                      empty="No menu items yet."
                    />
                  </Field>
                )}
              </div>
            )}

            {/* Free Item */}
            {form.discountType === "free_item" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Select item" htmlFor="offer-select-item">
                  <Input id="offer-select-item"
                    value={form.item}
                    onChange={(e) => set({ item: e.target.value })}
                    placeholder="Gourmet Sundae"
                  />
                </Field>
                <Field label="Minimum order value" htmlFor="offer2-minimum-order-value-3" hint="Optional">
                  <RupeeInput id="offer2-minimum-order-value-3"
                    value={form.minOrder}
                    onChange={(e) => set({ minOrder: e.target.value })}
                    placeholder="e.g. 30"
                  />
                </Field>
              </div>
            )}

            {/* Tablewise offer */}
            {form.discountType === "tablewise" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Offer Name" htmlFor="offer-offer-name-4">
                  <Input id="offer-offer-name-4"
                    value={form.discountName}
                    onChange={(e) => set({ discountName: e.target.value })}
                    placeholder="₹ 100 OFF Weekend Deal"
                  />
                </Field>
                <Field label="Discount amount" htmlFor="offer2-discount-amount-2">
                  <RupeeInput id="offer2-discount-amount-2"
                    value={form.discountValue}
                    onChange={(e) => set({ discountValue: e.target.value })}
                    placeholder="e.g. 100"
                  />
                </Field>
                <Field label="Table number(s)" htmlFor="offer-table-number-s" className="col-span-full">
                  <Input id="offer-table-number-s"
                    value={form.tableNumbers}
                    onChange={(e) => set({ tableNumbers: e.target.value })}
                    placeholder="EX: 4, 5, 6, 7"
                  />
                </Field>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold leading-[1.3] text-ds-text">Validity</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="From" htmlFor="offer-start-date-2">
                  <Input id="offer-start-date-2"
                    type="date"
                    value={form.validFrom}
                    {...YEAR_BOUNDS}
                    onChange={(e) => set({ validFrom: yearSafe(e.target.value, form.validFrom) })}
                  />
                </Field>
                <Field label="To" htmlFor="offer-end-date-2">
                  <Input id="offer-end-date-2"
                    type="date"
                    value={form.validTo}
                    {...YEAR_BOUNDS}
                    onChange={(e) => set({ validTo: yearSafe(e.target.value, form.validTo) })}
                  />
                </Field>
              </div>
            </div>

            <Field label="Applicable for">
              <div className="flex flex-wrap gap-2">
                {APPLICABLE.map((a) => (
                  <Chip key={a.value} active={form.applicableFor === a.value} onClick={() => set({ applicableFor: a.value })}>
                    {a.label}
                  </Chip>
                ))}
              </div>
            </Field>

            <div className="flex flex-wrap items-center gap-3 border-t border-ds-n200 pt-4">
              <Button size="lg" onClick={requestPublish} disabled={saving}>
                <Check className="h-4 w-4" />
                {saving ? "Publishing…" : "Publish Offer"}
              </Button>
              <Button variant="outline" onClick={saveDraft}>
                Save draft
              </Button>
              <Button variant="ghost" onClick={() => setForm(EMPTY)}>
                Cancel
              </Button>
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {/* Live preview */}
          <Card className="flex flex-col gap-4 p-6">
            <h2 className={cardTitle}>Live preview</h2>

            <div className="overflow-hidden rounded-2xl border border-ds-p700 bg-ds-n0">
              <div className="grid aspect-video place-items-center overflow-hidden bg-ds-p700 text-ds-n0">
                {previewImage ? (
                  <img src={previewImage} alt="Offer artwork" className="h-full w-full object-cover" />
                ) : (
                  <ImagePlus className="h-7 w-7" />
                )}
              </div>
              <div className="flex flex-col gap-2 p-4">
                <p className={cn(
                  "break-words text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-p700",
                  !form.name && "opacity-70",
                )}>
                  {form.name || "Your offer title"}
                </p>
                <p className="text-base font-semibold leading-normal text-ds-text">
                  {hasDiscount
                    ? discountLabel({ discountType: form.discountType, discountValue: form.discountValue })
                    : "Set a discount to see it here"}
                </p>
                <p className={cn("break-words text-base leading-normal text-ds-text2", !form.description && "opacity-70")}>
                  {form.description || "Offer description appears here for customers."}
                </p>
                <div className="h-px bg-ds-n200" />
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-sm font-semibold tracking-[0.02em] text-ds-p700">
                    <Tag className="h-4 w-4" />
                    {form.type === "coupon" ? form.code || "CODE" : "AUTO-APPLIED"}
                  </span>
                  {form.minOrder ? (
                    <span className="text-xs text-ds-text3">Min. order ₹{form.minOrder}</span>
                  ) : null}
                </div>
              </div>
            </div>
            <p className="text-center text-sm leading-snug text-ds-text3">{previewSummary}</p>

            {/* Saved drafts */}
            {drafts.length > 0 ? (
              <div className="flex flex-col gap-2 rounded-xl bg-ds-n25 p-3">
                <span className="text-xs font-medium text-ds-text3">Saved drafts ({drafts.length})</span>
                <div className="flex flex-wrap gap-2">
                  {drafts.map((draft) => (
                    <div
                      key={draft._id}
                      className="inline-flex h-10 max-w-full items-center rounded-full border border-ds-border bg-ds-n0 transition-colors hover:border-ds-p400"
                    >
                      <button
                        type="button"
                        onClick={() => loadDraft(draft)}
                        title={`Edit draft · ${discountLabel({
                          discountType: draft.type,
                          discountValue: draft.percentage ?? draft.flatAmount ?? 0,
                        })}`}
                        className="h-full min-w-0 truncate rounded-l-full pl-4 pr-2 text-sm font-semibold text-ds-text hover:text-ds-p700"
                      >
                        {draft.offerName}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirm({ kind: "publishDraft", draft })}
                        disabled={saving}
                        className="h-8 shrink-0 rounded-full px-2 text-xs font-semibold text-ds-p700 transition-colors hover:bg-ds-p50 disabled:opacity-50"
                      >
                        Publish
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDelete(draft)}
                        aria-label="Delete"
                        className="mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-ds-text2 transition-colors hover:bg-ds-e100 hover:text-ds-e700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="rounded-xl bg-ds-n25 p-3 text-center text-sm text-ds-text3">
                Saved drafts will appear here
              </p>
            )}
          </Card>

          {/* Your offers */}
          <Card className="flex flex-col gap-4 p-6">
            <div className="flex flex-col gap-1">
              <h2 className={cardTitle}>Your offers</h2>
              <p className="text-sm text-ds-text3">Manage and track your ongoing restaurant promotions.</p>
            </div>

            <div className="flex gap-6 overflow-x-auto border-b border-ds-border" role="group" aria-label="Filter offers">
              {LIST_TABS.map((t) => {
                const on = tab === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setTab(t.value)}
                    className={cn(
                      "relative flex h-11 shrink-0 items-center gap-2 whitespace-nowrap text-base transition-colors",
                      on ? "font-semibold text-ds-text" : "text-ds-text2 hover:text-ds-text",
                    )}
                  >
                    {t.label}
                    <span className={cn(
                      "grid h-[22px] min-w-[22px] place-items-center rounded-full px-1.5 text-xs font-medium tabular-nums",
                      on ? "bg-ds-p50 text-ds-p700" : "bg-ds-n75 text-ds-text2",
                    )}>
                      {tabCounts[t.value]}
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-x-0 -bottom-px h-0.5 rounded-sm bg-ds-p500 transition-transform",
                        on ? "scale-x-100" : "scale-x-0",
                      )}
                    />
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ds-text2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search offers..."
                aria-label="Search offers"
                className="pl-12 owner:h-12 owner:bg-ds-n0 owner:pl-[52px] owner:text-base"
              />
            </div>

            {visible.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
                <div className="mb-1.5 grid h-[72px] w-[72px] place-items-center rounded-2xl bg-ds-p50 text-ds-p700 opacity-50">
                  <TicketPercent className="h-8 w-8" />
                </div>
                <p className="text-sm text-ds-text3">No offers found.</p>
              </div>
            ) : (
              <ul className="-mt-1 flex flex-col">
                {visible.map((offer) => {
                  const status = offerStatus(offer);
                  return (
                    <li
                      key={offer._id ?? offer.id}
                      className="flex flex-wrap items-center gap-3 border-b border-ds-n200 p-1 transition-colors hover:bg-ds-n25"
                    >
                      <div className="flex min-w-[200px] flex-1 flex-col gap-1.5 py-2.5 pl-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-base font-medium leading-normal text-ds-text">{offer.offerName}</span>
                          {offer.code ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-ds-p200 bg-ds-n50 py-[3px] pl-1.5 pr-2 text-xs font-medium leading-snug text-ds-p700">
                              <Tag className="h-3.5 w-3.5" />
                              {offer.code}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm leading-snug text-ds-text2">
                          {[typeName(offer.type), discountLabel(offer), APPLICABLE_TEXT[offer.applicableTo]]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {offer.startDate || offer.endDate ? (
                          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm leading-snug text-ds-text">
                            <CalendarDays className="h-3.5 w-3.5 text-ds-text3" />
                            <span className="text-ds-text3">From</span>
                            <span className="font-medium">{dayLabel(offer.startDate) || "—"}</span>
                            <span className="text-ds-text3">· To</span>
                            <span className="font-medium">{dayLabel(offer.endDate) || "—"}</span>
                          </p>
                        ) : null}
                      </div>
                      <div className="ml-auto flex shrink-0 items-center gap-3">
                        <Badge variant={STATUS_VARIANT[status.key] ?? "muted"}>{status.label}</Badge>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(offer)}
                            aria-label="Edit"
                            className="grid h-8 w-8 place-items-center rounded-lg border border-ds-n200 text-ds-text transition-colors hover:border-ds-p200 hover:bg-ds-p50 hover:text-ds-p700 active:scale-[.94]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDelete(offer)}
                            aria-label={`Delete ${offer.offerName ?? "offer"}`}
                            className="grid h-8 w-8 place-items-center rounded-lg border border-ds-n200 text-ds-e700 transition-colors hover:border-ds-e100 hover:bg-ds-e100 active:scale-[.94]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {copied && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ds-n900 px-4 py-2 text-sm font-medium text-ds-n0 shadow-e3"
        >
          <Check className="h-4 w-4" /> Coupon code copied
        </div>
      )}
      {confirmDialog}
    </DashboardLayout>
  );
}
