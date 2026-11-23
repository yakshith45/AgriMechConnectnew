import React, { useState } from "react";
import { ArrowUpRight, CheckCircle2, Sprout, Tractor, Users } from "lucide-react";

const METRICS = [
  { value: "10K+", label: "Trusted Farmers Network" },
  { value: "150+", label: "Registered Local Machines" },
  { value: "25 km", label: "Sullia Service Radius" },
  { value: "₹0", label: "Platform Booking Fee" },
];

const FARMER_STEPS = [
  {
    step: "01",
    title: "Search Near Your Plot",
    text: "Confirm your Sullia location within 25 km and browse verified tractors, power tillers, adike sprayers, or drones.",
  },
  {
    step: "02",
    title: "Select Dates & Transparent Rate",
    text: "Review equipment hours, calculate exact daily/hourly charges, and submit a booking with zero platform markup.",
  },
  {
    step: "03",
    title: "Navigate via GPS & Work",
    text: "Once accepted by the owner, unlock direct phone contact and launch GPS turn-by-turn pickup navigation.",
  },
];

const OWNER_STEPS = [
  {
    step: "01",
    title: "List Your Machinery in Minutes",
    text: "Add photos, horsepower/capacity specs, daily or hourly rate, and Sullia pickup pin location.",
  },
  {
    step: "02",
    title: "Protected Contact Until Accepted",
    text: "Your phone number stays shielded by SmartFarm Privacy Guard until you review and approve a booking.",
  },
  {
    step: "03",
    title: "Keep 100% of Rental Earnings",
    text: "Settle transparently with farmers at hand-off. Turn idle machinery seasons into steady village income.",
  },
];

export default function AboutSection({ onExploreMachinery, onOpenListModal }) {
  const [workflowTab, setWorkflowTab] = useState("farmers");
  const steps = workflowTab === "farmers" ? FARMER_STEPS : OWNER_STEPS;

  return (
    <section
      id="about"
      className="bg-white py-16 sm:py-20 border-b border-emerald-950/10"
      aria-labelledby="about-heading"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        {/* Top Metrics Strip */}
        <div className="grid grid-cols-2 gap-4 rounded-3xl bg-[#072617] p-6 sm:p-8 text-white shadow-xl lg:grid-cols-4">
          {METRICS.map((metric) => (
            <div
              key={metric.label}
              className="rounded-2xl border border-white/10 bg-[#0D3922]/80 px-4 py-5 text-center"
            >
              <p className="font-display text-3xl sm:text-4xl font-extrabold text-[#FACC15]">
                {metric.value}
              </p>
              <p className="mt-1 text-xs sm:text-sm font-semibold text-emerald-100/85">
                {metric.label}
              </p>
            </div>
          ))}
        </div>

        {/* Main About Split */}
        <div className="mt-14 grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#DCFCE7] px-3.5 py-1 text-xs font-extrabold tracking-wider text-[#14532D] uppercase">
              <Sprout className="h-3.5 w-3.5" />
              <span>About SmartFarm · AgriMachConnect</span>
            </span>

            <h2
              id="about-heading"
              className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#072617] sm:text-4xl"
            >
              Shared Equipment. Stronger Harvests Across Karnataka.
            </h2>

            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#365343]">
              Built specifically for Dakshina Kannada farmers and rural machinery owners around
              Sullia, Bellare, Jalsoor, and Guthigar, SmartFarm makes expensive tractors, wet paddy
              tillers, tall arecanut sprayers, and spraying drones affordable on demand.
            </p>

            <ul className="mt-5 space-y-2.5 text-sm font-medium text-[#1D402C]">
              {[
                "Support Local Agriculture by keeping machinery revenue inside rural taluks",
                "Permanent verified Farmer and Machinery Owner roles with audit integrity",
                "Conflict-checked date calendars preventing double bookings automatically",
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#16A34A]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onExploreMachinery}
                className="inline-flex items-center gap-2 rounded-full bg-[#16A34A] px-6 py-3 text-sm font-bold text-white shadow transition hover:bg-[#15803D] cursor-pointer"
              >
                <Tractor className="h-4 w-4" />
                <span>Browse Machinery</span>
              </button>
              <button
                type="button"
                onClick={onOpenListModal}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-950/15 bg-[#F4F8F4] px-6 py-3 text-sm font-bold text-[#072617] transition hover:bg-[#DCFCE7] cursor-pointer"
              >
                <span>Add Equipment</span>
                <ArrowUpRight className="h-4 w-4 text-[#16A34A]" />
              </button>
            </div>
          </div>

          {/* Right Realistic Field Showcase Collage */}
          <div className="lg:col-span-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="overflow-hidden rounded-3xl border border-emerald-950/10 shadow-lg">
                <img
                  src="/images/Golden Hour Tractor in Farmland.png"
                  alt="Tractor cultivating soil during golden hour"
                  loading="lazy"
                  className="h-60 w-full object-cover transition-transform duration-500 hover:scale-105"
                />
              </div>
              <div className="mt-6 overflow-hidden rounded-3xl border border-emerald-950/10 shadow-lg">
                <img
                  src="/images/All Machinery_ Modern Farm Lineup.png"
                  alt="Complete agricultural machinery lineup in green farm"
                  loading="lazy"
                  className="h-60 w-full object-cover transition-transform duration-500 hover:scale-105"
                />
              </div>
            </div>
          </div>
        </div>

        {/* How It Works Dual Switcher */}
        <div className="mt-16 rounded-3xl border border-emerald-950/10 bg-[#F4F8F4] p-6 sm:p-10">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-[#15803D] uppercase">
                <Users className="h-3.5 w-3.5" />
                <span>3-Step Workflow</span>
              </span>
              <h3 className="mt-1 font-display text-2xl font-extrabold text-[#072617]">
                How SmartFarm Works
              </h3>
            </div>

            <div className="inline-flex rounded-full bg-white p-1.5 shadow-sm ring-1 ring-emerald-950/10">
              <button
                type="button"
                onClick={() => setWorkflowTab("farmers")}
                className={`rounded-full px-5 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                  workflowTab === "farmers"
                    ? "bg-[#16A34A] text-white shadow"
                    : "text-[#274636] hover:bg-emerald-50"
                }`}
              >
                For Farmers
              </button>
              <button
                type="button"
                onClick={() => setWorkflowTab("owners")}
                className={`rounded-full px-5 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                  workflowTab === "owners"
                    ? "bg-[#072617] text-[#FACC15] shadow"
                    : "text-[#274636] hover:bg-emerald-50"
                }`}
              >
                For Machinery Owners
              </button>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {steps.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-emerald-950/10 bg-white p-6 shadow-sm"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FACC15] font-display text-base font-extrabold text-[#052E16]">
                  {item.step}
                </span>
                <h4 className="mt-4 font-display text-lg font-extrabold text-[#072617]">
                  {item.title}
                </h4>
                <p className="mt-2 text-sm leading-relaxed text-[#3E5B4B]">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

