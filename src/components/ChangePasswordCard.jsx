// Profile → Change password: current password + new password (twice). The server keeps this
// session and signs every other device out.

import { useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PASSWORD_HINT, passwordError } from "@/lib/ownerPassword";
import { cn } from "@/lib/utils";

const EMPTY = { current: "", next: "", confirm: "" };
const ERR_INPUT = "owner:border-ds-e500 owner:focus-visible:border-ds-e500 owner:focus-visible:ring-ds-e500";

export default function ChangePasswordCard() {
  const { changePassword } = useOwnerAuth();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null); // { tone: "ok" | "error", text }
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((er) => ({ ...er, [key]: "" }));
    setStatus(null);
  };

  async function submit(e) {
    e.preventDefault();
    const next = {};
    if (!form.current) next.current = "Enter your current password";
    const pwErr = passwordError(form.next);
    if (pwErr) next.next = pwErr;
    else if (form.next === form.current) next.next = "Choose a password different from your current one";
    else if (form.confirm !== form.next) next.confirm = "Passwords don't match";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      await changePassword({ currentPassword: form.current, newPassword: form.next });
      setForm(EMPTY);
      setStatus({ tone: "ok", text: "Password changed. Other devices have been signed out." });
    } catch (err) {
      setStatus({ tone: "error", text: err.message ?? "Couldn't change the password" });
    } finally {
      setSaving(false);
    }
  }

  const field = (key, id, label, autoComplete) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-sm font-medium text-ds-text">{label}</Label>
      <Input
        id={id}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        value={form[key]}
        onChange={set(key)}
        aria-invalid={!!errors[key]}
        className={errors[key] ? ERR_INPUT : undefined}
      />
      {errors[key] ? <p className="text-xs leading-[1.4] text-ds-e700">{errors[key]}</p> : null}
    </div>
  );

  return (
    <Card id="change-password" className="scroll-mt-6 p-6">
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">Change password</h2>
            <p className="mt-1 text-sm text-ds-text3">{PASSWORD_HINT}</p>
          </div>
          <Button type="button" variant="outline" className="h-10" onClick={() => setShow((v) => !v)}>
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {show ? "Hide" : "Show"}
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {field("current", "password-current", "Current password", "current-password")}
          {field("next", "password-new", "New password", "new-password")}
          {field("confirm", "password-confirm", "Confirm new password", "new-password")}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span
            role="status"
            className={cn("flex items-center gap-1.5 text-sm", status?.tone === "ok" ? "text-ds-s700" : "text-ds-e700")}
          >
            {status?.tone === "ok" ? <Check className="h-4 w-4" /> : null}
            {status?.text ?? ""}
          </span>
          <Button type="submit" disabled={saving || !form.current || !form.next || !form.confirm}>
            {saving ? "Changing…" : "Change password"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
