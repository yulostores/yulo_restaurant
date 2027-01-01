import { useMemo, useState } from "react";
import { FileSpreadsheet, ImageIcon, Pencil, Plus, Search, UtensilsCrossed, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { useCategories, useMenuItems, useToggleMenuItem, useUpdateCategory } from "@/hooks/owner/useMenuItems";
import { errorMessage, isNotApprovedError } from "@/lib/errors";
import DashboardLayout from "@/components/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { isSoldByWeight, weightLabel } from "@/lib/weight";

// The menu routes sit behind requireRestaurantApproved, so an unapproved
// restaurant gets a 403 rather than an empty menu. Say why, in the owner's
// terms, instead of surfacing a bare failure.
const STATUS_NOTICE = {
  pending:   "Your restaurant is still under review. Your menu unlocks as soon as admin approves it.",
  rejected:  "Your restaurant wasn't approved, so the menu is locked. Update your store details and resubmit for review.",
  suspended: "This restaurant is suspended. The menu is locked until it's reactivated.",
  expired:   "This restaurant's listing has expired. Renew it to manage your menu again.",
};

const STATUS_FILTERS = [
  { value: "all",         label: "All" },
  { value: "available",   label: "Available" },
  { value: "unavailable", label: "Unavailable" },
  { value: "nophoto",     label: "No photo" },
];

const notice = "rounded-2xl border border-ds-w100 bg-ds-w100 px-4 py-3 text-sm text-ds-w700";

// `.m-cat-row`: a category in the side card; the active one is a primary-700 pill.
// With `onRename`, a pencil (shown on hover and on the active row) edits the name in place.
// Dishes point at the category's id, so renaming keeps every dish in it.
function CategoryRow({ label, count, active, onClick, onRename }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue]     = useState(label);
  const [error, setError]     = useState("");
  const [saving, setSaving]   = useState(false);

  function start() {
    setValue(label);
    setError("");
    setEditing(true);
  }

  async function save(event) {
    event?.preventDefault();
    const name = value.trim();
    if (!name) { setError("Add a category name"); return; }
    if (name === label) { setEditing(false); return; }
    setSaving(true);
    try {
      await onRename(name);
      setEditing(false);
    } catch (err) {
      setError(err?.code === "DUPLICATE_KEY"
        ? "Another category already has this name"
        : errorMessage(err, "Couldn't rename this category"));
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <form onSubmit={save} className="space-y-1.5 rounded-xl bg-ds-n50 p-2">
        <Input
          autoFocus
          value={value}
          maxLength={60}
          aria-label="New category name"
          disabled={saving}
          onChange={(e) => { setValue(e.target.value); setError(""); }}
          onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); }}
          className="h-9 w-full px-3 text-sm owner:h-9 owner:px-3"
        />
        {error && <p role="alert" className="px-1 text-xs text-ds-e700">{error}</p>}
        <div className="flex justify-end gap-1">
          <button
            type="button"
            disabled={saving}
            onClick={() => setEditing(false)}
            aria-label="Cancel rename"
            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-ds-text2 transition-colors hover:bg-ds-n75 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            aria-label="Save category name"
            className="rounded-lg bg-ds-p700 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-40"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div
      className={cn(
        "group flex h-10 w-full items-center rounded-xl transition-colors",
        active ? "bg-ds-p700 text-ds-n0" : "text-ds-text hover:bg-ds-n75",
      )}
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onClick={onClick}
        className={cn(
          "flex h-full min-w-0 flex-1 items-center gap-2 rounded-xl py-2 pl-3 text-left text-base font-medium active:scale-[.98]",
          onRename ? "pr-1" : "pr-2",
        )}
      >
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span
          className={cn(
            "min-w-6 rounded-full px-2 py-0.5 text-center text-sm font-semibold leading-[1.3] tabular-nums transition-colors",
            active ? "bg-ds-n900 text-ds-n0" : "bg-ds-n75 text-ds-text2 group-hover:bg-ds-n0",
          )}
        >
          {count}
        </span>
      </button>
      {onRename && (
        <button
          type="button"
          onClick={start}
          aria-label={`Rename ${label}`}
          title="Rename category"
          className={cn(
            "mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-[opacity,background-color] focus-visible:opacity-100 group-hover:opacity-100",
            active ? "opacity-100 hover:bg-white/15" : "opacity-0 text-ds-text3 hover:bg-ds-n0 hover:text-ds-p700",
          )}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

// `.dish`: photo, diet badge, category, name, price, availability footer.
function DishCard({ item, categoryName, onEdit, onToggle, toggling }) {
  const off = !item.isAvailable;
  const price = item.effectivePrice ?? item.discountedPrice ?? item.sellingPrice;
  const struck = item.discountedPrice != null && Number(item.sellingPrice) > Number(item.discountedPrice)
    ? item.sellingPrice
    : null;
  const byWeight = isSoldByWeight(item);
  const hasHalf = !byWeight && item.halfPlatePrice != null && item.halfPlatePrice !== "";
  return (
    <article className="relative flex flex-col gap-3 rounded-[20px] border border-ds-border-card bg-ds-n0 p-4 transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-ds-n100 hover:shadow-e1">
      <div
        className={cn(
          "grid h-32 place-items-center overflow-hidden rounded-xl bg-ds-n75 text-ds-text transition-[opacity,filter]",
          off && "opacity-[.55] grayscale",
        )}
      >
        {item.image ? (
          <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
        ) : (
          <ImageIcon className="h-6 w-6 opacity-50" />
        )}
      </div>
      {item.foodType && (
        <Badge
          variant={item.foodType === "veg" ? "ok" : "danger"}
          className="absolute left-3 top-3"
        >
          {item.foodType === "veg" ? "Veg" : "Non-veg"}
        </Badge>
      )}
      <button
        type="button"
        onClick={onEdit}
        aria-label="Edit item"
        className="absolute right-6 top-6 grid h-8 w-8 place-items-center rounded-full bg-ds-n0/90 text-ds-text2 shadow-e1 transition hover:scale-105 hover:text-ds-p700"
      >
        <Pencil className="h-4 w-4" />
      </button>

      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm leading-snug text-ds-text3">{categoryName}</span>
        <h3 className={cn("truncate text-base font-medium leading-normal", off ? "text-ds-text2" : "text-ds-text")}>
          {item.name}
        </h3>
      </div>

      <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-0.5 whitespace-nowrap text-lg font-semibold leading-snug tabular-nums", off ? "text-ds-text2" : "text-ds-text")}>
        {hasHalf ? <span className="-mr-1 text-xs font-normal text-ds-text3">From</span> : null}
        <span>₹{hasHalf ? item.halfPlatePrice : price}</span>
        {struck != null && !hasHalf ? (
          <s className="text-sm font-normal text-ds-text3">₹{struck}</s>
        ) : null}
        {hasHalf ? <span className="text-xs font-normal text-ds-text3">· 2 sizes</span> : null}
        {byWeight ? (
          <span className="text-xs font-normal text-ds-text3" title={item.weightOptions.map(weightLabel).join(", ")}>
            / kg · {item.weightOptions.length === 1 ? weightLabel(item.weightOptions[0]) : `${item.weightOptions.length} weights`}
          </span>
        ) : null}
        {item.prepTime ? (
          <span className="ml-auto text-xs font-normal text-ds-text3">{item.prepTime} min</span>
        ) : null}
      </div>

      <label className="flex items-center justify-between border-t border-ds-border-card pt-3">
        <span className={cn("text-sm font-semibold leading-[1.3]", off ? "text-ds-text2" : "text-ds-s700")}>
          {off ? "Unavailable" : "Available"}
        </span>
        <Switch
          checked={!!item.isAvailable}
          disabled={toggling}
          onCheckedChange={onToggle}
          aria-label={`${item.name} available to order`}
          className="owner:data-[state=checked]:bg-ds-s700"
        />
      </label>
    </article>
  );
}

export default function MenuItems() {
  const { restaurantId, approvalStatus, isApproved } = useOwnerAuth();
  const navigate = useNavigate();

  const [search, setSearch]     = useState("");
  const [category, setCategory] = useState("all");
  // "Add photos" after an Excel upload opens this screen on the "No photo" filter.
  const location = useLocation();
  const [status, setStatus]     = useState(location.state?.status === "nophoto" ? "nophoto" : "all");

  // Don't even fire the request before approval — it would only 403.
  const { data: items = [], isLoading, isError, error } = useMenuItems(restaurantId, {
    enabled: isApproved,
  });
  const { data: categoryList = [] } = useCategories(restaurantId, { enabled: isApproved });
  const toggleMutation = useToggleMenuItem(restaurantId);
  const updateCategory = useUpdateCategory(restaurantId);

  async function renameCategory(oldName, newName) {
    const cat = categoryList.find((c) => c.name === oldName);
    if (!cat) return;
    await updateCategory.mutateAsync({ cId: cat._id, body: { name: newName } });
    // The selected tab is held by name; keep it on the renamed category.
    setCategory((current) => (current === oldName ? newName : current));
  }

  // Items carry `categoryId` as a raw id, so resolve names from the category list.
  const categoryNameById = useMemo(
    () => Object.fromEntries(categoryList.map((c) => [c._id, c.name])),
    [categoryList],
  );

  const categories = useMemo(
    () => ["all", ...categoryList.map((c) => c.name).filter(Boolean)],
    [categoryList],
  );

  const countFor = (cat) => (cat === "all"
    ? items.length
    : items.filter((i) => categoryNameById[i.categoryId] === cat).length);

  const visible = useMemo(() =>
    items.filter((i) => {
      const name = i.name?.toLowerCase() ?? "";
      const cat  = categoryNameById[i.categoryId] ?? "";
      const matchSearch   = name.includes(search.toLowerCase());
      const matchCategory = category === "all" || cat === category;
      const matchStatus   = status === "all"
        || (status === "available"   &&  i.isAvailable)
        || (status === "unavailable" && !i.isAvailable)
        || (status === "nophoto"     && !i.image);
      return matchSearch && matchCategory && matchStatus;
    }),
  [items, search, category, status, categoryNameById]);

  // A locked menu isn't an error — the notice below explains it, so don't also
  // show a red banner for the 403 it would have produced.
  const listError = isError && !isNotApprovedError(error)
    ? errorMessage(error, "Couldn't load your menu. Please refresh and try again.")
    : "";

  const statusNotice = !isApproved
    ? (STATUS_NOTICE[approvalStatus] ?? STATUS_NOTICE.pending)
    : "";

  if (!restaurantId) {
    return (
      <DashboardLayout>
        <div className={notice}>
          Set up your restaurant in Store Settings first — the menu is built per restaurant.
        </div>
      </DashboardLayout>
    );
  }

  if (statusNotice) {
    return (
      <DashboardLayout subtitle="Browse the catalog and control item availability in real time.">
        <div className={notice}>{statusNotice}</div>
      </DashboardLayout>
    );
  }

  if (listError) {
    return (
      <DashboardLayout>
        <p className="rounded-xl bg-ds-e100 px-4 py-3 text-sm text-ds-e700">{listError}</p>
      </DashboardLayout>
    );
  }

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-[297px] animate-pulse rounded-[20px] bg-ds-n75" />
          ))}
        </div>
      </DashboardLayout>
    );
  }

  const addTo = category === "all" ? "All items" : category;

  return (
    <DashboardLayout>
      <div className="flex flex-col items-stretch gap-6 lg:flex-row lg:items-start">
        {/* `.m-cats` */}
        <aside
          aria-label="Categories"
          className="flex w-full shrink-0 flex-col gap-1 rounded-[20px] border border-ds-border-card bg-ds-n0 p-4 lg:sticky lg:top-6 lg:min-h-[calc(100vh-180px)] lg:w-[240px]"
        >
          <div className="flex items-center justify-between pb-3 pl-1 text-lg font-semibold leading-snug text-ds-text">
            <span>Categories</span>
            {/* Categories are created on the Add Items screen. */}
            <button
              type="button"
              onClick={() => navigate("/menu-management")}
              aria-label="Add category"
              className="-my-1.5 -mr-1 inline-flex h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ds-p700 transition-colors hover:bg-ds-p50 active:scale-[.98]"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
          <div role="tablist" aria-orientation="vertical" className="flex flex-col gap-1">
            {categories.map((c) => (
              <CategoryRow
                key={c}
                label={c === "all" ? "All items" : c}
                count={countFor(c)}
                active={category === c}
                onClick={() => setCategory(c)}
                onRename={c === "all" ? undefined : (name) => renameCategory(c, name)}
              />
            ))}
          </div>
        </aside>

        {/* `.m-main` */}
        <section className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex min-h-12 flex-wrap items-center gap-3">
            <h1 className="flex-1 text-[32px] font-bold leading-[1.25] tracking-[-0.64px] text-ds-text">
              {category === "all" ? "All items" : category}
            </h1>
            <button
              type="button"
              onClick={() => navigate("/menu-items/import")}
              className="inline-flex h-12 items-center gap-2 rounded-full border border-ds-border bg-ds-n0 px-4 text-sm font-semibold text-ds-text transition-colors hover:border-ds-p200 hover:bg-ds-p50 hover:text-ds-p700 active:scale-[.98]"
            >
              <FileSpreadsheet className="h-4 w-4" /> Upload from Excel
            </button>
            <div className="inline-flex rounded-full bg-ds-n75 p-1" role="group" aria-label="Filter by status">
              {STATUS_FILTERS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  aria-pressed={status === s.value}
                  onClick={() => setStatus(s.value)}
                  className={cn(
                    "h-10 rounded-full px-4 text-sm font-semibold transition-colors",
                    status === s.value ? "bg-ds-p500 text-white" : "text-ds-text2 hover:text-ds-text",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-[240px]">
              <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ds-n500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes…"
                aria-label="Search dishes"
                autoComplete="off"
                className="h-12 w-full rounded-full border border-ds-border bg-ds-n0 pl-[52px] pr-12 text-base text-ds-text outline-none transition-colors placeholder:text-ds-text3 hover:border-ds-p200 focus:border-2 focus:border-ds-p500 focus:pl-[51px] focus:pr-[47px]"
              />
              {search ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-ds-text2 hover:bg-ds-n75 hover:text-ds-text"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] items-start gap-4">
            {/* `.m-add-card` */}
            <button
              type="button"
              onClick={() => navigate("/menu-management", category === "all" ? undefined : { state: { categoryName: category } })}
              className="group flex h-[297px] flex-col items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-ds-border bg-ds-n0 transition-colors hover:border-ds-p400 hover:bg-ds-p50 active:scale-[.98]"
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-ds-p700 text-ds-n0 transition-transform group-hover:scale-105">
                <Plus className="h-5 w-5" />
              </span>
              <span className="mt-1 text-base font-medium leading-normal text-ds-text">Add new dish</span>
              <span className="-mt-1.5 text-sm leading-snug text-ds-text3">to {addTo}</span>
            </button>

            {visible.map((mi) => (
              <DishCard
                key={mi._id}
                item={mi}
                categoryName={categoryNameById[mi.categoryId] ?? "Uncategorised"}
                toggling={toggleMutation.isPending}
                onToggle={() => toggleMutation.mutate(mi._id)}
                onEdit={() => navigate("/menu-management", { state: { item: mi } })}
              />
            ))}

            {visible.length === 0 && (
              <Card className="col-span-full flex flex-col items-center gap-2 px-6 py-16 text-center">
                <span className="mb-2 grid h-24 w-24 place-items-center rounded-3xl bg-ds-p50 text-ds-p700 opacity-50">
                  <UtensilsCrossed className="h-10 w-10" />
                </span>
                <div className="text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">No dishes match</div>
                <div className="text-sm text-ds-text2">No items match your filters.</div>
                {search || status !== "all" ? (
                  <Button
                    variant="outline"
                    className="mt-3"
                    onClick={() => { setSearch(""); setStatus("all"); }}
                  >
                    Clear filters
                  </Button>
                ) : null}
              </Card>
            )}
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
