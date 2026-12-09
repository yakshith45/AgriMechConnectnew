import React, { useMemo, useState } from "react";
import {
  BadgeCheck,
  Clock,
  Filter,
  MapPin,
  Navigation,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { CATEGORY_OPTIONS } from "../data/machineryData";

const RADIUS_STEPS = [5, 10, 15, 20, 25];

export default function MachineryExplorer({
  listings,
  isSyncingDb,
  cachedSyncInfo,
  onRetrySync,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  maxRadius,
  onRadiusChange,
  onInspectMachine,
  onLocateMachine,
  onOpenListModal,
}) {
  const [sortBy, setSortBy] = useState("nearest");
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const categoryCounts = useMemo(() => {
    const counts = { all: listings.length };
    for (const opt of CATEGORY_OPTIONS) {
      if (opt.id !== "all") {
        counts[opt.id] = listings.filter((item) => item.category === opt.id).length;
      }
    }
    return counts;
  }, [listings]);

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = listings.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) return false;
      if (Number(item.distanceKm) > maxRadius) return false;
      if (verifiedOnly && !item.verifiedOwner) return false;
      if (q) {
        const hay = `${item.name} ${item.type} ${item.brand} ${item.model} ${item.location} ${item.specBadge} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "price-asc") {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price-desc") {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return [...list].sort((a, b) => a.distanceKm - b.distanceKm);
  }, [listings, selectedCategory, maxRadius, verifiedOnly, searchQuery, sortBy]);

  const hasActiveFilters =
    searchQuery.trim() !== "" || selectedCategory !== "all" || maxRadius !== 25 || verifiedOnly;

  const resetFilters = () => {
    onSearchChange("");
    onCategoryChange("all");
    onRadiusChange(25);
    setVerifiedOnly(false);
    setSortBy("nearest");
  };

  return (
    <section
      id="machinery"
      className="bg-[#F6F8F5] py-16 sm:py-20 border-b border-[#103D30]/10"
      aria-labelledby="explorer-heading"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        {cachedSyncInfo && (
          <div className="mb-4 inline-flex flex-wrap items-center gap-2 rounded-full border border-[#F2C14E] bg-[#FEF8E6] px-4 py-1.5 text-xs font-bold text-[#103D30]">
            <span>Showing saved offline snapshot · Live rates may update when online.</span>
            {onRetrySync && (
              <button
                type="button"
                onClick={onRetrySync}
                className="rounded-full bg-[#103D30] px-2.5 py-0.5 text-[11px] font-bold text-[#F2C14E] cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}
        {/* Section Heading Row */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-[#E8F5F0] px-3.5 py-1 text-xs font-extrabold tracking-wider text-[#103D30] uppercase">
              <span className="h-2 w-2 rounded-full bg-[#087F5B]" />
              <span>Available Fleet Near Sullia</span>
            </span>
            <h2
              id="explorer-heading"
              className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#103D30] sm:text-4xl"
            >
              Explore Verified Farm Machinery
            </h2>
            <p className="mt-2 max-w-2xl text-sm sm:text-base text-[#24352F]/85">
              Filter tractors, power tillers, adike sprayers, harvesters, and agricultural drones
              within a <strong className="text-[#103D30]">25 km Sullia service perimeter</strong>.
              Zero middleman fees.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isSyncingDb && (
              <span className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#16A34A] shadow-sm ring-1 ring-emerald-900/10">
                Syncing live PostgreSQL listings...
              </span>
            )}
            <button
              type="button"
              onClick={onOpenListModal}
              className="inline-flex items-center gap-2 rounded-full bg-[#072617] px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-[#0D3C25] cursor-pointer"
            >
              <span>List Your Equipment</span>
              <span className="text-[#FACC15]">↗</span>
            </button>
          </div>
        </div>

        {/* Search, Distance & Sort Controls Panel */}
        <div className="mt-8 rounded-3xl border border-emerald-950/10 bg-white p-4 sm:p-6 shadow-[0_12px_36px_rgba(7,38,23,0.06)]">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
            {/* Search Box */}
            <div className="lg:col-span-5">
              <label htmlFor="explorer-search" className="sr-only">
                Search machinery by name, brand, or village
              </label>
              <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-900/15 bg-[#F7FAF7] px-4 py-3 focus-within:border-[#16A34A] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#16A34A]/20 transition">
                <Search className="h-4.5 w-4.5 shrink-0 text-[#16A34A]" />
                <input
                  id="explorer-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search Mahindra, Power Tiller, Adike Sprayer, Bellare..."
                  className="w-full bg-transparent text-sm font-medium text-[#072617] placeholder:text-[#5B7767] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange("")}
                    className="rounded-full p-1 text-[#5B7767] hover:bg-emerald-100 hover:text-[#072617] cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Distance Radius Pills (5 - 25 km) */}
            <div className="lg:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-900/10 bg-[#F7FAF7] px-3.5 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                  <MapPin className="h-3.5 w-3.5 text-[#16A34A]" />
                  <span>Radius:</span>
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {RADIUS_STEPS.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => onRadiusChange(km)}
                      className={`rounded-full px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                        maxRadius === km
                          ? "bg-[#16A34A] text-white shadow-sm"
                          : "bg-white text-[#274636] hover:bg-emerald-50 ring-1 ring-emerald-900/10"
                      }`}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Sort & Verified Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 lg:col-span-3">
              <div className="flex flex-1 items-center gap-2 rounded-2xl border border-emerald-900/10 bg-[#F7FAF7] px-3 py-2.5">
                <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#16A34A]" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort machinery listings"
                  className="w-full bg-transparent text-xs font-bold text-[#072617] focus:outline-none cursor-pointer"
                >
                  <option value="nearest">Sort: Nearest First</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setVerifiedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-bold transition cursor-pointer ${
                  verifiedOnly
                    ? "bg-[#072617] text-[#FACC15] shadow-sm"
                    : "border border-emerald-900/15 bg-white text-[#274636] hover:bg-emerald-50"
                }`}
              >
                <BadgeCheck className="h-4 w-4" />
                <span>Verified</span>
              </button>
            </div>
          </div>

          {/* Category Filter Chips Row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-950/10 pt-4">
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter machinery category">
              {CATEGORY_OPTIONS.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                const count = categoryCounts[cat.id] || 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => onCategoryChange(cat.id)}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-[#072617] text-[#FACC15] shadow-[0_4px_14px_rgba(7,38,23,0.22)] ring-2 ring-[#16A34A]"
                        : "bg-[#EFF6F0] text-[#1A3D2B] hover:bg-[#DCFCE7]"
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                        isSelected
                          ? "bg-[#FACC15] text-[#052E16]"
                          : "bg-white text-[#14532D]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] hover:text-[#072617] cursor-pointer"
              >
                <Filter className="h-3.5 w-3.5" />
                <span>Reset filters ({filteredListings.length} shown)</span>
              </button>
            )}
          </div>
        </div>

        {/* Listings Count Bar */}
        <div className="mt-6 flex items-center justify-between text-sm text-[#355242]">
          <p className="font-medium">
            Showing <strong className="font-bold text-[#072617]">{filteredListings.length}</strong>{" "}
            {filteredListings.length === 1 ? "machine" : "machines"} within{" "}
            <strong className="font-bold text-[#072617]">{maxRadius} km</strong> of Sullia
          </p>
        </div>

        {/* Responsive Machinery Cards Grid (Desktop 3 cols, Tablet 2 cols, Mobile 1 col) */}
        {isSyncingDb && filteredListings.length === 0 ? (
          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="rounded-[22px] border border-[#103D30]/10 bg-white p-4 space-y-3">
                <div className="h-52 w-full rounded-xl amc-sf-shimmer" />
                <div className="h-5 w-3/4 rounded amc-sf-shimmer" />
                <div className="h-4 w-1/2 rounded amc-sf-shimmer" />
                <div className="h-10 w-full rounded-xl amc-sf-shimmer" />
              </div>
            ))}
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-emerald-900/25 bg-white p-12 text-center shadow-sm">
            <p className="font-display text-xl font-bold text-[#072617]">
              No machinery matched those filters
            </p>
            <p className="mt-2 text-sm text-[#4A6857]">
              Try increasing the Sullia radius up to 25 km or clearing your search query.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 rounded-full bg-[#FACC15] px-6 py-2.5 text-sm font-extrabold text-[#052E16] shadow hover:bg-[#FDE047] cursor-pointer"
            >
              Show All Available Machinery
            </button>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {filteredListings.map((machine) => (
              <article
                key={machine.id}
                className="group flex flex-col overflow-hidden rounded-[22px] border border-emerald-950/10 bg-white shadow-[0_8px_28px_rgba(7,38,23,0.06)] transition-all duration-300 hover:-translate-y-1.5 hover:border-[#16A34A]/50 hover:shadow-[0_20px_48px_rgba(7,38,23,0.12)]"
              >
                {/* Card Media */}
                <div className="relative h-56 w-full overflow-hidden bg-[#E8F5F0]">
                  <img
                    src={machine.image}
                    alt={machine.name}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      if (e.currentTarget.dataset.fallbackApplied) return;
                      e.currentTarget.dataset.fallbackApplied = "1";
                      e.currentTarget.src = "/images/Mahindra Tractor in Sunny Fields.png";
                    }}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/45 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/55 to-transparent" />

                  {/* Top Badges */}
                  <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#072617]/88 px-3 py-1 text-[11px] font-bold tracking-wide text-[#4ADE80] uppercase backdrop-blur-md">
                      {machine.type}
                    </span>

                    {machine.verifiedOwner && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-[#0D3B20]/90 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                        <BadgeCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
                        <span>Verified</span>
                      </span>
                    )}
                  </div>

                  {/* Bottom Badges Inside Image */}
                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#091D12]/85 px-3 py-1 text-xs font-bold text-white backdrop-blur-md">
                      {machine.specBadge}
                    </span>

                    <span className="rounded-full bg-[#FACC15] px-3.5 py-1 text-sm font-extrabold text-[#052E16] shadow-md">
                      ₹{Number(machine.price).toLocaleString("en-IN")}/{machine.priceUnit}
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-extrabold leading-snug text-[#072617] group-hover:text-[#15803D] transition-colors">
                      {machine.name}
                    </h3>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                      <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                      {machine.rating}
                    </span>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-sm text-[#425E4E]">{machine.description}</p>

                  {/* Location & Operating Hours Meta */}
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-emerald-950/10 pt-3.5 text-xs font-semibold text-[#2A4938]">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#16A34A]" />
                      {machine.location} · <strong className="text-[#072617]">{machine.distanceKm} km</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[#D97706]" />
                      {machine.operatingHours}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#087F5B]">
                      {machine.availableQuantity ?? machine.totalQuantity ?? 1}/{machine.totalQuantity ?? 1} avail
                    </span>
                  </div>

                  {/* Specs Highlights */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(machine.highlights || []).slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-lg bg-[#EFF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#16532D]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {/* Card Actions */}
                  <div className="mt-5 flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onLocateMachine(machine)}
                      title="View pickup location & GPS route"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-xs font-bold text-[#072617] transition hover:border-[#16A34A] hover:bg-emerald-50 cursor-pointer"
                    >
                      <Navigation className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span>GPS Route</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onInspectMachine(machine)}
                      className="flex-1 rounded-xl bg-[#FACC15] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#052E16] shadow-sm transition hover:bg-[#FDE047] active:scale-[0.98] cursor-pointer"
                    >
                      View &amp; Book Now
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

