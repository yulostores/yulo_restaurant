import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { authApi } from "@/api/auth.api";
import { useOwnerUi } from "@/lib/ownerTheme";
import offerIllustration from "@/assets/offer-illustration.svg";
import { PASSWORD_HINT, PHONE_RE, normalizePhone, passwordError } from "@/lib/ownerPassword";

// Keep in step with signupSchema in yulo_backend/server/routes/owner/auth.routes.js.
const NAME_MIN = 2;
const NAME_MAX = 60;
const RESEND_SECONDS = 30;
const maskPhone = (phone) => `+91 ${phone.slice(0, 2)}••• ••${phone.slice(-3)}`;

// `codeSentTo`: the number the last code went to. Changing the number needs a new code.
function validateSignup({ name, phone, password }, { otp, codeSentTo }) {
  const errors = {};
  const trimmed = name.trim();
  if (trimmed.length < NAME_MIN) errors.name = `Full name must be at least ${NAME_MIN} characters`;
  else if (trimmed.length > NAME_MAX) errors.name = `Full name must be at most ${NAME_MAX} characters`;
  if (!PHONE_RE.test(phone)) errors.phone = "Enter a valid 10-digit mobile number";
  else if (codeSentTo !== phone) errors.phone = "Verify your mobile number — tap Send code";
  else if (!/^\d{6}$/.test(otp)) errors.otp = "Enter the 6-digit code sent to your mobile";
  const pwErr = passwordError(password);
  if (pwErr) errors.password = pwErr;
  return errors;
}

function FieldError({ message }) {
  return message ? <p className="mt-1.5 text-xs text-ds-e700">{message}</p> : null;
}

export default function OwnerLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, signup } = useOwnerAuth();
  // Back from a password reset: say so, and keep the number they used.
  const resetDone = location.state?.passwordReset === true;
  useOwnerUi();

  const [mode, setMode]     = useState("login");
  const [form, setForm]     = useState({ name: "", email: "", password: "", phone: location.state?.phone ?? "" });
  const [error, setError]   = useState("");
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});

  // Sign up: the mobile number is verified with a 6-digit code before the account is created.
  const [otp, setOtp] = useState("");
  const [codeSentTo, setCodeSentTo] = useState("");
  const [codeInfo, setCodeInfo] = useState("");
  const [sending, setSending] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const codeSent = mode === "signup" && codeSentTo !== "" && codeSentTo === form.phone;

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function sendCode() {
    setError("");
    if (!PHONE_RE.test(form.phone)) {
      setFieldErrors((prev) => ({ ...prev, phone: "Enter a valid 10-digit mobile number" }));
      return;
    }
    setSending(true);
    try {
      const { data } = await authApi.ownerSignupRequestOtp({ phone: form.phone });
      setCodeSentTo(form.phone);
      setOtp("");
      setResendIn(RESEND_SECONDS);
      setFieldErrors((prev) => ({ ...prev, phone: "", otp: "" }));
      setCodeInfo(
        data.data?.devOtp
          ? `Test code: ${data.data.devOtp}`
          : `Code sent to ${maskPhone(form.phone)}`,
      );
    } catch (err) {
      setFieldErrors((prev) => ({ ...prev, phone: err.message }));
    } finally {
      setSending(false);
    }
  }

  function handleChange(e) {
    const { name, value } = e.target;
    // Phone: digits only. A pasted "+91 98765-43210" is reduced to its 10-digit number.
    const next = name === "phone" ? normalizePhone(value) : value;
    setForm((prev) => ({ ...prev, [name]: next }));
    if (fieldErrors[name]) setFieldErrors((prev) => ({ ...prev, [name]: "" }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    // The mobile number is the login for both sign in and sign up.
    const errors =
      mode === "signup"
        ? validateSignup(form, { otp, codeSentTo })
        : PHONE_RE.test(form.phone)
          ? {}
          : { phone: "Enter a valid 10-digit mobile number" };
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setLoading(true);
    try {
      if (mode === "login") {
        await login({ phone: form.phone, password: form.password });
      } else {
        await signup({
          name: form.name,
          email: form.email,
          password: form.password,
          phone: form.phone,
          otp,
        });
      }
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen font-sans">

      {/* ── Left brand panel ── */}
      <div
        className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-[#d9480f] p-12 lg:flex owner-dark:bg-[#c2410c]"
      >
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div className="grid h-8 w-8 place-items-center rounded-[10px] bg-white text-base font-bold text-[#d9480f]">
            Y
          </div>
          <span className="text-lg font-bold tracking-tight text-white">Yulo Stores</span>
        </div>

        {/* Hero text */}
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-white/80">
            Owner Portal
          </p>
          <h2 className="text-[32px] font-bold leading-snug text-white">
            Run your restaurant<br />
            <span className="text-[#FDEEE6]">with confidence.</span>
          </h2>
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/80">
            Manage your menu, track live orders, and keep your kitchen team
            in sync — all from one place.
          </p>

          {/* Feature pills */}
          <div className="mt-8 flex flex-wrap gap-2">
            {["Live Orders", "Menu Management", "Staff Control", "Analytics"].map((f) => (
              <span
                key={f}
                className="rounded-full border border-white/30 px-3 py-1 text-xs font-medium text-white/90"
              >
                {f}
              </span>
            ))}
          </div>
        </div>

        <img
          src={offerIllustration}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 bottom-16 h-[210px] w-[230px] opacity-95"
        />
        <p className="text-xs text-white/60">© {new Date().getFullYear()} Yulo Stores</p>
      </div>

      {/* ── Right form panel ── */}
      <div className="flex flex-1 flex-col items-center justify-center bg-ds-bg px-6 py-12">

        {/* Mobile logo */}
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <div
            className="h-7 w-7 rounded-lg bg-ds-p700"
          />
          <span className="text-lg font-bold text-ds-text">Yulo Stores</span>
        </div>

        <div className="w-full max-w-[360px]">

          {/* Heading */}
          <div className="mb-7">
            <h1 className="text-[32px] font-bold leading-tight tracking-[-0.64px] text-ds-text">
              {mode === "login" ? "Welcome back" : "Create account"}
            </h1>
            <p className="mt-1.5 text-base text-ds-text2">
              {mode === "login"
                ? "Sign in to your owner account"
                : "Get started with your restaurant"}
            </p>
          </div>

          {/* Card */}
          <div className="rounded-[20px] border border-ds-border-card bg-ds-card p-7 shadow-e1">

            {/* Toggle */}
            <div className="mb-6 flex rounded-full bg-ds-n75 p-1">
              {["login", "signup"].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setMode(m); setError(""); setFieldErrors({}); }}
                  className={`h-10 flex-1 rounded-full text-sm font-semibold transition-colors ${
                    mode === m
                      ? "bg-ds-p500 text-white"
                      : "text-ds-text2 hover:text-ds-text"
                  }`}
                >
                  {m === "login" ? "Sign In" : "Sign Up"}
                </button>
              ))}
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              {mode === "signup" && (
                <div>
                  <label htmlFor="owner-login-name" className="mb-1.5 block text-sm font-medium text-ds-text">
                    Full Name
                  </label>
                  <input
                    id="owner-login-name"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Your name"
                    required
                    minLength={NAME_MIN}
                    maxLength={NAME_MAX}
                    className="h-12 w-full rounded-full border border-ds-border bg-ds-n25 px-5 text-sm text-ds-text placeholder:text-ds-text3 outline-none transition-colors hover:border-ds-n500 focus:border-ds-p500 focus:bg-ds-n0 focus:ring-1 focus:ring-ds-p500"
                  />
                  <FieldError message={fieldErrors.name} />
                </div>
              )}

              <div>
                <label htmlFor="owner-login-phone" className="mb-1.5 block text-sm font-medium text-ds-text">
                  Mobile Number
                </label>
                <div className="relative">
                <input
                  id="owner-login-phone"
                  name="phone"
                  type="tel"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="9876543210"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  required
                  className={`h-12 w-full rounded-full border border-ds-border bg-ds-n25 px-5 text-sm text-ds-text placeholder:text-ds-text3 outline-none transition-colors hover:border-ds-n500 focus:border-ds-p500 focus:bg-ds-n0 focus:ring-1 focus:ring-ds-p500 ${mode === "signup" ? "pr-32" : ""}`}
                />
                  {mode === "signup" ? (
                    <button
                      type="button"
                      onClick={sendCode}
                      disabled={sending || (codeSent && resendIn > 0)}
                      className="absolute right-1.5 top-1/2 h-9 -translate-y-1/2 rounded-full bg-ds-p50 px-4 text-xs font-semibold text-ds-p700 transition-colors hover:bg-ds-p100 disabled:bg-transparent disabled:text-ds-text3"
                    >
                      {sending
                        ? "Sending…"
                        : codeSent
                          ? resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"
                          : "Send code"}
                    </button>
                  ) : null}
                </div>
                <FieldError message={fieldErrors.phone} />
              </div>

              {codeSent ? (
                <div>
                  <label htmlFor="owner-signup-otp" className="mb-1.5 block text-sm font-medium text-ds-text">
                    Verification code
                  </label>
                  <input
                    id="owner-signup-otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="6-digit code"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => {
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                      setFieldErrors((prev) => ({ ...prev, otp: "" }));
                    }}
                    className="h-12 w-full rounded-full border border-ds-border bg-ds-n25 px-5 text-sm tabular-nums tracking-[0.3em] text-ds-text placeholder:tracking-normal placeholder:text-ds-text3 outline-none transition-colors hover:border-ds-n500 focus:border-ds-p500 focus:bg-ds-n0 focus:ring-1 focus:ring-ds-p500"
                  />
                  {fieldErrors.otp ? (
                    <FieldError message={fieldErrors.otp} />
                  ) : (
                    <p role="status" className="mt-1.5 text-xs text-ds-text3">{codeInfo}</p>
                  )}
                </div>
              ) : null}

              {mode === "signup" && (
                <div>
                  <label htmlFor="owner-login-email" className="mb-1.5 block text-sm font-medium text-ds-text">
                    Email
                  </label>
                  <input
                    id="owner-login-email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="owner@restaurant.com"
                    required
                    className="h-12 w-full rounded-full border border-ds-border bg-ds-n25 px-5 text-sm text-ds-text placeholder:text-ds-text3 outline-none transition-colors hover:border-ds-n500 focus:border-ds-p500 focus:bg-ds-n0 focus:ring-1 focus:ring-ds-p500"
                  />
                </div>
              )}

              <div>
                <label htmlFor="owner-login-password" className="mb-1.5 block text-sm font-medium text-ds-text">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="owner-login-password"
                    name="password"
                    type={showPw ? "text" : "password"}
                    value={form.password}
                    onChange={handleChange}
                    placeholder={mode === "signup" ? "Min 8 chars, Aa, 1, #" : "Your password"}
                    required
                    className="h-12 w-full rounded-full border border-ds-border bg-ds-n25 px-5 pr-12 text-sm text-ds-text placeholder:text-ds-text3 outline-none transition-colors hover:border-ds-n500 focus:border-ds-p500 focus:bg-ds-n0 focus:ring-1 focus:ring-ds-p500"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ds-text3 hover:text-ds-text"
                  >
                    {showPw ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    )}
                  </button>
                </div>
                {mode === "signup" && !fieldErrors.password && (
                  <p className="mt-1.5 text-xs text-ds-text3">
                    {PASSWORD_HINT}
                  </p>
                )}
                <FieldError message={fieldErrors.password} />
              </div>

              {resetDone && mode === "login" && !error ? (
                <div role="status" className="rounded-2xl bg-ds-s100 px-4 py-3 text-sm text-ds-s700">
                  Password reset. Sign in with your new password.
                </div>
              ) : null}

              {error && (
                <div className="flex items-start gap-2.5 rounded-2xl bg-ds-e100 px-4 py-3">
                  <svg className="mt-0.5 h-4 w-4 shrink-0 text-ds-e700" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                  <p className="text-sm text-ds-e700">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 h-12 w-full rounded-full bg-ds-p500 text-sm font-semibold text-white shadow-e2-primary transition-[background-color,transform] hover:bg-ds-p700 active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
              >
                {loading
                  ? mode === "login" ? "Signing in…" : "Creating account…"
                  : mode === "login" ? "Sign in" : "Create account"}
              </button>

              {mode === "login" ? (
                <p className="text-center">
                  <Link
                    to="/owner/forgot-password"
                    state={{ phone: form.phone }}
                    className="text-sm font-semibold text-ds-p700 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </p>
              ) : null}
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-ds-text3">
            Are you staff?{" "}
            <a href="/staff/login" className="font-semibold text-ds-p700 hover:underline">
              Staff portal →
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
