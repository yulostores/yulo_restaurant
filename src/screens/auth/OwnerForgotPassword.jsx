// /owner/forgot-password — reset an owner password with a code sent to the login mobile.
// Step 1: mobile number → POST /owner/auth/forgot-password/request.
// Step 2: code + new password → POST /owner/auth/forgot-password/reset, then back to sign in.

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";

import { authApi } from "@/api/auth.api";
import { useOwnerUi } from "@/lib/ownerTheme";
import { PASSWORD_HINT, PHONE_RE, normalizePhone, passwordError } from "@/lib/ownerPassword";

const RESEND_SECONDS = 30;
const INPUT =
  "h-12 w-full rounded-full border border-ds-border bg-ds-n25 px-5 text-sm text-ds-text placeholder:text-ds-text3 outline-none transition-colors hover:border-ds-n500 focus:border-ds-p500 focus:bg-ds-n0 focus:ring-1 focus:ring-ds-p500";
const PRIMARY =
  "h-12 w-full rounded-full bg-ds-p500 text-sm font-semibold text-white shadow-e2-primary transition-[background-color,transform] hover:bg-ds-p700 active:scale-[0.98] disabled:opacity-40 disabled:shadow-none";

function FieldError({ message }) {
  return message ? <p className="mt-1.5 text-xs text-ds-e700">{message}</p> : null;
}

function maskPhone(phone) {
  return `+91 ${phone.slice(0, 2)}••• ••${phone.slice(-3)}`;
}

export default function OwnerForgotPassword() {
  useOwnerUi();
  const navigate = useNavigate();
  const location = useLocation();

  const [step, setStep] = useState("phone"); // "phone" | "reset"
  const [phone, setPhone] = useState(normalizePhone(location.state?.phone ?? ""));
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function sendCode() {
    setError("");
    setInfo("");
    if (!PHONE_RE.test(phone)) {
      setFieldErrors({ phone: "Enter a valid 10-digit mobile number" });
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const { data } = await authApi.ownerForgotPasswordRequest({ phone });
      setStep("reset");
      setResendIn(RESEND_SECONDS);
      setInfo(
        data.data?.devOtp
          ? `Test code: ${data.data.devOtp}`
          : `If ${maskPhone(phone)} is registered, a 6-digit code is on its way.`,
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function resetPassword(e) {
    e.preventDefault();
    setError("");
    const errors = {};
    if (!/^\d{6}$/.test(otp)) errors.otp = "Enter the 6-digit code";
    const pwErr = passwordError(password);
    if (pwErr) errors.password = pwErr;
    else if (confirm !== password) errors.confirm = "Passwords don't match";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setLoading(true);
    try {
      await authApi.ownerForgotPasswordReset({ phone, otp, newPassword: password });
      navigate("/owner/login", { replace: true, state: { passwordReset: true, phone } });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ds-bg px-6 py-12 font-sans">
      <div className="w-full max-w-[380px]">
        <Link
          to="/owner/login"
          state={{ phone }}
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-ds-text2 hover:text-ds-text"
        >
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>

        <div className="mb-7">
          <h1 className="text-[32px] font-bold leading-tight tracking-[-0.64px] text-ds-text">Reset password</h1>
          <p className="mt-1.5 text-base text-ds-text2">
            {step === "phone"
              ? "We'll send a code to the mobile number you sign in with."
              : "Enter the code we sent and choose a new password."}
          </p>
        </div>

        <div className="rounded-[20px] border border-ds-border-card bg-ds-card p-7 shadow-e1">
          {step === "phone" ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                sendCode();
              }}
            >
              <div>
                <label htmlFor="forgot-phone" className="mb-1.5 block text-sm font-medium text-ds-text">
                  Mobile Number
                </label>
                <input
                  id="forgot-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => {
                    setPhone(normalizePhone(e.target.value));
                    setFieldErrors({});
                  }}
                  className={INPUT}
                  autoFocus
                />
                <FieldError message={fieldErrors.phone} />
              </div>
              {error ? <ErrorBox text={error} /> : null}
              <button type="submit" disabled={loading} className={PRIMARY}>
                {loading ? "Sending…" : "Send code"}
              </button>
            </form>
          ) : (
            <form className="space-y-4" onSubmit={resetPassword}>
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-ds-n50 px-4 py-3 text-sm">
                <span className="text-ds-text2">{maskPhone(phone)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setStep("phone");
                    setOtp("");
                    setError("");
                    setInfo("");
                  }}
                  className="font-semibold text-ds-p700 hover:underline"
                >
                  Change
                </button>
              </div>
              {info ? <p role="status" className="text-sm text-ds-text2">{info}</p> : null}

              <div>
                <label htmlFor="forgot-otp" className="mb-1.5 block text-sm font-medium text-ds-text">
                  Code
                </label>
                <input
                  id="forgot-otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="6-digit code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                    setFieldErrors((f) => ({ ...f, otp: "" }));
                  }}
                  className={`${INPUT} tracking-[0.3em] tabular-nums`}
                  autoFocus
                />
                <FieldError message={fieldErrors.otp} />
                <div className="mt-2 text-right text-sm">
                  {resendIn > 0 ? (
                    <span className="text-ds-text3">Resend code in {resendIn}s</span>
                  ) : (
                    <button
                      type="button"
                      onClick={sendCode}
                      disabled={loading}
                      className="font-semibold text-ds-p700 hover:underline disabled:opacity-40"
                    >
                      Resend code
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="forgot-password" className="mb-1.5 block text-sm font-medium text-ds-text">
                  New password
                </label>
                <div className="relative">
                  <input
                    id="forgot-password"
                    type={showPw ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Min 8 chars, Aa, 1, #"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setFieldErrors((f) => ({ ...f, password: "", confirm: "" }));
                    }}
                    className={`${INPUT} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? "Hide password" : "Show password"}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ds-text3 hover:text-ds-text"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <FieldError message={fieldErrors.password} />
                ) : (
                  <p className="mt-1.5 text-xs text-ds-text3">{PASSWORD_HINT}</p>
                )}
              </div>

              <div>
                <label htmlFor="forgot-confirm" className="mb-1.5 block text-sm font-medium text-ds-text">
                  Confirm new password
                </label>
                <input
                  id="forgot-confirm"
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => {
                    setConfirm(e.target.value);
                    setFieldErrors((f) => ({ ...f, confirm: "" }));
                  }}
                  className={INPUT}
                />
                <FieldError message={fieldErrors.confirm} />
              </div>

              {error ? <ErrorBox text={error} /> : null}
              <button type="submit" disabled={loading} className={PRIMARY}>
                {loading ? "Saving…" : "Reset password"}
              </button>
              <p className="text-center text-xs text-ds-text3">
                You'll be signed out on every other device.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function ErrorBox({ text }) {
  return (
    <div role="alert" className="rounded-2xl bg-ds-e100 px-4 py-3 text-sm text-ds-e700">
      {text}
    </div>
  );
}
