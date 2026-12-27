// Owner account (/profile) — GET/PATCH /api/users/me, which serves both
// customers and restaurant owners.
//
// Scope is deliberately the *person*, not the business: name, phone and avatar.
// The restaurant's own name and logo are shown read-only here with a link to
// /store-settings, so it stays obvious which screen owns which record and two
// forms never write the same fields.
//
// The PATCH body carries `name`, `phone` and an optional `avatar` file, so email
// and role are shown read-only. The password is changed in its own card below
// (POST /owner/auth/change-password — components/ChangePasswordCard.jsx).

import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ImageUp, Lock, Store } from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { approvalBadge } from "@/lib/approval";
import { useSettings } from "@/hooks/owner/useSettings";
import { userApi, buildProfileFormData } from "@/api/user.api";
import DashboardLayout from "@/components/DashboardLayout";
import ApprovalNotice from "@/components/ApprovalNotice";
import ChangePasswordCard from "@/components/ChangePasswordCard";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const PROFILE_KEY = ["user-profile"];

// Mirrors middleware/upload.js on the server, so an oversized or wrong-typed
// pick fails instantly here instead of costing a round trip.
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

// The server validates `name` with zod `.min(2)`; check it here so a too-short name
// is a message under the field rather than a 400 with a flattened zod error.
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 80;

function initials(name = "") {
  if (!name) return "—";
  return name.split(" ").filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

export default function Profile() {
  const { user, restaurant: cachedRestaurant, restaurantId, updateUser } = useOwnerAuth();
  const qc = useQueryClient();
  const { hash } = useLocation();

  // The context copy is restored from localStorage and only refreshed at login, so a logo
  // changed in Store Settings would show stale here. useSettings shares its react-query
  // cache with that screen, which invalidates on save — the context copy is just the
  // instant first paint while the fetch is in flight.
  const { data: freshRestaurant } = useSettings(restaurantId);
  const restaurant = freshRestaurant ?? cachedRestaurant;

  const { data: profile, isLoading, isError } = useQuery({
    queryKey: PROFILE_KEY,
    queryFn: () => userApi.getMe().then((r) => r.data.data.user),
    staleTime: 5 * 60_000,
  });

  const [form, setForm] = useState({ name: "", phone: "" });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  // { tone: "ok" | "error", text } — a tone rather than matching on the copy, so the
  // styling can't silently break when a message is reworded.
  const [status, setStatus] = useState(null);

  // Seed the editable fields from the server record.
  useEffect(() => {
    if (!profile) return;
    setForm({ name: profile.name ?? "", phone: profile.phone ?? "" });
  }, [profile]);

  // Object URLs are held in state rather than created inline in render: this form
  // re-renders on every keystroke, and a fresh URL per render would leak one blob
  // each time. Revoked when the pick changes or the screen unmounts.
  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(null);
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  const nameError =
    form.name.trim().length < MIN_NAME_LENGTH
      ? "Name must be at least 2 characters"
      : form.name.trim().length > MAX_NAME_LENGTH
        ? `Name must be at most ${MAX_NAME_LENGTH} characters`
        : "";
  // Same rule as the server (controllers/user.controller.js). The owner signs in with this
  // number, so it can be changed but not left blank.
  const phoneError = !/^\d{10}$/.test(form.phone.trim())
    ? form.phone.trim()
      ? "Enter a valid 10-digit phone number"
      : "Your mobile number is your login and can't be removed"
    : "";

  const dirty = useMemo(() => {
    if (avatarFile) return true;
    if (!profile) return false;
    return form.name !== (profile.name ?? "") || form.phone !== (profile.phone ?? "");
  }, [avatarFile, form, profile]);

  const updateMutation = useMutation({
    mutationFn: (body) =>
      // Multipart only when there is actually a file to carry. The server drops
      // empty strings from a multipart body (they'd otherwise trip the `name`
      // minimum), which also means a cleared field can never be saved that way —
      // JSON keeps "remove my phone number" working.
      body instanceof FormData ? userApi.updateMeMultipart(body) : userApi.updateMe(body),
    onSuccess: ({ data }) => {
      const saved = data.data.user;
      qc.setQueryData(PROFILE_KEY, saved);
      // Keep the top bar's cached name/photo in step; it is otherwise only refreshed
      // at login.
      updateUser({
        name: saved.name,
        phone: saved.phone,
        profilePicture: saved.profilePicture,
      });
      setAvatarFile(null); // the server URL takes over from the local preview
      setStatus({ tone: "ok", text: "Profile saved" });
    },
    onError: (err) => setStatus({ tone: "error", text: err.message ?? "Save failed" }),
  });

  function handleAvatarPick(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // let the same file be re-picked after a rejection
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setAvatarFile(null);
      setStatus({ tone: "error", text: "Photo must be a JPEG, PNG or WebP" });
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarFile(null);
      setStatus({ tone: "error", text: "Photo must be under 2 MB" });
      return;
    }
    setStatus(null);
    setAvatarFile(file);
  }

  function handleSave(e) {
    e.preventDefault();
    if (nameError || phoneError) {
      setStatus({ tone: "error", text: nameError || phoneError });
      return;
    }
    setStatus(null);
    const patch = { name: form.name.trim(), phone: form.phone.trim() };
    updateMutation.mutate(
      avatarFile ? buildProfileFormData({ ...patch, avatar: avatarFile }) : patch,
    );
  }

  // /profile#change-password (Store Settings' link) lands on the password card.
  useEffect(() => {
    if (hash !== "#change-password" || isLoading) return;
    document.getElementById("change-password")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash, isLoading]);

  const account = profile ?? user;
  const avatarSrc = avatarPreview ?? profile?.profilePicture ?? undefined;

  if (isLoading) {
    return (
      <DashboardLayout>
        <p className="text-sm text-ds-text3">Loading profile…</p>
      </DashboardLayout>
    );
  }
  if (isError && !profile) {
    return (
      <DashboardLayout>
        <p className="text-sm text-ds-text3">Failed to load your profile.</p>
      </DashboardLayout>
    );
  }

  const roleLabel = (account?.role ?? "").replace("_", " ");

  return (
    <DashboardLayout subtitle="Manage your account details.">
      {/* Locked states explain themselves here; an approved one confirms itself. */}
      <ApprovalNotice />
      <form onSubmit={handleSave} className="flex flex-col gap-6">
        {/* Personal details — the avatar is the whole clickable target */}
        <Card className="flex flex-col gap-5 p-6">
          <SectionHead title="Personal details" />

          <div className="flex items-center gap-3.5">
            <label className="group relative shrink-0 cursor-pointer rounded-full focus-within:ring-2 focus-within:ring-ds-p500 focus-within:ring-offset-2" title="Change photo">
              <Avatar className="h-14 w-14">
                {avatarSrc ? <AvatarImage src={avatarSrc} alt={form.name || "Profile photo"} /> : null}
                <AvatarFallback className="bg-ds-p500 text-lg font-semibold text-white">
                  {initials(form.name)}
                </AvatarFallback>
              </Avatar>
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                <ImageUp className="h-5 w-5 text-white" />
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={handleAvatarPick}
              />
            </label>
            <div className="flex min-w-0 flex-col">
              <b className="truncate text-base font-semibold text-ds-text">{form.name || "—"}</b>
              <span className="text-[13px] capitalize text-ds-text3">
                {roleLabel || "—"}
                {account?.createdAt
                  ? ` · joined ${new Date(account.createdAt).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}`
                  : ""}
              </span>
              <span className="mt-0.5 text-xs text-ds-text3">
                {avatarFile
                  ? `${avatarFile.name} — uploads on save`
                  : "JPEG, PNG or WebP · max 2 MB"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField id="profile-name" label="Full Name" required error={nameError}>
              <Input
                id="profile-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                aria-invalid={!!nameError}
                className={nameError ? ERR_INPUT : undefined}
              />
            </FormField>
            <FormField id="profile-phone" label="Mobile number (used to sign in)" required error={phoneError}>
              <div className="relative">
                <span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-ds-text3">
                  +91
                </span>
                <Input
                  id="profile-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={form.phone}
                  maxLength={10}
                  aria-invalid={!!phoneError}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, "") }))}
                  className={cn("owner:pl-12 pl-12 tabular-nums", phoneError && ERR_INPUT)}
                />
              </div>
            </FormField>
            <FormField id="profile-email" label="Email">
              {/* The profile endpoint doesn't accept an email change. */}
              <LockedInput id="profile-email" value={account?.email ?? ""} />
            </FormField>
            <FormField id="profile-role" label="Role">
              <LockedInput id="profile-role" value={roleLabel} className="capitalize" />
            </FormField>
          </div>
        </Card>

        {/* Restaurant — read-only. Editing lives on /store-settings, which owns
            the Restaurant record and its brand assets. */}
        <Card className="flex flex-col gap-5 p-6">
          <SectionHead
            title="Restaurant"
            right={
              <Button asChild variant="outline" className="h-10">
                <Link to="/store-settings">Manage in Store Settings</Link>
              </Button>
            }
          />
          {restaurant ? (
            <div className="flex items-center gap-3.5 rounded-2xl border border-ds-border-card p-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-ds-border bg-ds-n25">
                {restaurant.logo ? (
                  <img src={restaurant.logo} alt={`${restaurant.name} logo`} className="h-full w-full object-contain" />
                ) : (
                  <Store className="h-5 w-5 text-ds-text3" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold text-ds-text">{restaurant.name || "—"}</p>
                {/* The approval state as a chip rather than grey lowercase body
                    text, which read as a category label, not a verdict. */}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant={approvalBadge(restaurant.approvalStatus).variant}>
                    {approvalBadge(restaurant.approvalStatus).label}
                  </Badge>
                  {restaurant.address?.city ? (
                    <span className="text-sm text-ds-text3">
                      {restaurant.address.city}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-ds-text3">
              No restaurant yet — set one up in Store Settings.
            </p>
          )}
        </Card>

        {/* Save bar — the design's sticky status + save strip. */}
        <Card className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 px-6 py-4 shadow-e3 owner:shadow-e3">
          <span
            role="status"
            className={cn(
              "flex items-center gap-1.5 text-sm",
              status?.tone === "ok" ? "text-ds-s700" : "text-ds-e700",
            )}
          >
            {status?.tone === "ok" ? <Check className="h-4 w-4" /> : null}
            {status?.text ?? ""}
          </span>
          <Button
            type="submit"
            disabled={!dirty || !!nameError || !!phoneError || updateMutation.isPending}
          >
            {updateMutation.isPending ? "Saving…" : "Save Changes"}
          </Button>
        </Card>
      </form>
      <div className="mt-6">
        <ChangePasswordCard />
      </div>
    </DashboardLayout>
  );
}

const ERR_INPUT = "owner:border-ds-e500 owner:focus-visible:border-ds-e500 owner:focus-visible:ring-ds-e500";

// Design `.ss-ch`: card title with an optional action on the right.
function SectionHead({ title, right }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <h2 className="text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">{title}</h2>
      {right}
    </div>
  );
}

// Design `.ss-f`: label (red star when required), control, help/error line.
function FormField({ id, label, required, error, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="flex items-baseline gap-1 text-sm font-medium text-ds-text">
        {label}
        {required ? <i className="not-italic text-ds-e500">*</i> : null}
      </Label>
      {children}
      {error ? <p className="text-xs leading-[1.4] text-ds-e700">{error}</p> : null}
    </div>
  );
}

// Design's locked field: greyed pill with a lock at the right.
function LockedInput({ className, ...props }) {
  return (
    <div className="relative">
      <Input {...props} disabled className={cn("owner:pr-10 pr-10", className)} />
      <Lock aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ds-text3" />
    </div>
  );
}
