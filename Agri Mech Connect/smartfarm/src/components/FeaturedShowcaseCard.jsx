import React, { useState } from "react";
import { BadgeCheck, Settings, Sprout, Star, Tractor, Zap } from "lucide-react";
import { FEATURED_SHOWCASE_TABS } from "../data/machineryData";

function CategoryTabIcon({ tabKey, isActive }) {
  const cls = `h-4 w-4 ${isActive ? "text-[#052E16]" : "text-[#4ADE80]"}`;
  switch (tabKey) {
    case "tractor":
      return <Tractor className={cls} />;
    case "tiller":
      return <Settings className={cls} />;
    case "sprayer":
      return <Sprout className={cls} />;
    case "drone":
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cls} aria-hidden="true">
          <path d="M5 6h4M15 6h4M5 18h4M15 18h4M7 6v3m10-3v3M7 15v3m10-3v3M9 10h6v4H9z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export default function FeaturedShowcaseCard({ onSelectMachine, onOpenGps }) {
  const [selectedKey, setSelectedKey] = useState("tractor");
  const activeItem =
    FEATURED_SHOWCASE_TABS.find((t) => t.key === selectedKey) || FEATURED_SHOWCASE_TABS[0];

  return (
    <div className="relative mx-auto w-full max-w-[500px] lg:ml-auto lg:mr-0">
      {/* Top-Right Protruding Verified Owner Badge */}
      <div className="absolute -top-4 right-5 z-20 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/55 bg-[#0E3F22] px-3.5 py-1.5 text-xs font-bold text-white shadow-[0_8px_20px_rgba(0,0,0,0.45)] animate-float-slow">
        <BadgeCheck className="h-4 w-4 text-[#38BDF8]" />
        <span>Verified Sullia Owner</span>
      </div>

      {/* Main Deep Green Glass Showcase Card */}
      <div className="relative rounded-[22px] border border-white/25 bg-[#124224]/92 p-4 sm:p-5 shadow-[0_24px_64px_rgba(3,18,9,0.58)] backdrop-blur-xl">
        {/* Card Header: Live Badge & Rating */}
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#092815]/90 px-3 py-1 text-[11px] font-bold tracking-wider text-white uppercase">
            <span className="h-2 w-2 rounded-full bg-[#4ADE80] animate-pulse-dot" />
            <span>LIVE IN SULLIA</span>
          </span>

          <span className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-bold text-[#FACC15]">
            <Star className="h-3.5 w-3.5 fill-[#FACC15] text-[#FACC15]" />
            <span>{activeItem.rating}</span>
            <span className="font-semibold text-[#FDE68A]/90">({activeItem.rentalsCount} Rentals)</span>
          </span>
        </div>

        {/* Framed Realistic Equipment Image */}
        <div
          onClick={() => onSelectMachine(activeItem)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelectMachine(activeItem);
            }
          }}
          aria-label={`Inspect details for ${activeItem.name}`}
          className="group relative h-48 sm:h-[214px] w-full cursor-pointer overflow-hidden rounded-2xl border-2 border-white/85 bg-white shadow-inner"
        >
          <img
            key={activeItem.image}
            src={activeItem.image}
            alt={activeItem.name}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 animate-fade-in-scale"
          />

          {/* Subtle bottom contrast gradient inside image */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent" />

          {/* Bottom-Left Dark Spec Pill */}
          <span className="absolute bottom-3 left-3 rounded-full border border-white/20 bg-[#0A2214]/90 px-3.5 py-1 text-xs font-bold text-white backdrop-blur-md">
            {activeItem.specPill}
          </span>

          {/* Bottom-Right Golden Price Pill */}
          <span className="absolute bottom-3 right-3 rounded-full bg-[#FACC15] px-4 py-1 text-sm sm:text-base font-extrabold text-[#052E16] shadow-[0_6px_16px_rgba(0,0,0,0.35)]">
            {activeItem.pricePill}
          </span>
        </div>

        {/* Title & Subtitle */}
        <div
          onClick={() => onSelectMachine(activeItem)}
          className="mt-3.5 cursor-pointer group"
        >
          <h3 className="font-display text-lg sm:text-[20px] font-bold leading-snug text-white group-hover:text-[#FACC15] transition-colors">
            {activeItem.name}
          </h3>
          <p className="mt-0.5 text-xs sm:text-[13px] font-medium text-[#86EFAC]">
            {activeItem.subtitle}
          </p>
        </div>

        {/* 4 Interactive Machine Switcher Tabs */}
        <div className="mt-4 grid grid-cols-4 gap-2" role="tablist" aria-label="Featured machinery switcher">
          {FEATURED_SHOWCASE_TABS.map((tab) => {
            const isActive = tab.key === selectedKey;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedKey(tab.key)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-xs font-bold transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "bg-[#FACC15] text-[#052E16] shadow-[0_6px_18px_rgba(250,204,21,0.42)] -translate-y-0.5"
                    : "border border-white/10 bg-[#0B2E19]/85 text-white/90 hover:border-white/25 hover:bg-[#17512E]"
                }`}
              >
                <CategoryTabIcon tabKey={tab.key} isActive={isActive} />
                <span>{tab.tabLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-Left Protruding GPS Navigation Pill */}
      <button
        type="button"
        onClick={() => onOpenGps(activeItem)}
        className="absolute -bottom-4 left-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-[#103E23] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_8px_22px_rgba(0,0,0,0.45)] transition-all duration-200 hover:border-[#FACC15] hover:bg-[#16522F] cursor-pointer"
      >
        <Zap className="h-3.5 w-3.5 fill-[#FACC15] text-[#FACC15]" />
        <span>GPS Road Navigation</span>
      </button>
    </div>
  );
}

