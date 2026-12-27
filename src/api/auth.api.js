import client, { assertPortal } from "./client";

// Each portal has its OWN login endpoint (API.md § Authentication). A token
// minted by one portal is only usable for that portal's role, and each login
// endpoint rejects credentials belonging to another role with
// 401 INVALID_CREDENTIALS — never a "wrong role" error.
//
//   Customer        POST /api/auth/login
//   Restaurant owner POST /api/owner/auth/login
//   Staff (PIN)     POST /api/staff/auth/login
//
// The platform admin portal is a separate app (yulo_super_admin) and is not
// served from this client.
//
// /api/auth/refresh and /api/auth/logout are shared across customer/owner,
// but each portal has its OWN httpOnly refresh cookie (server/utils/refreshCookie.js)
// because cookies ignore the port and the portals share one browser jar.
//   refresh — name the cookie with ?portal=. Omitting it makes the server fall
//             back to the pre-split shared cookie, find nothing, and answer
//             401 INVALID_TOKEN "No refresh token".
//   logout  — authenticated, so the server picks the cookie from req.user.role.

export const authApi = {
  // ── Shared (customer / owner) ──────────────────────────────────────────
  // Prefer refreshSession() from api/client — it is single-flight, retries
  // transient failures and tells an expired session apart from a flaky one.
  refresh: (portal) => client.post(`/auth/refresh?portal=${assertPortal(portal)}`),
  logout:  () => client.post("/auth/logout"),

  // ── Customer ────────────────────────────────────────────────────────────
  // Always creates a `customer` account — there is no `role` field.
  customerSignup: ({ name, email, password }) =>
    client.post("/auth/signup", { name, email, password }),
  customerLogin: ({ email, password }) =>
    client.post("/auth/login", { email, password }),

  // Customer phone/OTP login. `devOtp` is present in the response outside
  // production only.
  customerOtpSend: ({ phone }) =>
    client.post("/auth/customer/otp/send", { phone }),
  customerOtpVerify: ({ phone, code, tosAccepted }) =>
    client.post("/auth/customer/otp/verify", { phone, code, tosAccepted }),

  // ── Restaurant owner ────────────────────────────────────────────────────
  // Sign up verifies the mobile number first: request a code, then send it with the signup.
  ownerSignupRequestOtp: ({ phone }) => client.post("/owner/auth/signup/request-otp", { phone }),
  ownerSignup: ({ name, email, password, phone, otp }) =>
    client.post("/owner/auth/signup", { name, email, password, phone, otp }),
  ownerLogin: ({ phone, password }) =>
    client.post("/owner/auth/login", { phone, password }),
  ownerLogout: () => client.post("/owner/auth/logout"),
  // Forgot password: a code to the login mobile, then the new password. `devOtp` comes back
  // outside production only.
  ownerForgotPasswordRequest: ({ phone }) =>
    client.post("/owner/auth/forgot-password/request", { phone }),
  ownerForgotPasswordReset: ({ phone, otp, newPassword }) =>
    client.post("/owner/auth/forgot-password/reset", { phone, otp, newPassword }),
  // Signed in. Returns a fresh accessToken; every other session is signed out.
  ownerChangePassword: ({ currentPassword, newPassword }) =>
    client.post("/owner/auth/change-password", { currentPassword, newPassword }),

  // ── Staff (phone + OTP) ─────────────────────────────────────────────────
  // _staff: true tells the interceptor to attach the staff token, not the
  // owner access token. Login and the restaurant picker need no token.
  //
  // Staff sign in with the phone number the owner registered for them in /staff
  // (StaffManagement) and a one-time code sent to it. The same number can be staff
  // at more than one restaurant, so restaurantId is part of every login — which is
  // why the picker comes first on the login screen. A session lasts exactly 24h
  // (`expiresAt` in the verify response) and is never refreshed.
  staffRestaurantSearch: ({ q, lat, lng, signal }) =>
    client.get("/staff/auth/restaurants", {
      params: { q, ...(lat != null && lng != null ? { lat, lng } : {}) },
      signal,
    }),
  // Phone + the 4-digit PIN the owner set in Staff Management.
  staffLogin: ({ restaurantId, phone, pin }) =>
    client.post("/staff/auth/login", { restaurantId, phone, pin }),
  // Re-validates the localStorage token on boot: it outlives deactivation and
  // restaurant suspension, so the cached profile alone is not proof of a session.
  staffSession: () => client.get("/staff/auth/me", { _staff: true }),
  staffLogout: () => client.post("/staff/auth/logout", {}, { _staff: true }),
};
