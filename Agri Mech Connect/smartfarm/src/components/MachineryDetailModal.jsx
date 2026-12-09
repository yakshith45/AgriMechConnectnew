import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Star,
  X,
} from "lucide-react";
import {
  checkOperatorAvailability,
  createBookingRequest,
  fetchAuthorizedOwnerContact,
  fetchFarmerBookings,
  getSavedSession,
} from "../services/api";

function localTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function MachineryDetailModal({
  machine,
  onClose,
  onOpenGps,
  onOpenAuth,
  currentUser,
}) {
  const today = useMemo(() => localTodayISO(), []);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("17:00");
  const [quantity, setQuantity] = useState(1);
  const [operatorSelected, setOperatorSelected] = useState(false);
  const [operatorSlotAvailable, setOperatorSlotAvailable] = useState(true);
  const [operatorUnavailReason, setOperatorUnavailReason] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState("self_pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [policyAccepted, setPolicyAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [bookingConfirmed, setBookingConfirmed] = useState(null);
  const [authorizedOwnerPhone, setAuthorizedOwnerPhone] = useState(null);

  useEffect(() => {
    setStartDate(today);
    setEndDate(today);
    setQuantity(1);
    setOperatorSelected(false);
    setDeliveryMethod("self_pickup");
    setDeliveryAddress(currentUser?.selected_location || currentUser?.farm_location || "");
    setPolicyAccepted(false);
    setErrorMsg("");
    setBookingConfirmed(null);
    setAuthorizedOwnerPhone(null);

    let active = true;
    const { token } = getSavedSession();
    if (!machine?.dbId || !token || currentUser?.role !== "farmer") {
      return undefined;
    }

    (async () => {
      try {
        const bookings = await fetchFarmerBookings(token);
        if (!active || !Array.isArray(bookings)) return;
        const accepted = bookings.find(
          (b) =>
            String(b.machinery_id) === String(machine.dbId) &&
            String(b.status || "").toLowerCase() === "accepted"
        );
        if (!accepted?.id) {
          setAuthorizedOwnerPhone(null);
          return;
        }
        const contact = await fetchAuthorizedOwnerContact(token, accepted.id);
        if (active) {
          setAuthorizedOwnerPhone(contact?.owner_phone || null);
        }
      } catch {
        if (active) setAuthorizedOwnerPhone(null);
      }
    })();

    return () => {
      active = false;
    };
  }, [machine?.id, machine?.dbId, currentUser?.role, today]);

  const daysCount = useMemo(() => {
    if (!startDate) return 1;
    const d1 = new Date(`${startDate}T00:00:00`);
    const d2 = new Date(`${(endDate && endDate >= startDate ? endDate : startDate)}T00:00:00`);
    const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, diff);
  }, [startDate, endDate]);

  const operatorAvailable = Boolean(machine?.operatorAvailable && Number(machine?.operatorPrice) > 0);
  const operatorUnit = machine?.operatorPriceUnit || "day";
  const deliveryAvailable = Boolean(machine?.deliveryAvailable && machine?.deliveryPrice != null && Number(machine?.deliveryPrice) >= 0);

  useEffect(() => {
    if (!machine) return undefined;
    if (!operatorAvailable) {
      setOperatorSlotAvailable(false);
      setOperatorSelected(false);
      setOperatorUnavailReason("Operator Not Available — book machinery without an operator.");
      return undefined;
    }
    if (!machine.dbId || !startDate || !endDate || endTime <= startTime) {
      setOperatorSlotAvailable(true);
      setOperatorSelected(true);
      setOperatorUnavailReason("");
      return undefined;
    }
    let cancelled = false;
    checkOperatorAvailability(machine.dbId, {
      booking_date: startDate,
      booking_end_date: endDate,
      start_time: startTime,
      end_time: endTime,
    })
      .then((res) => {
        if (cancelled) return;
        const avail = res?.available !== false;
        setOperatorSlotAvailable(avail);
        setOperatorSelected(avail);
        setOperatorUnavailReason(avail ? "" : (res?.reason || "Operator unavailable on your selected dates/times."));
      })
      .catch(() => {
        if (cancelled) return;
        setOperatorSlotAvailable(true);
        setOperatorSelected(true);
        setOperatorUnavailReason("");
      });
    return () => {
      cancelled = true;
    };
  }, [machine, operatorAvailable, startDate, endDate, startTime, endTime]);

  const pricingBreakdown = useMemo(() => {
    if (!machine) return { machineryAmount: 0, operatorAmount: 0, totalAmount: 0 };
    const [sh, sm] = startTime.split(":").map(Number);
    const [eh, em] = endTime.split(":").map(Number);
    const hrsPerDay = Math.max(0, (eh * 60 + em - (sh * 60 + sm)) / 60);
    const totalHours = hrsPerDay * daysCount;
    const calcUnit = (rate, unit) => {
      const r = Number(rate) || 0;
      if (unit === "hour") return Math.round(r * totalHours * 100) / 100;
      if (unit === "week") return Math.round(r * (daysCount / 7) * 100) / 100;
      return Math.round(r * daysCount * 100) / 100;
    };
    const availStock = machine?.availableQuantity != null ? Math.max(0, Number(machine.availableQuantity)) : 1;
    const safeQty = availStock <= 0 ? 0 : Math.max(1, Math.min(availStock, Math.floor(Number(quantity) || 1)));
    const machineryAmount = Math.round(calcUnit(machine.price, machine.priceUnit || "day") * Math.max(1, safeQty) * 100) / 100;
    const useOp = operatorAvailable && operatorSlotAvailable && operatorSelected;
    const operatorAmount = useOp ? calcUnit(machine.operatorPrice, operatorUnit) : 0;
    const useDelivery = deliveryAvailable && deliveryMethod === "delivery";
    const deliveryAmount = useDelivery ? Math.round(Number(machine.deliveryPrice) * 100) / 100 : 0;
    return {
      machineryAmount,
      operatorAmount,
      deliveryAmount,
      totalAmount: Math.round((machineryAmount + operatorAmount + deliveryAmount) * 100) / 100,
    };
  }, [machine, daysCount, quantity, startTime, endTime, operatorAvailable, operatorSelected, operatorUnit, deliveryAvailable, deliveryMethod]);

  const estimateTotal = pricingBreakdown.totalAmount;

  if (!machine) return null;

  const handleBookSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!policyAccepted) {
      setErrorMsg("Please confirm the < 2 hour cancellation policy before booking.");
      return;
    }

    if (endTime <= startTime) {
      setErrorMsg("End time must be after start time.");
      return;
    }

    if (!currentUser) {
      onOpenAuth("login");
      return;
    }

    if (currentUser.role !== "farmer") {
      setErrorMsg("Switch or sign in with a Farmer account to submit equipment rental bookings.");
      return;
    }

    const { token } = getSavedSession();
    if (machine.dbId && token) {
      setSubmitting(true);
      try {
        if (deliveryAvailable && deliveryMethod === "delivery" && deliveryAddress.trim().length < 3) {
          setErrorMsg("Enter a valid delivery address when Owner Delivery is selected.");
          setSubmitting(false);
          return;
        }
        const res = await createBookingRequest(token, {
          machinery_id: machine.dbId,
          booking_date: startDate,
          booking_end_date: endDate >= startDate ? endDate : startDate,
          start_time: startTime,
          end_time: endTime,
          quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
          operator_selected: operatorAvailable && operatorSelected,
          delivery_method: deliveryAvailable && deliveryMethod === "delivery" ? "delivery" : "self_pickup",
          ...(deliveryAvailable && deliveryMethod === "delivery" ? { delivery_address: deliveryAddress.trim() } : {}),
        });
        setBookingConfirmed({
          id: res?.booking?.id || `BK-${Date.now().toString().slice(-4)}`,
          daysCount,
          estimateTotal: Number(res?.booking?.total_amount ?? res?.booking?.estimated_total ?? estimateTotal),
          status: res?.booking?.status || "pending",
        });
      } catch (err) {
        setErrorMsg(err.message || "Booking request failed.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Catalog showcase confirmation for signed-in farmer preview
    setBookingConfirmed({
      id: `SF-${Date.now().toString().slice(-5)}`,
      daysCount,
      estimateTotal,
      status: "pending",
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041A0F]/75 p-4 backdrop-blur-sm animate-fade-in-scale"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-emerald-900/20 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="sticky float-right top-4 right-4 z-20 m-4 flex h-9 w-9 items-center justify-center rounded-full bg-[#072617]/85 text-white hover:bg-[#072617] cursor-pointer"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left Image & Specs Summary */}
          <div className="bg-[#072617] p-6 text-white md:col-span-5">
            <div className="relative h-48 overflow-hidden rounded-2xl border border-white/20 bg-white">
              <img src={machine.image} alt={machine.name} className="h-full w-full object-cover" />
              <span className="absolute bottom-2.5 right-2.5 rounded-full bg-[#FACC15] px-3 py-1 text-xs font-extrabold text-[#052E16]">
                ₹{machine.price.toLocaleString("en-IN")}/{machine.priceUnit}
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0D3922] px-2.5 py-1 font-bold text-[#4ADE80]">
                <BadgeCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
                {machine.ownerName}
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-[#FACC15]">
                <Star className="h-3.5 w-3.5 fill-[#FACC15]" /> {machine.rating}
              </span>
            </div>

            <h3 id="detail-modal-title" className="mt-3 font-display text-xl font-extrabold">
              {machine.name}
            </h3>
            <p className="mt-1 text-xs font-medium text-emerald-100/80">{machine.description}</p>

            <div className="mt-4 space-y-2 border-t border-white/10 pt-3.5 text-xs">
              <p className="flex items-center gap-2 text-emerald-100">
                <MapPin className="h-4 w-4 text-[#FACC15]" />
                <span>
                  {machine.location} ({machine.distanceKm} km away)
                </span>
              </p>
              <p className="flex items-center gap-2 text-emerald-100">
                <Clock className="h-4 w-4 text-[#4ADE80]" />
                <span>Operating Hours: {machine.operatingHours}</span>
              </p>
              <p className="flex items-center gap-2 text-emerald-100">
                <Award className="h-4 w-4 text-[#FACC15]" />
                <span>Completed Rentals: {Number.isFinite(Number(machine.rentalsCount)) ? Number(machine.rentalsCount) : 0}</span>
              </p>
              {authorizedOwnerPhone ? (
                <p className="flex items-center gap-2 text-[#86EFAC]">
                  <Phone className="h-4 w-4 shrink-0 text-[#4ADE80]" />
                  <span>
                    Owner Contact:{" "}
                    <a
                      href={`tel:${String(authorizedOwnerPhone).replace(/[^\d+]/g, "")}`}
                      className="font-bold text-white underline hover:text-[#FACC15]"
                    >
                      {authorizedOwnerPhone}
                    </a>
                  </span>
                </p>
              ) : (
                <p className="flex items-start gap-2 text-emerald-200/90">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#FACC15]" />
                  <span>Contact details available after booking acceptance</span>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenGps(machine);
              }}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 py-2.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              <Navigation className="h-3.5 w-3.5 text-[#FACC15]" />
              <span>Preview Pickup Route on GPS Map</span>
            </button>
          </div>

          {/* Right Interactive Booking Form */}
          <div className="p-6 sm:p-7 md:col-span-7">
            {bookingConfirmed ? (
              <div className="py-10 text-center">
                <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DCFCE7] text-[#16A34A]">
                  <CheckCircle2 className="h-8 w-8" />
                </span>
                <h4 className="mt-4 font-display text-2xl font-extrabold text-[#072617]">
                  Booking Request Sent!
                </h4>
                <p className="mt-2 text-sm text-[#3E5B4B]">
                  Booking Reference <strong className="text-[#072617]">#{bookingConfirmed.id}</strong>{" "}
                  for {bookingConfirmed.daysCount}{" "}
                  {bookingConfirmed.daysCount === 1 ? "day" : "days"} — Estimated Total{" "}
                  <strong className="text-[#15803D]">
                    ₹{bookingConfirmed.estimateTotal.toLocaleString("en-IN")}
                  </strong>
                  .
                </p>
                <p className="mt-2 text-xs text-[#4A6857]">
                  Free cancellation remains open for the next 2 hours. You will see owner phone
                  details once accepted.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-6 rounded-full bg-[#072617] px-6 py-2.5 text-sm font-bold text-[#FACC15] cursor-pointer"
                >
                  Back to Machinery Fleet
                </button>
              </div>
            ) : (
              <form onSubmit={handleBookSubmit} className="space-y-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-[#16A34A] uppercase">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>Schedule Equipment Rental</span>
                  </span>
                  <h4 className="mt-1 font-display text-xl font-extrabold text-[#072617]">
                    Confirm Dates &amp; Estimate
                  </h4>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      Start Date
                    </label>
                    <input
                      type="date"
                      min={today}
                      required
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (endDate < e.target.value) setEndDate(e.target.value);
                      }}
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3 py-2 text-sm font-semibold text-[#072617] focus:border-[#16A34A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      End Date
                    </label>
                    <input
                      type="date"
                      min={startDate || today}
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3 py-2 text-sm font-semibold text-[#072617] focus:border-[#16A34A] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      Start Time
                    </label>
                    <input
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3 py-2 text-sm font-semibold text-[#072617] focus:border-[#16A34A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      End Time
                    </label>
                    <input
                      type="time"
                      required
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3 py-2 text-sm font-semibold text-[#072617] focus:border-[#16A34A] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Booking Quantity */}
                <div className="rounded-2xl border border-emerald-900/15 bg-[#F6F8F5] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#103D30]">
                      Quantity
                    </span>
                    <p className="text-xs text-[#425E4E]">
                      {(machine.availableQuantity ?? 1) <= 0
                        ? "Fully Booked / Out of Stock"
                        : `${machine.availableQuantity ?? machine.totalQuantity ?? 1} of ${machine.totalQuantity ?? 1} available`}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={(machine.availableQuantity ?? 1) <= 0 ? 0 : 1}
                    max={Math.max(1, machine.availableQuantity ?? 1)}
                    disabled={(machine.availableQuantity ?? 1) <= 0}
                    value={quantity}
                    onChange={(e) => {
                      const mx = Math.max(1, machine.availableQuantity ?? 1);
                      const v = Math.max(1, Math.min(mx, parseInt(e.target.value || "1", 10) || 1));
                      setQuantity(v);
                    }}
                    className="w-20 rounded-xl border border-emerald-900/15 bg-white px-3 py-1.5 text-center text-sm font-bold text-[#072617]"
                  />
                </div>

                {/* Operator Service Selection */}
                <div className="rounded-2xl border border-emerald-900/15 bg-[#F6F8F5] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#103D30]">
                      Operator Service
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        operatorAvailable
                          ? "bg-[#E8F5EE] text-[#103D30] border border-[#087F5B]/30"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {operatorAvailable
                        ? `Operator Available · ₹${Number(machine.operatorPrice).toLocaleString("en-IN")}/${operatorUnit}`
                        : "Operator Not Available"}
                    </span>
                  </div>
                  {operatorAvailable ? (
                    <>
                      {machine.operatorExperience && (
                        <p className="text-xs font-semibold text-[#103D30]">
                          Experience: {machine.operatorExperience}
                        </p>
                      )}
                      {machine.operatorDescription && (
                        <p className="text-xs text-[#355242]">{machine.operatorDescription}</p>
                      )}
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setOperatorSelected(false)}
                          className={`rounded-xl border px-3 py-2 text-left text-xs font-bold cursor-pointer ${
                            !operatorSelected
                              ? "border-[#087F5B] bg-[#E8F5EE] text-[#103D30]"
                              : "border-emerald-900/15 bg-white text-[#355242]"
                          }`}
                        >
                          <span className="block">Without Operator</span>
                          <span className="font-semibold text-[#087F5B]">₹0</span>
                        </button>
                        <button
                          type="button"
                          disabled={!operatorSlotAvailable}
                          onClick={() => { if (operatorSlotAvailable) setOperatorSelected(true); }}
                          className={`rounded-xl border px-3 py-2 text-left text-xs font-bold ${
                            !operatorSlotAvailable
                              ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-70"
                              : operatorSelected
                                ? "border-[#087F5B] bg-[#E8F5EE] text-[#103D30] cursor-pointer"
                                : "border-emerald-900/15 bg-white text-[#355242] cursor-pointer"
                          }`}
                        >
                          <span className="block">With Operator</span>
                          <span className="font-semibold text-[#087F5B]">
                            {operatorSlotAvailable
                              ? `₹${Number(machine.operatorPrice).toLocaleString("en-IN")}/${operatorUnit}`
                              : "Unavailable"}
                          </span>
                        </button>
                      </div>
                      {!operatorSlotAvailable && operatorUnavailReason && (
                        <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                          {operatorUnavailReason}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[#4A6857]">
                      Operator Not Available — book machinery without an operator.
                    </p>
                  )}
                </div>

                {/* Delivery & Self-Pickup Selection */}
                <div className="rounded-2xl border border-emerald-900/15 bg-[#F6F8F5] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#103D30]">
                      How would you like to receive the machinery?
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        deliveryAvailable
                          ? "bg-[#E8F5EE] text-[#103D30] border border-[#087F5B]/30"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {deliveryAvailable ? `Delivery +₹${Number(machine.deliveryPrice).toLocaleString("en-IN")}` : "Self-Pickup Only"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod("self_pickup")}
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-bold cursor-pointer ${
                        deliveryMethod !== "delivery"
                          ? "border-[#087F5B] bg-[#E8F5EE] text-[#103D30]"
                          : "border-emerald-900/15 bg-white text-[#355242]"
                      }`}
                    >
                      <span className="block">Self-Pickup</span>
                      <span className="font-semibold text-[#087F5B]">₹0</span>
                    </button>
                    <button
                      type="button"
                      disabled={!deliveryAvailable}
                      onClick={() => { if (deliveryAvailable) setDeliveryMethod("delivery"); }}
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-bold ${
                        !deliveryAvailable
                          ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-70"
                          : deliveryMethod === "delivery"
                            ? "border-[#087F5B] bg-[#E8F5EE] text-[#103D30] cursor-pointer"
                            : "border-emerald-900/15 bg-white text-[#355242] cursor-pointer"
                      }`}
                    >
                      <span className="block">Owner Delivery</span>
                      <span className="font-semibold text-[#087F5B]">
                        {deliveryAvailable ? `+₹${Number(machine.deliveryPrice).toLocaleString("en-IN")}` : "Unavailable"}
                      </span>
                    </button>
                  </div>
                  {deliveryAvailable && deliveryMethod === "delivery" ? (
                    <input
                      type="text"
                      maxLength={300}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Enter farm delivery address"
                      className="w-full rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-xs text-[#072617]"
                    />
                  ) : (
                    <p className="text-[11px] text-[#355242]">
                      Pickup at: <strong>{machine.pickupLocation || machine.location}</strong>
                      {machine.deliveryInstructions ? ` · ${machine.deliveryInstructions}` : ""}
                    </p>
                  )}
                </div>

                {/* Live Cost Summary */}
                <div className="rounded-2xl border border-emerald-900/10 bg-[#F4F8F4] p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#355242]">
                    <span>Machinery ({daysCount} {daysCount === 1 ? "day" : "days"}):</span>
                    <span>₹{pricingBreakdown.machineryAmount.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-[#355242]">
                    <span>Operator Charge:</span>
                    <span>₹{pricingBreakdown.operatorAmount.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-[#355242]">
                    <span>Delivery Charge ({deliveryAvailable && deliveryMethod === "delivery" ? "Owner Delivery" : "Self-Pickup"}):</span>
                    <span>₹{pricingBreakdown.deliveryAmount.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="pt-1.5 border-t border-emerald-900/10 flex items-baseline justify-between">
                    <span className="text-sm font-bold text-[#072617]">Final Total Amount</span>
                    <span className="font-display text-2xl font-extrabold text-[#15803D]">
                      ₹{estimateTotal.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#3A5747] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policyAccepted}
                    onChange={(e) => setPolicyAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#16A34A]"
                  />
                  <span>
                    I understand SmartFarm has ₹0 platform fee and permits free booking
                    cancellation within 2 hours of request submission.
                  </span>
                </label>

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
                  {!currentUser
                    ? "Sign In as Farmer to Confirm Booking →"
                    : submitting
                      ? "Submitting Request..."
                      : "Confirm Booking Request"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
