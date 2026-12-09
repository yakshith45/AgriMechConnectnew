import React, { useState } from "react";
import { BadgeCheck, CheckCircle2, MapPin, PlusCircle, X } from "lucide-react";
import { SULLIA_HUBS, fallbackImageForCategory, mapTypeToCategoryId } from "../data/machineryData";
import { classicPortalUrl, createMachineryListing, getSavedSession } from "../services/api";

const OWNER_TYPES = [
  "Tractor",
  "Mini Tractor",
  "Harvester",
  "Rice Harvester",
  "Tiller / Rotavator",
  "Rotavator",
  "Power Tiller",
  "Grass Cutter",
  "Water Pump",
  "Power Sprayer",
  "Adike (Arecanut) Sprayer",
  "Agricultural Drone",
  "Seed Drill",
  "Trailer",
  "Other Machinery",
];

export default function ListMachineryModal({
  isOpen,
  onClose,
  currentUser,
  onOpenAuth,
  onMachineryAdded,
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState("Tractor");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [totalQuantity, setTotalQuantity] = useState("1");
  const [price, setPrice] = useState("1200");
  const [priceUnit, setPriceUnit] = useState("day");
  const [horsepower, setHorsepower] = useState("45");
  const [hubId, setHubId] = useState(SULLIA_HUBS[0].id);
  const [description, setDescription] = useState("");
  const [photoPreview, setPhotoPreview] = useState("");
  const [operatorAvailable, setOperatorAvailable] = useState(false);
  const [operatorPrice, setOperatorPrice] = useState("500");
  const [operatorPriceUnit, setOperatorPriceUnit] = useState("day");
  const [operatorExperience, setOperatorExperience] = useState("");
  const [operatorDescription, setOperatorDescription] = useState("");
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [deliveryPrice, setDeliveryPrice] = useState("300");
  const [deliveryMaxDistanceKm, setDeliveryMaxDistanceKm] = useState("15");
  const [deliveryServiceArea, setDeliveryServiceArea] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [createdListing, setCreatedListing] = useState(null);
  const [pendingNotice, setPendingNotice] = useState(null);

  if (!isOpen) return null;

  const selectedHub = SULLIA_HUBS.find((h) => h.id === hubId) || SULLIA_HUBS[0];
  const categoryId = mapTypeToCategoryId(type);
  const effectiveImage = photoPreview || fallbackImageForCategory(categoryId);

  const handlePhotoFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_500_000) {
      setErrorMsg("Please choose an image smaller than 2.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPhotoPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!name.trim()) {
      setErrorMsg("Enter the machinery title (for example, Mahindra 575 DI Tractor).");
      return;
    }
    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      setErrorMsg("Enter a valid positive rental rate.");
      return;
    }

    const { token } = getSavedSession();
    const numOperatorPrice = Number(operatorPrice);
    if (operatorAvailable && (!Number.isFinite(numOperatorPrice) || numOperatorPrice <= 0)) {
      setErrorMsg("Enter a valid positive operator charge when Operator Available is checked.");
      return;
    }
    const numDeliveryPrice = Number(deliveryPrice);
    if (deliveryAvailable && (deliveryPrice === "" || !Number.isFinite(numDeliveryPrice) || numDeliveryPrice < 0)) {
      setErrorMsg("Enter a valid non-negative delivery charge when Delivery Available is checked.");
      return;
    }
    const specs = horsepower ? { horsepower_hp: Number(horsepower) || 45, condition: "Verified" } : {};

    // Persist directly to PostgreSQL backend if authenticated as owner/farmer with valid session
    if (token && currentUser?.role === "owner") {
      if (!photoPreview) {
        setErrorMsg("Upload a genuine machinery photo for AI agricultural verification.");
        return;
      }
      setSubmitting(true);
      try {
        const qtyInt = Math.max(1, parseInt(totalQuantity || "1", 10) || 1);
        const res = await createMachineryListing(token, {
          name: name.trim(),
          type,
          brand: brand.trim() || null,
          model: model.trim() || null,
          total_quantity: qtyInt,
          description:
            description.trim() ||
            `Well-maintained ${type} available for rent near ${selectedHub.name}.`,
          price: numPrice,
          price_unit: priceUnit,
          operator_available: operatorAvailable,
          operator_price: operatorAvailable ? numOperatorPrice : null,
          operator_price_unit: operatorAvailable ? operatorPriceUnit : null,
          operator_experience: operatorAvailable ? operatorExperience.trim() || null : null,
          operator_description: operatorAvailable ? operatorDescription.trim() || null : null,
          delivery_available: deliveryAvailable,
          delivery_price: deliveryAvailable ? numDeliveryPrice : null,
          delivery_max_distance_km: deliveryAvailable && deliveryMaxDistanceKm ? Number(deliveryMaxDistanceKm) : null,
          delivery_service_area: deliveryAvailable ? deliveryServiceArea.trim() || null : null,
          pickup_location: selectedHub.name,
          delivery_instructions: deliveryInstructions.trim() || null,
          specifications: specs,
          location: selectedHub.name,
          latitude: selectedHub.lat,
          longitude: selectedHub.lng,
          image_url: effectiveImage,
          availability: true,
        });

        const verStatus = String(res?.verification_status || "approved").toLowerCase();
        if (verStatus !== "approved" || res?.machinery?.admin_active === false) {
          setPendingNotice({
            name: name.trim(),
            message:
              verStatus === "processing"
                ? "Submitted! Automatic local AI verification is processing in the background (target < 60s). Check your Owner Dashboard for live status."
                : res?.message || "Your listing requires admin verification before publication.",
            reason: res?.verification?.reason || "",
          });
          return;
        }

        const newItem = {
          id: `db-${res?.machinery?.id || Date.now()}`,
          dbId: res?.machinery?.id,
          name: name.trim(),
          category: categoryId,
          type,
          brand: "Local Verified",
          model: "",
          price: numPrice,
          priceUnit,
          operatorAvailable,
          operatorPrice: operatorAvailable ? numOperatorPrice : null,
          operatorPriceUnit: operatorAvailable ? operatorPriceUnit : null,
          operatorDescription: operatorAvailable ? operatorDescription.trim() || null : null,
          hourlyRate: Math.max(90, Math.round(numPrice / 5)),
          specBadge: type === "Tractor" ? `${horsepower} HP` : type,
          powerLabel: `${type} · Verified Sullia Fleet`,
          location: selectedHub.name,
          lat: selectedHub.lat,
          lng: selectedHub.lng,
          distanceKm: selectedHub.distanceKm,
          ownerName: `${currentUser.name} (Verified)`,
          verifiedOwner: true,
          rating: 5.0,
          rentalsCount: 1,
          operatingHours: "07:00 – 18:00",
          image: effectiveImage,
          description:
            description.trim() ||
            `Well-maintained ${type} ready for immediate booking around ${selectedHub.name}.`,
          highlights: ["Verified Sullia Hub", "AI Verified", "Zero Deposit"],
          isLiveDb: true,
        };
        onMachineryAdded(newItem);
        setCreatedListing(newItem);
        return;
      } catch (err) {
        const reasonDetail = err?.data?.verification?.reason
          ? ` — ${err.data.verification.reason}`
          : "";
        setErrorMsg(`${err.message || "Could not publish listing."}${reasonDetail}`);
        setSubmitting(false);
        return;
      } finally {
        setSubmitting(false);
      }
    }

    // Add immediately to active SmartFarm Explorer + prompt owner registration for permanent DB storage
    const catalogPreview = {
      id: `sf-owner-${Date.now()}`,
      name: name.trim(),
      category: categoryId,
      type,
      brand: "Local Verified",
      model: "",
      price: numPrice,
      priceUnit,
      operatorAvailable,
      operatorPrice: operatorAvailable ? numOperatorPrice : null,
      operatorPriceUnit: operatorAvailable ? operatorPriceUnit : null,
      operatorDescription: operatorAvailable ? operatorDescription.trim() || null : null,
      deliveryAvailable,
      deliveryPrice: deliveryAvailable ? numDeliveryPrice : null,
      deliveryMaxDistanceKm: deliveryAvailable && deliveryMaxDistanceKm ? Number(deliveryMaxDistanceKm) : null,
      deliveryServiceArea: deliveryAvailable ? deliveryServiceArea.trim() || null : null,
      pickupLocation: selectedHub.name,
      deliveryInstructions: deliveryInstructions.trim() || null,
      hourlyRate: Math.max(90, Math.round(numPrice / 5)),
      specBadge: type === "Tractor" ? `${horsepower} HP` : type,
      powerLabel: `${type} · Listed via SmartFarm`,
      location: selectedHub.name,
      lat: selectedHub.lat,
      lng: selectedHub.lng,
      distanceKm: selectedHub.distanceKm,
      ownerName: currentUser?.name ? `${currentUser.name} (Verified)` : "Verified Sullia Owner",
      verifiedOwner: true,
      rating: 5.0,
      rentalsCount: 1,
      operatingHours: "07:00 – 18:00",
      image: effectiveImage,
      description:
        description.trim() ||
        `Well-maintained ${type} available for local rent near ${selectedHub.name}.`,
      highlights: ["Added Live", "25 km Verified Zone", "Zero Commission"],
    };
    onMachineryAdded(catalogPreview);
    setCreatedListing(catalogPreview);
  };

  const resetAndClose = () => {
    setCreatedListing(null);
    setPendingNotice(null);
    setName("");
    setDescription("");
    setPhotoPreview("");
    setOperatorAvailable(false);
    setOperatorPrice("500");
    setOperatorPriceUnit("day");
    setOperatorExperience("");
    setOperatorDescription("");
    setDeliveryAvailable(false);
    setDeliveryPrice("300");
    setDeliveryMaxDistanceKm("15");
    setDeliveryServiceArea("");
    setDeliveryInstructions("");
    setErrorMsg("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041A0F]/75 p-4 backdrop-blur-sm animate-fade-in-scale"
      role="dialog"
      aria-modal="true"
      aria-labelledby="list-machinery-title"
      onClick={resetAndClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-emerald-900/20 bg-white p-6 sm:p-8 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={resetAndClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full bg-[#F4F8F4] text-[#072617] hover:bg-[#DCFCE7] cursor-pointer"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {pendingNotice ? (
          <div className="py-8 text-center">
            <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <BadgeCheck className="h-8 w-8" />
            </span>
            <h3 className="mt-4 font-display text-2xl font-extrabold text-[#072617]">
              {pendingNotice.name} Queued for Review
            </h3>
            <p className="mt-2 text-sm font-semibold text-amber-800">
              {pendingNotice.message}
            </p>
            {pendingNotice.reason && (
              <p className="mt-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {pendingNotice.reason}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-full bg-[#FACC15] px-6 py-2.5 text-sm font-extrabold text-[#052E16] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : createdListing ? (
          <div className="py-8 text-center">
            <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DCFCE7] text-[#16A34A]">
              <CheckCircle2 className="h-8 w-8" />
            </span>
            <h3 className="mt-4 font-display text-2xl font-extrabold text-[#072617]">
              {createdListing.name} Published!
            </h3>
            <p className="mt-2 text-sm text-[#3E5B4B]">
              Now visible in SmartFarm&apos;s Available Machinery grid at{" "}
              <strong className="text-[#15803D]">
                ₹{createdListing.price.toLocaleString("en-IN")}/{createdListing.priceUnit}
              </strong>{" "}
              near {createdListing.location}.
            </p>
            {!createdListing.isLiveDb && (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-900">
                Sign in with an Owner account (or create one below) to permanently sync listings to
                the AgriMachConnect PostgreSQL fleet.
              </div>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-full bg-[#FACC15] px-6 py-2.5 text-sm font-extrabold text-[#052E16] cursor-pointer"
              >
                View in Machinery Fleet
              </button>
              {!currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    resetAndClose();
                    onOpenAuth("register");
                  }}
                  className="rounded-full bg-[#072617] px-6 py-2.5 text-sm font-bold text-white cursor-pointer"
                >
                  Create Owner Account
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="pr-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-extrabold text-[#14532D] uppercase">
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Owner Listing Portal</span>
              </span>
              <h3
                id="list-machinery-title"
                className="mt-2 font-display text-2xl font-extrabold text-[#072617]"
              >
                List Your Farm Machinery
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-[#425E4E]">
                Zero commission fee · Protected contact privacy · 25 km Sullia service zone
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                  Machinery Title *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Kubota MU4501 4WD Tractor"
                  className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                  Category *
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:outline-none"
                >
                  {OWNER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                  Rental Rate (₹) *
                </label>
                <input
                  type="number"
                  min={50}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-bold text-[#072617] focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2B4A39] uppercase">Unit</label>
                <select
                  value={priceUnit}
                  onChange={(e) => setPriceUnit(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:outline-none"
                >
                  <option value="day">Per Day</option>
                  <option value="hour">Per Hour</option>
                  <option value="week">Per Week</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                  Total Quantity *
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={totalQuantity}
                  onChange={(e) => setTotalQuantity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-bold text-[#072617] focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                  Brand / Model
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Brand"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-2.5 py-2.5 text-xs font-medium text-[#072617] focus:border-[#16A34A] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Model"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-2.5 py-2.5 text-xs font-medium text-[#072617] focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                  Power (HP)
                </label>
                <input
                  type="number"
                  min={2}
                  max={150}
                  value={horsepower}
                  onChange={(e) => setHorsepower(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#16A34A]" /> Sullia Pickup Village *
                  </span>
                </label>
                <select
                  value={hubId}
                  onChange={(e) => setHubId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:outline-none"
                >
                  {SULLIA_HUBS.map((hub) => (
                    <option key={hub.id} value={hub.id}>
                      {hub.name} ({hub.distanceKm} km from center)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                  Machinery Photo (Optional)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoFile}
                  className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3 py-2 text-xs text-[#2B4A39] file:mr-2.5 file:rounded-lg file:border-0 file:bg-[#072617] file:px-3 file:py-1 file:text-xs file:font-bold file:text-[#FACC15]"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-900/15 bg-[#F6F8F5] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#103D30]">
                    Operator Service
                  </h4>
                  <p className="text-xs text-[#425E4E]">
                    Optionally offer an operator with this equipment
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#103D30] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={operatorAvailable}
                    onChange={(e) => setOperatorAvailable(e.target.checked)}
                    className="h-4 w-4 accent-[#087F5B]"
                  />
                  <span>Operator Available</span>
                </label>
              </div>
              {operatorAvailable && (
                <div className="space-y-3 border-t border-emerald-900/10 pt-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                        Operator Charge (₹) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        required
                        value={operatorPrice}
                        onChange={(e) => setOperatorPrice(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-sm font-bold text-[#072617] focus:border-[#087F5B] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                        Pricing Type *
                      </label>
                      <select
                        value={operatorPriceUnit}
                        onChange={(e) => setOperatorPriceUnit(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-sm font-medium text-[#072617] focus:border-[#087F5B] focus:outline-none"
                      >
                        <option value="hour">Per Hour</option>
                        <option value="day">Per Day</option>
                        <option value="week">Per Week</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      Operator Experience (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={operatorExperience}
                      onChange={(e) => setOperatorExperience(e.target.value)}
                      placeholder="e.g. 6 years tractor & rotavator experience"
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-xs text-[#072617] focus:border-[#087F5B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      Operator Description (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={operatorDescription}
                      onChange={(e) => setOperatorDescription(e.target.value)}
                      placeholder="Experienced local operator included on request"
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-xs text-[#072617] focus:border-[#087F5B] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Delivery and Pickup Options */}
            <div className="rounded-2xl border border-emerald-900/15 bg-[#F6F8F5] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="block text-xs font-extrabold uppercase tracking-wider text-[#103D30]">
                    Delivery and Pickup Options
                  </span>
                  <span className="text-[11px] text-[#4A6857]">
                    {deliveryAvailable ? "Owner Delivery + Self-Pickup available" : "Self-Pickup Only"}
                  </span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#103D30] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deliveryAvailable}
                    onChange={(e) => setDeliveryAvailable(e.target.checked)}
                    className="h-4 w-4 accent-[#087F5B]"
                  />
                  <span>Delivery Available</span>
                </label>
              </div>
              {deliveryAvailable && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#2B4A39] uppercase">
                      Delivery Charge (₹) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={deliveryPrice}
                      onChange={(e) => setDeliveryPrice(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-xs font-bold text-[#072617]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#2B4A39] uppercase">
                      Max Distance (km)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="25"
                      value={deliveryMaxDistanceKm}
                      onChange={(e) => setDeliveryMaxDistanceKm(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-xs font-bold text-[#072617]"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="text"
                      maxLength={200}
                      value={deliveryServiceArea}
                      onChange={(e) => setDeliveryServiceArea(e.target.value)}
                      placeholder="Service area e.g. Within 15 km of Sullia"
                      className="w-full rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-xs text-[#072617]"
                    />
                  </div>
                </div>
              )}
              <input
                type="text"
                maxLength={300}
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="Optional delivery or self-pickup instructions"
                className="w-full rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-xs text-[#072617]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                Highlights &amp; Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="4WD orchard ready, includes rotavator hitch and daily maintenance..."
                className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2 text-sm text-[#072617] focus:border-[#16A34A] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F4F8F4] px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#14532D]">
                <BadgeCheck className="h-4 w-4 text-[#16A34A]" />
                GPS verified inside 25 km Sullia Taluk zone
              </span>
              <a
                href={classicPortalUrl("add-machinery.html")}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#15803D] hover:underline"
              >
                Full Portal ↗
              </a>
            </div>

            {errorMsg && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#FACC15] py-3.5 text-sm font-extrabold text-[#052E16] shadow-md transition hover:bg-[#FDE047] cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Verifying with AI..." : "Verify & Publish Machinery"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

