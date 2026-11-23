import React, { useState } from "react";
import { Calculator, CheckCircle2, IndianRupee } from "lucide-react";
import { RENTAL_PRICING_TIERS } from "../data/machineryData";

export default function RentalPricingSection({ onSelectCategory }) {
  const [selectedTierIdx, setSelectedTierIdx] = useState(0);
  const [billingMode, setBillingMode] = useState("day");
  const [units, setUnits] = useState(2);

  const activeTier = RENTAL_PRICING_TIERS[selectedTierIdx] || RENTAL_PRICING_TIERS[0];
  const unitPrice = billingMode === "day" ? activeTier.dailyRate : activeTier.hourlyRate;
  const totalEstimate = unitPrice * units;

  return (
    <section
      className="bg-white py-16 sm:py-20 border-b border-emerald-950/10"
      aria-labelledby="pricing-heading"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3.5 py-1 text-xs font-extrabold tracking-wider text-amber-900 uppercase">
              <IndianRupee className="h-3.5 w-3.5" />
              <span>Transparent Rental Pricing</span>
            </span>
            <h2
              id="pricing-heading"
              className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#072617] sm:text-4xl"
            >
              Fair Village Rates. ₹0 Booking Fee.
            </h2>
            <p className="mt-2 max-w-2xl text-sm sm:text-base text-[#3A5747]">
              Standardized hourly and daily machinery tariffs calibrated for Dakshina Kannada plots.
              Estimate your exact rental cost before booking.
            </p>
          </div>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: 4 Tier Comparison Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {RENTAL_PRICING_TIERS.map((tier, idx) => {
              const isSelected = idx === selectedTierIdx;
              return (
                <div
                  key={tier.category}
                  onClick={() => setSelectedTierIdx(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedTierIdx(idx);
                    }
                  }}
                  className={`flex flex-col justify-between rounded-2xl border p-5 transition-all cursor-pointer ${
                    isSelected
                      ? "border-[#16A34A] bg-[#F2FBF4] shadow-[0_12px_30px_rgba(22,163,74,0.12)] ring-2 ring-[#16A34A]/25"
                      : "border-emerald-950/10 bg-[#F8FBF8] hover:border-emerald-600/40"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <img
                        src={tier.image}
                        alt={tier.category}
                        className="h-14 w-14 rounded-xl object-cover border border-emerald-950/10"
                      />
                      <div>
                        <h3 className="font-display text-base font-extrabold text-[#072617]">
                          {tier.category}
                        </h3>
                        <p className="text-xs font-medium text-[#466353]">{tier.bestFor}</p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-baseline justify-between border-t border-emerald-950/10 pt-3.5">
                      <div>
                        <span className="font-display text-2xl font-extrabold text-[#072617]">
                          ₹{tier.dailyRate.toLocaleString("en-IN")}
                        </span>
                        <span className="text-xs font-semibold text-[#466353]"> / day</span>
                      </div>
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#15803D] ring-1 ring-emerald-900/10">
                        ₹{tier.hourlyRate}/hr
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#2F4D3D]">{tier.unitNote}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCategory(tier.categoryId);
                      }}
                      className="shrink-0 font-extrabold text-[#15803D] hover:underline cursor-pointer"
                    >
                      Filter →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Interactive Live Rental Estimator */}
          <div className="rounded-3xl border border-emerald-900/15 bg-[#072617] p-6 sm:p-8 text-white shadow-xl lg:col-span-5">
            <div className="flex items-center gap-2.5 text-[#FACC15]">
              <Calculator className="h-5 w-5" />
              <span className="text-xs font-extrabold tracking-wider uppercase">
                Instant Cost Calculator
              </span>
            </div>

            <h3 className="mt-2 font-display text-2xl font-extrabold">
              Estimate Your Farm Rental
            </h3>

            {/* Equipment Type Selector */}
            <div className="mt-5">
              <label
                htmlFor="calc-tier"
                className="block text-xs font-bold tracking-wide text-emerald-200 uppercase"
              >
                Equipment Category
              </label>
              <select
                id="calc-tier"
                value={selectedTierIdx}
                onChange={(e) => setSelectedTierIdx(Number(e.target.value))}
                className="mt-2 w-full rounded-xl border border-white/20 bg-[#0D3922] px-4 py-3 text-sm font-semibold text-white focus:border-[#FACC15] focus:outline-none cursor-pointer"
              >
                {RENTAL_PRICING_TIERS.map((tier, idx) => (
                  <option key={tier.category} value={idx}>
                    {tier.category} — ₹{tier.dailyRate}/day
                  </option>
                ))}
              </select>
            </div>

            {/* Hourly vs Daily Switcher */}
            <div className="mt-4">
              <span className="block text-xs font-bold tracking-wide text-emerald-200 uppercase">
                Billing Basis
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-[#041A0F] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setBillingMode("day");
                    setUnits((u) => Math.min(u, 7));
                  }}
                  className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                    billingMode === "day"
                      ? "bg-[#FACC15] text-[#052E16]"
                      : "text-emerald-100 hover:bg-white/10"
                  }`}
                >
                  Daily Rate (₹{activeTier.dailyRate})
                </button>
                <button
                  type="button"
                  onClick={() => setBillingMode("hour")}
                  className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                    billingMode === "hour"
                      ? "bg-[#FACC15] text-[#052E16]"
                      : "text-emerald-100 hover:bg-white/10"
                  }`}
                >
                  Hourly Rate (₹{activeTier.hourlyRate})
                </button>
              </div>
            </div>

            {/* Duration Slider */}
            <div className="mt-5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-emerald-200 uppercase">
                  Duration ({billingMode === "day" ? "Days" : "Hours"})
                </span>
                <span className="rounded-full bg-[#16A34A] px-3 py-0.5 text-white">
                  {units} {billingMode === "day" ? (units === 1 ? "Day" : "Days") : units === 1 ? "Hour" : "Hours"}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={billingMode === "day" ? 7 : 10}
                value={units}
                onChange={(e) => setUnits(Number(e.target.value))}
                aria-label="Rental duration"
                className="mt-2.5 w-full accent-[#FACC15] cursor-pointer"
              />
            </div>

            {/* Total Cost Summary */}
            <div className="mt-6 rounded-2xl border border-emerald-400/25 bg-[#0D3922] p-4">
              <div className="flex items-center justify-between text-xs text-emerald-200">
                <span>Platform Commission Fee</span>
                <span className="font-bold text-[#4ADE80]">₹0 (Zero Fee)</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between border-t border-white/10 pt-2.5">
                <span className="text-sm font-semibold text-white">Estimated Rental Total</span>
                <span className="font-display text-3xl font-extrabold text-[#FACC15]">
                  ₹{totalEstimate.toLocaleString("en-IN")}
                </span>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-100/80">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                Direct payment on pickup • Cancel free within 2 hours
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSelectCategory(activeTier.categoryId)}
              className="mt-5 w-full rounded-full bg-[#FACC15] py-3.5 text-sm font-extrabold text-[#052E16] shadow-lg transition hover:bg-[#FDE047] cursor-pointer"
            >
              Find Available {activeTier.category.split(" ")[0]} Near You →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

