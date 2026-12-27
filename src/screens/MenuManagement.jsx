// Menu Management (the "Add Items" screen): the item form, then the current menu.
// Styled with the owner redesign's menu-form vocabulary (`.m-form`, `.m-card`,
// `.m-chip`, `.m-type`, `.m-drop`, `.m-fchip`, `.dish.compact`).

import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ImageIcon,
  Pencil,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import {
  useCategories,
  useCreateCategory,
  useCreateMenuItem,
  useMenuItems,
  useToggleMenuItem,
  useUpdateMenuItem,
} from "@/hooks/owner/useMenuItems";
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
import { Switch } from "@/components/ui/switch";
import WeightOptionsField from "@/components/WeightOptionsField";
import { PRESET_WEIGHTS, isSoldByWeight, kgPriceOf, weightLabel } from "@/lib/weight";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useObjectUrl } from "@/lib/useObjectUrl";

const h2 = "text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text";
const help = "text-sm leading-snug text-ds-text3";
const count = "text-xs font-medium tabular-nums text-ds-text3";

// A ₹-prefixed number input.
function RupeeInput({ id, value, defaultValue, onChange, className, placeholder }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-ds-text3">
        ₹
      </span>
      <Input
        id={id}
        inputMode="numeric"
        maxLength={9}
        placeholder={placeholder}
        value={value}
        defaultValue={defaultValue}
        // Whole rupees only: strip anything that isn't a digit as it is typed.
        onChange={(e) => {
          e.target.value = e.target.value.replace(/\D/g, "");
          onChange?.(e);
        }}
        className={cn("pl-8 owner:pl-8", className)}
      />
    </div>
  );
}

// `.m-chip`: a selectable category chip; `add` is the orange-outlined "Add category" one.
function Chip({ label, active, add, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={add ? undefined : active}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold transition-colors active:scale-[.98]",
        add && "border-ds-p400 bg-ds-n0 text-ds-p700 hover:bg-ds-p50",
        !add && active && "border-ds-p400 bg-ds-p50 text-ds-p700",
        !add && !active && "border-ds-border bg-ds-n0 text-ds-text2 hover:bg-ds-n75 hover:text-ds-text",
      )}
    >
      {active && !add ? <Check className="h-4 w-4" /> : null}
      {Icon ? <Icon className="h-4 w-4" /> : null}
      {label}
    </button>
  );
}

// `.m-type i`: the coloured dot on the food-type buttons.
function VegDot({ type }) {
  return (
    <i className={cn("h-2 w-2 rounded-full", type === "veg" ? "bg-ds-s700" : "bg-ds-e700")} />
  );
}

const PREP_TIME_OPTIONS = [5, 10, 15, 20, 30, 45, 60];

const DESCRIPTION_MAX = 300;
const ITEM_NAME_MAX = 100;

const EMPTY_ITEM = {
  name: "", description: "", prepTime: 20,
  sellingPrice: "", halfPlatePrice: "",
  // "plate" = per plate / piece (optionally half and full); "weight" = sold by weight
  // (sweets): sellingPrice is the 1 kg price and `weights` the grams it comes in.
  sellBy: "plate", weights: PRESET_WEIGHTS,
  packagingCharge: "", availableOnline: true,
  categoryId: "", foodType: "veg",
  // GST-registered restaurants only: the dish's HSN / SAC code, and whether the price entered
  // already includes GST ("With tax") or GST is added on top ("Without tax", the default).
  hsnCode: "", priceIncludesGst: false,
};

// foodType display label → backend value. A pure-veg restaurant gets VEG only.
const FOOD_TYPE_OPTIONS = [
  { label: "Veg",     value: "veg" },
  { label: "Non-veg", value: "non_veg" },
];

const STATUS_FILTERS = [
  { value: "all",         label: "All" },
  { value: "available",   label: "Available" },
  { value: "unavailable", label: "Unavailable" },
];

export default function MenuManagement() {
  const { restaurantId, approvalStatus, isApproved, restaurant } = useOwnerAuth();
  const pureVeg = !!restaurant?.isPureVeg;
  // GST fields show only for a restaurant registered for GST (Store Settings → Tax).
  const gstRegistered = restaurant?.gstRegistered === true;
  const foodTypes = pureVeg ? FOOD_TYPE_OPTIONS.filter((o) => o.value === "veg") : FOOD_TYPE_OPTIONS;

  const { data: currentItems = [], isLoading } = useMenuItems(restaurantId);
  const { data: categoryList = [] }            = useCategories(restaurantId);
  const createMutation         = useCreateMenuItem(restaurantId);
  const updateMutation         = useUpdateMenuItem(restaurantId);
  const createCategoryMutation = useCreateCategory(restaurantId);
  const toggleMutation         = useToggleMenuItem(restaurantId);

  const [item, setItem] = useState(EMPTY_ITEM);
  const [imageFile, setImageFile]       = useState(null);
  const [imageError, setImageError]     = useState("");
  const [dragging, setDragging]         = useState(false);
  // Preview a freshly picked file, else the saved image of the item being edited.
  const pickedUrl  = useObjectUrl(imageFile);
  const previewUrl = pickedUrl ?? item.image ?? null;
  const [statusMsg, setStatusMsg]       = useState("");
  const [newCatName, setNewCatName]     = useState("");
  const [newCatError, setNewCatError]   = useState("");
  const [showNewCat, setShowNewCat]     = useState(false);
  const [listSearch, setListSearch]     = useState("");
  const [listCategory, setListCategory] = useState("all");
  const [listStatus, setListStatus]     = useState("all");

  const categoryNameById = useMemo(
    () => Object.fromEntries(categoryList.map((c) => [c._id, c.name])),
    [categoryList],
  );

  const visibleItems = useMemo(() => {
    const term = listSearch.trim().toLowerCase();
    return currentItems.filter((mi) => {
      if (listCategory !== "all" && mi.categoryId !== listCategory) return false;
      if (listStatus === "available" && !mi.isAvailable) return false;
      if (listStatus === "unavailable" && mi.isAvailable) return false;
      return !term || (mi.name ?? "").toLowerCase().includes(term);
    });
  }, [currentItems, listSearch, listCategory, listStatus]);

  function pickImage(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImageError("Please choose an image file.");
      return;
    }
    setImageError("");
    setImageFile(file);
  }

  function resetForm() {
    setImageError("");
    setItem(EMPTY_ITEM);
    setImageFile(null);
  }

  // POST/PATCH /menu-items are multipart/form-data.
  async function handleSubmit() {
    setStatusMsg("");
    const name = item.name.trim();
    const byWeight = item.sellBy === "weight";
    const priceName = byWeight ? "Price per 1 kg" : "Full plate price";
    if (!name || !item.categoryId || !item.sellingPrice) {
      setStatusMsg(`Name, category and ${priceName.toLowerCase()} are required.`);
      return;
    }
    if (name.length > ITEM_NAME_MAX) {
      setStatusMsg(`Item name must be at most ${ITEM_NAME_MAX} characters.`);
      return;
    }
    const full = Number(item.sellingPrice);
    const half = byWeight || item.halfPlatePrice === "" || item.halfPlatePrice == null ? null : Number(item.halfPlatePrice);
    if (!(full > 0)) {
      setStatusMsg(`${priceName} must be a positive amount.`);
      return;
    }
    if (byWeight && item.weights.length === 0) {
      setStatusMsg("Choose at least one weight the dish is sold in.");
      return;
    }
    if (half != null && !(half > 0 && half < full)) {
      setStatusMsg("Half plate price must be more than ₹0 and less than the full plate price.");
      return;
    }
    const packaging = item.packagingCharge === "" || item.packagingCharge == null ? 0 : Number(item.packagingCharge);
    if (!(packaging >= 0 && packaging <= 500)) {
      setStatusMsg("Packaging charge must be ₹0 to ₹500.");
      return;
    }
    const hsn = String(item.hsnCode ?? "").replace(/\s/g, "");
    if (gstRegistered && hsn && !/^\d{4,8}$/.test(hsn)) {
      setStatusMsg("HSN / SAC code must be 4 to 8 digits.");
      return;
    }
    const formData = new FormData();
    formData.append("name", name);
    formData.append("description", item.description ?? "");
    formData.append("sellingPrice", String(item.sellingPrice));
    // Always sent: an empty value is how removing a half plate (or an old discount, which the
    // form no longer offers) reaches the server on an edit.
    formData.append("halfPlatePrice", half == null ? "" : String(half));
    // Always sent too: empty = sold per plate (clears the weights when switching back).
    formData.append("weightOptions", byWeight ? JSON.stringify(item.weights) : "");
    formData.append("discountedPrice", "");
    formData.append("packagingCharge", String(packaging));
    formData.append("availableOnline", item.availableOnline ? "true" : "false");
    if (gstRegistered) {
      formData.append("hsnCode", hsn);
      formData.append("priceIncludesGst", item.priceIncludesGst ? "true" : "false");
    }
    formData.append("categoryId", item.categoryId);
    formData.append("foodType", pureVeg ? "veg" : item.foodType);
    formData.append("prepTime", String(item.prepTime));
    if (imageFile) formData.append("image", imageFile);
    try {
      if (item._id) await updateMutation.mutateAsync({ itemId: item._id, formData });
      else          await createMutation.mutateAsync(formData);
      setStatusMsg(item._id ? "Item updated!" : "Item created!");
      resetForm();
    } catch (err) {
      setStatusMsg(err.message);
    }
  }

  // Load an existing item back into the form for editing.
  function editItem(existing) {
    setImageError("");
    setItem({
      _id:             existing._id,
      image:           existing.image ?? null,
      name:            existing.name ?? "",
      description:     existing.description ?? "",
      prepTime:        existing.prepTime ?? 20,
      // An item saved with an old discounted price keeps charging that price as its full plate.
      sellingPrice:    existing.discountedPrice ?? existing.sellingPrice ?? "",
      halfPlatePrice:  existing.halfPlatePrice ?? "",
      sellBy:          isSoldByWeight(existing) ? "weight" : "plate",
      weights:         isSoldByWeight(existing) ? existing.weightOptions : PRESET_WEIGHTS,
      packagingCharge: existing.packagingCharge ? String(existing.packagingCharge) : "",
      availableOnline: existing.availableOnline !== false,
      hsnCode:         existing.hsnCode ?? "",
      priceIncludesGst: existing.priceIncludesGst === true,
      categoryId:      existing.categoryId ?? "",
      foodType:        existing.foodType ?? "veg",
    });
    setImageFile(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // The pencil on a Menu Items card navigates here with the item in router state. Nothing
  // read it, so "edit" always opened a blank Add Item form. Loaded once, then the state is
  // cleared so a reload doesn't pull the item back over later work.
  const location = useLocation();
  const navigate = useNavigate();
  const handedItem = location.state?.item;
  useEffect(() => {
    if (!handedItem) return;
    editItem(handedItem);
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handedItem]);

  // "Add new dish to <category>" on Menu Items hands the category name: preselect it once
  // the category list has loaded, then clear the state like the item hand-off above.
  const handedCategory = location.state?.categoryName;
  useEffect(() => {
    if (!handedCategory) return;
    const cat = categoryList.find((c) => c.name === handedCategory);
    if (!cat) return;
    setItem((i) => ({ ...i, categoryId: cat._id, categoryName: cat.name }));
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handedCategory, categoryList]);

  if (isLoading) {
    return (
      <DashboardLayout>
        <p className="text-ds-text3">Loading menu management…</p>
      </DashboardLayout>
    );
  }

  const saving = createMutation.isPending || updateMutation.isPending;
  const countFor = (catId) => (catId === "all"
    ? currentItems.length
    : currentItems.filter((mi) => mi.categoryId === catId).length);

  return (
    <DashboardLayout>
      <div className="flex flex-col gap-2">
        <Link
          to="/menu-items"
          className="inline-flex w-fit items-center gap-1.5 rounded-full py-1.5 pl-1 pr-2.5 text-base text-ds-text2 transition-colors hover:bg-ds-p50 hover:text-ds-p700"
        >
          <ArrowLeft className="h-4 w-4" /> Back to menu items
        </Link>
        <h1 className="text-[32px] font-bold leading-[1.25] tracking-[-0.64px] text-ds-text">
          {item._id ? "Edit item" : "Add new item"}
        </h1>
        <p className="text-sm text-ds-text2">Create, update and manage restaurant menu items.</p>
      </div>

      {approvalStatus && !isApproved ? (
        <div className="rounded-2xl bg-ds-w100 px-4 py-3 text-sm text-ds-w700">
          <strong className="capitalize">{approvalStatus}</strong> — categories and menu
          items unlock once a platform admin approves this restaurant.
        </div>
      ) : null}

      {/* `.m-form`: details and pricing on the left, the photo on the right */}
      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          {/* Item details */}
          <Card className="flex flex-col gap-5 p-6">
            <h2 className={h2}>Item details</h2>

            <div className="flex flex-col gap-2">
              <div className="flex items-end justify-between">
                <Label htmlFor="menu-item-name" className="font-semibold">Item name</Label>
                <span className={cn(count, item.name.length >= ITEM_NAME_MAX && "text-ds-w700")}>
                  {item.name.length}/{ITEM_NAME_MAX}
                </span>
              </div>
              <Input id="menu-item-name"
                value={item.name}
                maxLength={ITEM_NAME_MAX}
                placeholder="e.g. Veg Biryani"
                className="owner:h-12 owner:px-5 owner:text-base"
                onChange={(e) => setItem((i) => ({ ...i, name: e.target.value.slice(0, ITEM_NAME_MAX) }))}
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-end justify-between">
                <Label htmlFor="menu-description" className="font-semibold">Description</Label>
                <span className={cn(count, (item.description ?? "").length >= DESCRIPTION_MAX && "text-ds-w700")}>
                  {(item.description ?? "").length}/{DESCRIPTION_MAX}
                </span>
              </div>
              <Textarea
                id="menu-description"
                value={item.description}
                maxLength={DESCRIPTION_MAX}
                placeholder="What makes this dish special?"
                className="min-h-24 resize-none owner:px-5 owner:text-base"
                onChange={(e) => setItem((i) => ({ ...i, description: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <span id="menu-food-type" className="text-sm font-semibold text-ds-text">Food type</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="menu-food-type">
                  {foodTypes.map(({ label, value }) => {
                    const on = value === item.foodType;
                    const veg = value === "veg";
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setItem((i) => ({ ...i, foodType: value }))}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors active:scale-[.98]",
                          !on && "border-ds-border bg-ds-n0 text-ds-text2 hover:bg-ds-n75",
                          on && veg && "border-ds-s700 bg-ds-s100 text-ds-s700",
                          on && !veg && "border-ds-e700 bg-ds-e100 text-ds-e700",
                        )}
                      >
                        <VegDot type={value} />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="menu-preparation-time" className="font-semibold">Preparation time</Label>
                <Select value={String(item.prepTime)} onValueChange={(v) => setItem((i) => ({ ...i, prepTime: Number(v) }))}>
                  <SelectTrigger id="menu-preparation-time" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PREP_TIME_OPTIONS.map((o) => (
                      <SelectItem key={o} value={String(o)}>{o} min</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold text-ds-text">Category</span>
              <div className="flex flex-wrap gap-2">
                {categoryList.map((c) => (
                  <Chip
                    key={c._id}
                    label={c.name}
                    active={c._id === item.categoryId}
                    onClick={() => setItem((i) => ({ ...i, categoryId: c._id, categoryName: c.name }))}
                  />
                ))}
                <Chip label="Add category" add icon={Plus} onClick={() => setShowNewCat((v) => !v)} />
              </div>
              {showNewCat && (
                <form
                  className="flex gap-2"
                  // Enter in the name box saves too, and a refused name (a duplicate, too long)
                  // now says why — the click handler had no catch, so it failed silently.
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newCatName.trim() || createCategoryMutation.isPending) return;
                    setNewCatError("");
                    try {
                      const res = await createCategoryMutation.mutateAsync({ name: newCatName.trim() });
                      const cat = res.data?.data?.category;
                      if (cat) setItem((i) => ({ ...i, categoryId: cat._id, categoryName: cat.name }));
                      setNewCatName("");
                      setShowNewCat(false);
                    } catch (err) {
                      setNewCatError(err.message ?? "Couldn't add the category");
                    }
                  }}
                >
                  <Input
                    aria-label="New category name"
                    value={newCatName}
                    onChange={(e) => { setNewCatName(e.target.value); setNewCatError(""); }}
                    placeholder="e.g. Desserts"
                    maxLength={60}
                    autoFocus
                    className="max-w-[240px]"
                  />
                  <Button
                    type="submit"
                    disabled={!newCatName.trim() || createCategoryMutation.isPending}
                  >
                    Save
                  </Button>
                </form>
              )}
              {newCatError ? <p role="alert" className="text-sm text-ds-e700">{newCatError}</p> : null}
              {!item.categoryId && <p className={help}>Select or create a category</p>}
            </div>

            {/* `.m-por-toggle` style row */}
            <div className="flex items-center justify-between gap-4 border-t border-ds-border-card pt-4">
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="menu-available-online" className="font-semibold">
                  Available online
                </Label>
                <span className={help}>
                  {item.availableOnline ? "On the delivery app" : "Dine-in only"}
                  {" · "}Off: hidden from the delivery app; still on the table QR menu and the waiter app.
                </span>
              </div>
              <Switch
                id="menu-available-online"
                checked={item.availableOnline}
                onCheckedChange={(on) => setItem((i) => ({ ...i, availableOnline: on }))}
              />
            </div>
          </Card>

          {/* Pricing */}
          <Card className="flex flex-col gap-5 p-6">
            <h2 className={h2}>Pricing</h2>
            <div className="flex flex-col gap-2">
              <span id="menu-sell-by" className="text-sm font-semibold text-ds-text">Sold</span>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="menu-sell-by">
                {[
                  { value: "plate", label: "Per plate / piece" },
                  { value: "weight", label: "By weight (kg / g)" },
                ].map(({ value, label }) => {
                  const on = item.sellBy === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setItem((i) => ({ ...i, sellBy: value }))}
                      className={cn(
                        "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors active:scale-[.98]",
                        on ? "border-ds-p400 bg-ds-p50 text-ds-p700" : "border-ds-border bg-ds-n0 text-ds-text2 hover:bg-ds-n75",
                      )}
                    >
                      {on ? <Check className="h-4 w-4" /> : null}
                      {label}
                    </button>
                  );
                })}
              </div>
              {item.sellBy === "weight" ? (
                <p className={help}>For sweets and similar items: enter the 1 kg price once and pick the weights.</p>
              ) : null}
            </div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="menu-full-plate-price" className="font-semibold">
                  {item.sellBy === "weight" ? "Price per 1 kg" : "Full plate price"}
                </Label>
                <RupeeInput id="menu-full-plate-price"
                  value={item.sellingPrice}
                  onChange={(e) => setItem((i) => ({ ...i, sellingPrice: e.target.value }))}
                />
              </div>
              {item.sellBy === "weight" ? (
                <div className="sm:col-span-2">
                  <WeightOptionsField
                    weights={item.weights}
                    kgPrice={item.sellingPrice}
                    onChange={(weights) => setItem((i) => ({ ...i, weights }))}
                  />
                </div>
              ) : (
              <div className="flex flex-col gap-2">
                <Label htmlFor="menu-half-plate-price" className="font-semibold">Half plate price</Label>
                <RupeeInput id="menu-half-plate-price"
                  value={item.halfPlatePrice}
                  onChange={(e) => setItem((i) => ({ ...i, halfPlatePrice: e.target.value }))}
                  placeholder="Optional"
                />
                <p className={help}>
                  Leave empty if the dish comes in one size. When set, guests choose Half or Full.
                </p>
              </div>
              )}
              <div className="flex flex-col gap-2">
                <Label htmlFor="menu-packaging-charge" className="font-semibold">Packaging charge</Label>
                <RupeeInput id="menu-packaging-charge"
                  value={item.packagingCharge}
                  onChange={(e) => setItem((i) => ({ ...i, packagingCharge: e.target.value }))}
                  placeholder="0"
                />
                <p className={help}>
                  {item.sellBy === "weight" ? "Per pack" : "Per plate"}, on delivery and takeaway orders only — never on dine-in.
                </p>
              </div>
              {gstRegistered ? (
                <>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="menu-price-tax" className="font-semibold">Price is</Label>
                    <select
                      id="menu-price-tax"
                      value={item.priceIncludesGst ? "with" : "without"}
                      onChange={(e) => setItem((i) => ({ ...i, priceIncludesGst: e.target.value === "with" }))}
                      className="h-11 w-full rounded-full border border-ds-border bg-ds-n25 px-4 text-sm text-ds-text outline-none transition-colors hover:border-ds-n500 focus:border-ds-p500 focus:bg-ds-n0 focus:ring-1 focus:ring-ds-p500"
                    >
                      <option value="without">Without tax — GST is added on the bill</option>
                      <option value="with">With tax — GST is included in this price</option>
                    </select>
                    <p className={help}>
                      {item.priceIncludesGst
                        ? "Guests pay exactly this price; the bill shows the GST inside it."
                        : "GST is added on top of this price on the bill."}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="menu-hsn-code" className="font-semibold">HSN / SAC code</Label>
                    <Input
                      id="menu-hsn-code"
                      inputMode="numeric"
                      maxLength={8}
                      placeholder="e.g. 996331"
                      value={item.hsnCode}
                      onChange={(e) => setItem((i) => ({ ...i, hsnCode: e.target.value.replace(/\D/g, "") }))}
                    />
                    <p className={help}>
                      Optional. 4–8 digits — restaurant food service is usually SAC 996331.
                    </p>
                  </div>
                </>
              ) : null}
            </div>
          </Card>

          {/* `.m-actions` */}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {statusMsg && (
              <span className={cn("text-sm font-medium", statusMsg.includes("!") ? "text-ds-s700" : "text-ds-e700")}>
                {statusMsg}
              </span>
            )}
            <Button variant="secondary" size="lg" className="px-6" onClick={resetForm} disabled={saving}>
              Clear
            </Button>
            <Button size="lg" className="px-6" onClick={handleSubmit} disabled={saving}>
              {saving
                ? "Saving…"
                : item._id ? "Update Item" : "Create Item"}
            </Button>
          </div>
        </div>

        {/* `.m-right`: Item photo */}
        <div className="flex w-full shrink-0 flex-col gap-6 xl:w-[400px]">
          <Card className="flex flex-col gap-4 p-6">
            <h2 className={h2}>Item photo</h2>
            <label
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                pickImage(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "group relative flex h-[260px] cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[20px] border border-dashed bg-ds-n25 text-center transition-colors hover:border-ds-p400 hover:bg-ds-p50",
                dragging ? "border-2 border-solid border-ds-p400 bg-ds-p50" : "border-ds-border",
              )}
            >
              {previewUrl ? (
                <>
                  <img src={previewUrl} alt="Food preview" className="absolute inset-0 h-full w-full object-cover" />
                  <span className="absolute inset-0 grid place-items-center bg-[#1a1a1a66] opacity-0 transition-opacity group-hover:opacity-100">
                    <span className="rounded-full bg-ds-n0 px-4 py-2 text-sm font-semibold text-ds-text">
                      Click or drop to replace
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-ds-p50 text-ds-p700 transition-transform group-hover:-translate-y-0.5">
                    <Upload className="h-5 w-5" />
                  </span>
                  <span className="text-base font-medium text-ds-text2">
                    Upload Food Photo or Drag &amp; Drop
                  </span>
                  <span className="text-sm text-ds-text3">Square photos work best.</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ""; }}
              />
            </label>
            {imageError && <p className="-mt-2 text-sm text-ds-e700">{imageError}</p>}
          </Card>
        </div>
      </div>

      {/* `.m-current`: Current menu items */}
      <Card className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className={cn(h2, "flex-1")}>Current Menu Items</h2>
          <div className="inline-flex rounded-full bg-ds-n75 p-1" role="group" aria-label="Filter by status">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={listStatus === s.value}
                onClick={() => setListStatus(s.value)}
                className={cn(
                  "h-10 rounded-full px-4 text-sm font-semibold transition-colors",
                  listStatus === s.value ? "bg-ds-p500 text-white" : "text-ds-text2 hover:text-ds-text",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-[240px]">
            <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ds-n500" />
            <input
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Search dishes…"
              aria-label="Search current items"
              autoComplete="off"
              className="h-12 w-full rounded-full border border-ds-border bg-ds-n0 pl-[52px] pr-12 text-base text-ds-text outline-none transition-colors placeholder:text-ds-text3 hover:border-ds-p200 focus:border-2 focus:border-ds-p500 focus:pl-[51px] focus:pr-[47px]"
            />
            {listSearch ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setListSearch("")}
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-ds-text2 hover:bg-ds-n75 hover:text-ds-text"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        {/* `.m-filter` category chips */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by category">
          {[{ _id: "all", name: "All items" }, ...categoryList].map((c) => {
            const on = listCategory === c._id;
            return (
              <button
                key={c._id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setListCategory(c._id)}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-full border pl-4 pr-2 text-sm font-semibold transition-colors active:scale-[.98]",
                  on ? "border-ds-p700 bg-ds-p700 text-ds-n0" : "border-ds-border bg-ds-n0 text-ds-text hover:bg-ds-n75",
                )}
              >
                {c.name}
                <span
                  className={cn(
                    "min-w-6 rounded-full px-2 py-0.5 text-center tabular-nums",
                    on ? "bg-ds-n900 text-ds-n0" : "bg-ds-n75 text-ds-text2",
                  )}
                >
                  {countFor(c._id)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] items-start gap-4">
          {visibleItems.map((mi) => {
            const off = !mi.isAvailable;
            const editing = item._id === mi._id;
            return (
              <article
                key={mi._id}
                className={cn(
                  "relative flex flex-col gap-3 rounded-[20px] border bg-ds-n0 p-4 transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-e1",
                  editing ? "border-ds-p500 shadow-[0_0_0_1px_var(--primary-500)]" : "border-ds-border-card hover:border-ds-n100",
                )}
              >
                <div
                  className={cn(
                    "grid h-32 place-items-center overflow-hidden rounded-xl bg-ds-n75 text-ds-text transition-[opacity,filter]",
                    off && "opacity-[.55] grayscale",
                  )}
                >
                  {mi.image ? (
                    <img src={mi.image} alt={mi.name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex flex-col items-center gap-2 text-sm text-ds-text3">
                      <ImageIcon className="h-6 w-6 text-ds-text opacity-50" />
                      No image
                    </span>
                  )}
                </div>
                {mi.foodType && (
                  <Badge variant={mi.foodType === "veg" ? "ok" : "danger"} className="absolute left-3 top-3">
                    {mi.foodType === "veg" ? "Veg" : "Non-veg"}
                  </Badge>
                )}
                <button
                  type="button"
                  onClick={() => editItem(mi)}
                  className="absolute right-6 top-6 grid h-8 w-8 place-items-center rounded-full bg-ds-n0/90 text-ds-text2 shadow-e1 transition hover:scale-105 hover:text-ds-p700"
                  aria-label={`Edit ${mi.name}`}
                >
                  <Pencil className="h-4 w-4" />
                </button>

                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm leading-snug text-ds-text3">
                    {categoryNameById[mi.categoryId] ?? "Uncategorised"}
                  </span>
                  <h3 className={cn("truncate text-base font-medium", off ? "text-ds-text2" : "text-ds-text")}>
                    {mi.name}
                  </h3>
                </div>

                <div className="flex flex-col gap-1">
                  <span className={cn("text-lg font-semibold leading-snug tabular-nums", off ? "text-ds-text2" : "text-ds-text")}>
                    {mi.halfPlatePrice != null && !isSoldByWeight(mi) ? (
                      <span className="text-sm font-normal text-ds-text3">Half ₹{mi.halfPlatePrice} · Full </span>
                    ) : null}
                    ₹{kgPriceOf(mi)}
                    {isSoldByWeight(mi) ? <span className="text-sm font-normal text-ds-text3"> / kg</span> : null}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ds-text3">
                    {gstRegistered && mi.priceIncludesGst ? <span>incl. GST</span> : null}
                    {isSoldByWeight(mi)
                      ? mi.weightOptions.map((g) => <span key={g} className="whitespace-nowrap">{weightLabel(g)}</span>)
                      : null}
                    {mi.packagingCharge ? <span>+ ₹{mi.packagingCharge} packing</span> : null}
                    {mi.prepTime ? <span>{mi.prepTime} min</span> : null}
                    {mi.availableOnline === false ? (
                      <Badge variant="warn" className="owner:px-2 owner:py-0.5 owner:text-[11px]">Dine-in only</Badge>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-ds-border-card pt-3">
                  <span className={cn("text-sm font-semibold", off ? "text-ds-text2" : "text-ds-s700")}>
                    {off ? "Unavailable" : "Available"}
                  </span>
                  <Switch
                    checked={!!mi.isAvailable}
                    disabled={toggleMutation.isPending}
                    onCheckedChange={() => toggleMutation.mutate(mi._id)}
                    aria-label={`${mi.name} available to order`}
                    className="owner:data-[state=checked]:bg-ds-s700"
                  />
                </div>
              </article>
            );
          })}
          {visibleItems.length === 0 ? (
            <div className="col-span-full flex flex-col gap-1 py-10 text-center">
              <div className="text-lg font-bold text-ds-text">{currentItems.length === 0 ? "No menu items yet" : "No items match"}</div>
              <div className="text-sm text-ds-text3">{currentItems.length === 0 ? "Add your first dish with the form." : "Try another name or category."}</div>
            </div>
          ) : null}
        </div>
      </Card>
    </DashboardLayout>
  );
}
