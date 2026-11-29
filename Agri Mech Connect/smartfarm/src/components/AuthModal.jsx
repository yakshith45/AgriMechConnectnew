import React, { useEffect, useState } from "react";
import { ShieldCheck, Tractor, User, X } from "lucide-react";
import { SULLIA_HUBS } from "../data/machineryData";
import { classicPortalUrl, loginAccount, registerAccount } from "../services/api";

export default function AuthModal({ isOpen, initialMode = "login", onClose, onAuthenticated }) {
  const [mode, setMode] = useState(initialMode);
  const [role, setRole] = useState("farmer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [hubId, setHubId] = useState(SULLIA_HUBS[0].id);
  const [termsAccepted, setTermsAccepted] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg("");
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const selectedHub = SULLIA_HUBS.find((h) => h.id === hubId) || SULLIA_HUBS[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        const res = await loginAccount({ email: email.trim(), password });
        if (res?.user?.role === "admin") {
          onClose();
          window.location.assign(classicPortalUrl("admin-dashboard.html"));
          return;
        }
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await registerAccount({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          role,
          farmLocation: selectedHub.name,
          farmLatitude: selectedHub.lat,
          farmLongitude: selectedHub.lng,
          termsAccepted,
        });
        onAuthenticated(res.user);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err.message || "Authentication failed. Please check details.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041A0F]/80 p-4 backdrop-blur-sm animate-fade-in-scale"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-emerald-400/25 bg-[#072617] p-6 sm:p-7 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex gap-2 rounded-full bg-[#041A0F] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setErrorMsg("");
            }}
            className={`flex-1 rounded-full py-2 text-xs font-extrabold transition cursor-pointer ${mode === "login" ? "bg-[#16A34A] text-white" : "text-emerald-200 hover:text-white"
              }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setErrorMsg("");
            }}
            className={`flex-1 rounded-full py-2 text-xs font-extrabold transition cursor-pointer ${mode === "register" ? "bg-[#FACC15] text-[#052E16]" : "text-emerald-200 hover:text-white"
              }`}
          >
            Create Account
          </button>
        </div>

        <h3 id="auth-modal-title" className="font-display text-2xl font-extrabold">
          {mode === "login" ? "Welcome Back to SmartFarm" : "Join Sullia Equipment Network"}
        </h3>
        <p className="mt-1 text-xs text-emerald-200/80">
          Connected to AgriMachConnect PostgreSQL authentication.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === "register" && (
            <>
              <div>
                <span className="block text-[11px] font-bold tracking-wider text-emerald-200 uppercase">
                  Select Permanent Account Role *
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole("farmer")}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition cursor-pointer ${role === "farmer"
                        ? "border-[#4ADE80] bg-[#16A34A]/30 text-white"
                        : "border-white/15 bg-white/5 text-emerald-100"
                      }`}
                  >
                    <User className="h-4 w-4 text-[#4ADE80]" /> Farmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole("owner")}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition cursor-pointer ${role === "owner"
                        ? "border-[#FACC15] bg-[#FACC15]/20 text-[#FACC15]"
                        : "border-white/15 bg-white/5 text-emerald-100"
                      }`}
                  >
                    <Tractor className="h-4 w-4 text-[#FACC15]" /> Owner
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-200">Full Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ramesh Gowda"
                  className="mt-1 w-full rounded-xl border border-white/20 bg-[#0D3922] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#FACC15] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-emerald-200">Mobile (10-digit) *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="mt-1 w-full rounded-xl border border-white/20 bg-[#0D3922] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#FACC15] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-emerald-200">Sullia Zone *</label>
                  <select
                    value={hubId}
                    onChange={(e) => setHubId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/20 bg-[#0D3922] px-3 py-2.5 text-xs font-semibold text-white focus:border-[#FACC15] focus:outline-none"
                  >
                    {SULLIA_HUBS.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-emerald-200">Email Address *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="farmer@example.com"
              className="mt-1 w-full rounded-xl border border-white/20 bg-[#0D3922] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#FACC15] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-emerald-200">Password *</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-xl border border-white/20 bg-[#0D3922] px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#FACC15] focus:outline-none"
            />
          </div>

          {mode === "register" && (
            <label className="flex items-start gap-2 text-xs text-emerald-100/85 cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                required
                className="mt-0.5 accent-[#FACC15]"
              />
              <span>I agree to AgriMachConnect Terms &amp; Privacy Guard Policy.</span>
            </label>
          )}

          {errorMsg && (
            <p role="alert" className="rounded-xl bg-red-500/20 px-3.5 py-2 text-xs font-bold text-red-200">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-[#FACC15] py-3 text-sm font-extrabold text-[#052E16] shadow-lg transition hover:bg-[#FDE047] cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? "Please wait..."
              : mode === "login"
                ? "Sign In to SmartFarm"
                : "Create Account & Continue"}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3.5 text-xs text-emerald-200/80">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" /> Google &amp; Classic Login
          </span>
          <a
            href={classicPortalUrl("login.html")}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-[#FACC15] hover:underline"
          >
            Full Auth Portal ↗
          </a>
        </div>
      </div>
    </div>
  );
}