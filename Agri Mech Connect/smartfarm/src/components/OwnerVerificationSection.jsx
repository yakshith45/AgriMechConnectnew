import React from "react";
import {
  BadgeCheck,
  Clock,
  IndianRupee,
  Lock,
  MapPin,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

const VERIFICATION_STEPS = [
  {
    icon: UserCheck,
    badge: "Step 01 · Identity & RC Check",
    title: "100% Verified Local Owners",
    description:
      "Every tractor, tiller, sprayer, and drone owner undergoes Sullia regional identity checks and equipment condition validation before going live.",
  },
  {
    icon: Lock,
    badge: "Step 02 · Privacy Guard",
    title: "Phone Shield Until Confirmation",
    description:
      "Owner mobile numbers and exact pickup garage PINs remain completely hidden to public browsers and only unlock after an owner accepts your booking.",
  },
  {
    icon: Clock,
    badge: "Step 03 · Fair Flexibility",
    title: "< 2 Hr Penalty-Free Cancel",
    description:
      "Rain or harvest delay? Cancel any pending request within 2 hours of booking submission directly with zero cancellation fees.",
  },
  {
    icon: IndianRupee,
    badge: "Step 04 · Direct Settlement",
    title: "₹0 Platform Booking Fee",
    description:
      "SmartFarm adds zero percentage markup on hourly or daily machine rates. Farmers settle directly with owners upon equipment hand-off.",
  },
];

export default function OwnerVerificationSection({ onOpenListModal, onExploreMachinery }) {
  return (
    <section
      id="services"
      className="relative overflow-hidden bg-[#062817] py-16 sm:py-20 text-white"
      aria-labelledby="verification-heading"
    >
      {/* Subtle radial glow accents matching green + yellow aesthetic */}
      <div
        className="pointer-events-none absolute -top-28 -right-24 h-80 w-80 rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(circle, #16A34A 0%, transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute -bottom-28 -left-24 h-80 w-80 rounded-full opacity-15 blur-3xl"
        style={{ background: "radial-gradient(circle, #FACC15 0%, transparent 70%)" }}
      />

      <div className="relative z-10 mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left Narrative + Owner Onboarding CTA */}
          <div className="lg:col-span-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-[#0D3C22] px-4 py-1.5 text-xs font-bold tracking-wider text-[#86EFAC] uppercase">
              <BadgeCheck className="h-4 w-4 text-[#38BDF8]" />
              <span>Owner Verification &amp; Protection</span>
            </span>

            <h2
              id="verification-heading"
              className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl"
            >
              Built on Verified Local Trust in{" "}
              <span className="text-[#FACC15]">Sullia &amp; Bellare</span>
            </h2>

            <p className="mt-4 text-sm sm:text-base leading-relaxed text-emerald-100/85">
              SmartFarm removes middlemen while enforcing strict community safeguards: permanent
              Farmer &amp; Owner role accounts, verified 25 km Sullia taluk boundaries, and
              automated Privacy Guard protection for every rental.
            </p>

            {/* Sample Verified Owner Seal Card */}
            <div className="mt-6 rounded-2xl border border-emerald-400/30 bg-[#0D371F]/90 p-5 shadow-xl backdrop-blur-md">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16A34A]/25 ring-1 ring-[#4ADE80]/50">
                    <ShieldCheck className="h-6 w-6 text-[#4ADE80]" />
                  </div>
                  <div>
                    <p className="font-display text-base font-bold text-white">
                      Verified Sullia Fleet Seal
                    </p>
                    <p className="text-xs font-medium text-[#86EFAC]">
                      25 km radius • Direct owner inspection
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#FACC15] px-3 py-1 text-xs font-extrabold text-[#052E16]">
                  100% Checked
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 text-xs text-emerald-100/90">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1">
                  <MapPin className="h-3.5 w-3.5 text-[#FACC15]" /> Sullia Hub Audited
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1">
                  <Lock className="h-3.5 w-3.5 text-[#4ADE80]" /> Encrypted Contact Guard
                </span>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenListModal}
                className="rounded-full bg-[#FACC15] px-6 py-3 text-sm font-extrabold text-[#052E16] shadow-lg transition hover:bg-[#FDE047] cursor-pointer"
              >
                Become a Verified Owner ↗
              </button>
              <button
                type="button"
                onClick={onExploreMachinery}
                className="rounded-full border border-white/25 bg-white/10 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/15 cursor-pointer"
              >
                Browse Verified Fleet
              </button>
            </div>
          </div>

          {/* Right 4 Verification Feature Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {VERIFICATION_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="group rounded-2xl border border-white/15 bg-white p-6 text-[#072617] shadow-lg transition-all duration-200 hover:-translate-y-1 hover:border-[#FACC15]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D] transition-colors group-hover:bg-[#16A34A] group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-[#F4F8F4] px-3 py-1 text-[11px] font-bold text-[#14532D]">
                      {step.badge}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-lg font-extrabold text-[#072617]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#3E5B4B]">{step.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

