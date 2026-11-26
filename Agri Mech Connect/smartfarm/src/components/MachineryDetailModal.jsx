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
  const [policyAccepted, setPolicyAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [bookingConfirmed, setBookingConfirmed] = useState(null);
  const [authorizedOwnerPhone, setAuthorizedOwnerPhone] = useState(null);

  useEffect(() => {
    setStartDate(today);
    setEndDate(today);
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

  const estimateTotal = useMemo(() => {
    if (!machine) return 0;
    if (machine.priceUnit === "hour") {
      const [sh, sm] = startTime.split(":").map(Number);
      const [eh, em] = endTime.split(":").map(Number);
      const hrs = Math.max(1, (eh * 60 + em - (sh * 60 + sm)) / 60);
      return Math.round(machine.price * hrs * daysCount);
    }
    return Math.round(machine.price * daysCount);
  }, [machine, daysCount, startTime, endTime]);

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
        const res = await createBookingRequest(token, {
          machinery_id: machine.dbId,
          booking_date: startDate,
          booking_end_date: endDate >= startDate ? endDate : startDate,
          start_time: startTime,
          end_time: endTime,
        });
        setBookingConfirmed({
          id: res?.booking?.id || `BK-${Date.now().toString().slice(-4)}`,
          daysCount,
          estimateTotal,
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

                {/* Live Cost Summary */}
                <div className="rounded-2xl border border-emerald-900/10 bg-[#F4F8F4] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#355242]">
                    <span>
                      Duration: {daysCount} {daysCount === 1 ? "day" : "days"} · Fee ₹0
                    </span>
                    <span className="font-bold text-[#16A34A]">Pay on pickup</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="text-sm font-bold text-[#072617]">Estimated Rental Total</span>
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
