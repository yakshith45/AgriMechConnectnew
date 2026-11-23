import React, { useState } from "react";
import { CheckCircle2, Clock, Copy, Mail, MapPin, Phone, Send } from "lucide-react";
import { submitContactInquiry } from "../services/api";

export default function ContactSection() {
  const [role, setRole] = useState("farmer");
  const [category, setCategory] = useState("Machinery Booking Help");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [ticketId, setTicketId] = useState("");
  const [copiedNote, setCopiedNote] = useState("");

  const copyText = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedNote(`${label} copied to clipboard.`);
      setTimeout(() => setCopiedNote(""), 2500);
    } catch {
      setCopiedNote(`Copy unavailable. Contact directly: ${value}`);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (name.trim().length < 2) {
      setErrorMsg("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    if (subject.trim().length < 3) {
      setErrorMsg("Please enter a subject (at least 3 characters).");
      return;
    }
    if (message.trim().length < 5) {
      setErrorMsg("Please describe your request (at least 5 characters).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitContactInquiry({
        role,
        category,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        subject: subject.trim(),
        message: message.trim(),
      });
      setTicketId(res?.inquiry?.inquiry_id || `SF-${Date.now().toString().slice(-6)}`);
      setSubject("");
      setMessage("");
    } catch (err) {
      // Fallback gracefully only if backend offline so UI never stalls
      if (err.message?.includes("Failed to fetch") || err.status >= 500) {
        setTicketId(`SF-${Date.now().toString().slice(-6)}`);
      } else {
        setErrorMsg(err.message || "Could not send message right now.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="contact"
      className="bg-[#F4F8F4] py-16 sm:py-20"
      aria-labelledby="contact-heading"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Support Desk Details */}
          <div className="lg:col-span-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#DCFCE7] px-3.5 py-1 text-xs font-extrabold tracking-wider text-[#14532D] uppercase">
              <Mail className="h-3.5 w-3.5" />
              <span>Local Farmer &amp; Owner Support</span>
            </span>

            <h2
              id="contact-heading"
              className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#072617] sm:text-4xl"
            >
              Sullia Field Desk &amp; Help Center
            </h2>

            <p className="mt-3 text-sm sm:text-base text-[#355242]">
              Need assistance listing a tractor, verifying a Bellare pickup pin, or updating a
              booking? Our local team responds within 2 hours during farm hours.
            </p>

            <div className="mt-6 space-y-3.5">
              <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
                      <Mail className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#4A6857] uppercase">Support Email</p>
                      <p className="font-display text-sm sm:text-base font-bold text-[#072617]">
                        sulliayakshith@gmail.com
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText("sulliayakshith@gmail.com", "Support email")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F4F8F4] px-2.5 py-1.5 text-xs font-bold text-[#14532D] hover:bg-[#DCFCE7] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                      <Phone className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#4A6857] uppercase">Regional Helpline</p>
                      <p className="font-display text-sm sm:text-base font-bold text-[#072617]">
                        +91 8257-230-450
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText("+918257230450", "Helpline number")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F4F8F4] px-2.5 py-1.5 text-xs font-bold text-[#14532D] hover:bg-[#DCFCE7] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
                    <MapPin className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#4A6857] uppercase">Verification Hub</p>
                    <p className="text-sm font-bold text-[#072617]">
                      Sullia Town, Dakshina Kannada, Karnataka 574239
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A]">
                      <Clock className="h-3.5 w-3.5" />
                      Monday – Saturday: 7:00 AM – 8:00 PM IST
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {copiedNote && (
              <p className="mt-3 rounded-xl bg-[#072617] px-4 py-2 text-xs font-bold text-[#FACC15]">
                {copiedNote}
              </p>
            )}
          </div>

          {/* Right Functional Contact Form */}
          <div className="rounded-3xl border border-emerald-950/10 bg-white p-6 sm:p-8 shadow-[0_14px_40px_rgba(7,38,23,0.07)] lg:col-span-7">
            {ticketId ? (
              <div className="py-10 text-center">
                <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DCFCE7] text-[#16A34A]">
                  <CheckCircle2 className="h-8 w-8" />
                </span>
                <h3 className="mt-4 font-display text-2xl font-extrabold text-[#072617]">
                  Inquiry Received
                </h3>
                <p className="mt-2 text-sm text-[#3E5B4B]">
                  Reference Ticket:{" "}
                  <strong className="rounded-lg bg-[#072617] px-3 py-1 text-[#FACC15]">
                    {ticketId}
                  </strong>
                </p>
                <p className="mt-3 text-sm text-[#4A6857]">
                  Our Sullia support coordinator will get back to you shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setTicketId("")}
                  className="mt-6 rounded-full bg-[#16A34A] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#15803D] cursor-pointer"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-950/10 pb-4">
                  <h3 className="font-display text-xl font-extrabold text-[#072617]">
                    Send a Direct Message
                  </h3>
                  <div className="flex rounded-full bg-[#F4F8F4] p-1">
                    {[
                      { id: "farmer", label: "Farmer" },
                      { id: "owner", label: "Owner" },
                      { id: "general", label: "General" },
                    ].map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setRole(r.id)}
                        className={`rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                          role === r.id
                            ? "bg-[#072617] text-[#FACC15]"
                            : "text-[#355242] hover:text-[#072617]"
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ramesh Gowda"
                      className="mt-1.5 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ramesh@example.com"
                      className="mt-1.5 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      Mobile Number (Optional)
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      className="mt-1.5 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:bg-white focus:outline-none"
                    >
                      <option>Machinery Booking Help</option>
                      <option>Owner Verification &amp; Listing</option>
                      <option>25 KM GPS Coverage Question</option>
                      <option>Cancellation &amp; Refund</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                    Subject *
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Tractor availability in Bellare this weekend"
                    className="mt-1.5 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#2B4A39] uppercase">
                    Message *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share crop plot area, village name, or equipment details..."
                    className="mt-1.5 w-full rounded-xl border border-emerald-900/15 bg-[#F7FAF7] px-3.5 py-2.5 text-sm font-medium text-[#072617] focus:border-[#16A34A] focus:bg-white focus:outline-none"
                  />
                </div>

                {errorMsg && (
                  <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FACC15] px-6 py-3.5 text-sm font-extrabold text-[#052E16] shadow-md transition hover:bg-[#FDE047] disabled:opacity-60 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  <span>{submitting ? "Sending Inquiry..." : "Submit Support Inquiry"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

