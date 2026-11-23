import React from "react";
import {
  Clock,
  HeartHandshake,
  IndianRupee,
  Leaf,
  MapPin,
  ShieldCheck,
  Tractor,
} from "lucide-react";
import FeaturedShowcaseCard from "./FeaturedShowcaseCard";

const TRUST_FEATURES = [
  {
    icon: Clock,
    text: "< 2 Hr Cancellation Window",
    borderClass: "border-[#EAB308]/55",
    iconColor: "text-[#FACC15]",
  },
  {
    icon: MapPin,
    text: "25 KM Sullia Service Radius",
    borderClass: "border-white/25",
    iconColor: "text-[#FACC15]",
  },
  {
    icon: IndianRupee,
    text: "₹0 Platform Booking Fee",
    borderClass: "border-[#22C55E]/45",
    iconColor: "text-[#4ADE80]",
  },
  {
    icon: ShieldCheck,
    text: "100% Verified Local Owners",
    borderClass: "border-emerald-400/45",
    iconColor: "text-[#34D399]",
  },
];

export default function HeroSection({
  onExploreMachinery,
  onOpenListModal,
  onSelectFeaturedMachine,
  onOpenGpsForMachine,
}) {
  return (
    <section
      id="home"
      className="relative overflow-hidden bg-[#062817] text-white"
      aria-labelledby="smartfarm-hero-heading"
    >
      {/* Realistic Agricultural Landscape Background (Not the reference image) */}
      <div className="absolute inset-0">
        <img
          src="/images/smartfarm-hero-field.jpg"
          alt="Sunlit green crop fields in southern Karnataka with agricultural drone"
          className="h-full w-full object-cover object-center"
        />
        {/* Layered emerald vignette preserving crisp bright sky/drone while guaranteeing high contrast on text */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(96deg, rgba(4, 28, 15, 0.78) 0%, rgba(5, 34, 19, 0.45) 48%, rgba(4, 24, 14, 0.25) 100%)",
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-44"
          style={{
            background:
              "linear-gradient(to top, rgba(4, 24, 13, 0.85) 0%, rgba(4, 24, 13, 0.35) 55%, transparent 100%)",
          }}
        />
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 mx-auto max-w-[1360px] px-4 pt-10 pb-8 sm:px-6 sm:pt-14 lg:px-8 lg:pt-16 lg:pb-10">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6">
            {/* Eyebrow Pill */}
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-[#0A351B]/90 px-4 py-1.5 text-[11px] font-bold tracking-[0.09em] text-white uppercase shadow-md backdrop-blur-sm">
              <Leaf className="h-3.5 w-3.5 fill-[#4ADE80] text-[#4ADE80]" />
              <span>SHARED EQUIPMENT. STRONGER HARVESTS.</span>
            </div>

            {/* Hero Display Title */}
            <h1
              id="smartfarm-hero-heading"
              className="mt-4 font-display text-[42px] font-extrabold leading-[1.03] tracking-[-0.02em] sm:text-[54px] xl:text-[64px]"
            >
              <span className="block text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.45)]">
                Smart Farming
              </span>
              <span className="block text-[#FACC15] drop-shadow-[0_4px_18px_rgba(0,0,0,0.45)]">
                Starts Here
              </span>
            </h1>

            {/* Subtitle */}
            <p className="mt-3 text-lg font-medium text-white/95 drop-shadow sm:text-[21px]">
              Rent Machinery. Save Money. Grow More.
            </p>

            {/* 2x2 Trust Badges Grid */}
            <div className="mt-6 grid max-w-[560px] grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
              {TRUST_FEATURES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.text}
                    className={`flex items-center gap-2.5 rounded-full border ${item.borderClass} bg-[#0F361C]/88 px-4 py-2.5 text-[13px] font-medium text-white shadow-sm backdrop-blur-md transition-colors hover:border-[#FACC15]/80`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${item.iconColor}`} />
                    <span className="truncate">{item.text}</span>
                  </div>
                );
              })}
            </div>

            {/* Primary & Secondary Action Buttons */}
            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onExploreMachinery}
                className="inline-flex items-center gap-2.5 rounded-full bg-[#FACC15] px-7 py-3.5 text-sm sm:text-[15px] font-extrabold text-[#052E16] shadow-[0_8px_26px_rgba(250,204,21,0.42)] transition-all duration-200 hover:bg-[#FDE047] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
              >
                <span>Explore Available Machinery</span>
                <Tractor className="h-4 w-4 text-[#14532D]" />
              </button>

              <button
                type="button"
                onClick={onOpenListModal}
                className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-[#092C17]/82 px-7 py-3.5 text-sm sm:text-[15px] font-semibold text-white backdrop-blur-md transition-all duration-200 hover:border-[#FACC15]/80 hover:bg-[#104224] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
              >
                <span>List Your Machinery</span>
                <span aria-hidden="true">↗</span>
              </button>
            </div>
          </div>

          {/* Right Featured Showcase Card */}
          <div className="lg:col-span-6 lg:pl-4 pt-3 pb-4 lg:py-0">
            <FeaturedShowcaseCard
              onSelectMachine={onSelectFeaturedMachine}
              onOpenGps={onOpenGpsForMachine}
            />
          </div>
        </div>

        {/* Bottom Centered Trust Strip */}
        <div className="mx-auto mt-10 max-w-4xl rounded-full border border-white/20 bg-[#0D331B]/88 px-5 py-3 shadow-[0_12px_36px_rgba(0,0,0,0.4)] backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-around gap-x-6 gap-y-2 text-xs sm:text-sm font-medium text-white">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-white/95" />
              <span>Trusted by 10K+ Farmers</span>
            </div>
            <span className="hidden h-4 w-px bg-white/20 sm:block" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <Leaf className="h-4 w-4 fill-[#4ADE80] text-[#4ADE80]" />
              <span>Support Local Agriculture</span>
            </div>
            <span className="hidden h-4 w-px bg-white/20 sm:block" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <HeartHandshake className="h-4 w-4 text-[#FACC15]" />
              <span>Together for a Greener Tomorrow</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

