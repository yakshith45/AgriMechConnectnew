import React from "react";
import { Leaf } from "lucide-react";
import { classicPortalUrl } from "../services/api";

export default function Footer({ onNavigate, onOpenListModal, onOpenAuth }) {
  return (
    <footer className="border-t border-emerald-400/20 bg-gradient-to-b from-[#062817] to-[#041A0F] text-emerald-100/85">
      <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Column 1: Brand & Mission */}
          <div className="md:col-span-5">
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("home");
              }}
              className="inline-flex items-center gap-2.5"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#16A34A]/20 ring-1 ring-[#4ADE80]/40">
                <Leaf className="h-5 w-5 fill-[#4ADE80] text-[#4ADE80]" />
              </span>
              <span className="font-display text-2xl font-extrabold tracking-tight text-white">
                Smart<span className="text-[#4ADE80]">Farm</span>
              </span>
            </a>

            <p className="mt-3 max-w-sm text-sm leading-relaxed text-emerald-100/75">
              Connecting Dakshina Kannada farmers directly with verified local machinery owners.
              Shared equipment, zero platform fees, stronger harvests.
            </p>

            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-white/5 px-4 py-1.5 text-xs font-bold text-[#FACC15]">
              Rent · Farm · Grow Together
            </div>
          </div>

          {/* Column 2: Explore */}
          <div className="md:col-span-3">
            <h3 className="font-display text-xs font-extrabold tracking-wider text-[#FACC15] uppercase">
              Explore SmartFarm
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm">
              {[
                { id: "home", label: "Home" },
                { id: "machinery", label: "Available Machinery" },
                { id: "services", label: "Owner Verification" },
                { id: "gps-navigation", label: "GPS Road Navigation" },
                { id: "about", label: "About Us" },
                { id: "contact", label: "Contact Support" },
              ].map((link) => (
                <li key={link.id}>
                  <a
                    href={`#${link.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(link.id);
                    }}
                    className="transition hover:text-white"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Portals & Policies */}
          <div className="md:col-span-4">
            <h3 className="font-display text-xs font-extrabold tracking-wider text-[#FACC15] uppercase">
              Portals &amp; Safeguards
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenAuth("login")}
                  className="transition hover:text-white cursor-pointer"
                >
                  Farmer / Owner Sign In
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenListModal}
                  className="transition hover:text-white cursor-pointer"
                >
                  List Your Machinery ↗
                </button>
              </li>
              <li>
                <a
                  href={classicPortalUrl("terms-and-conditions.html")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition hover:text-white"
                >
                  Terms &amp; Conditions
                </a>
              </li>
              <li>
                <a
                  href={classicPortalUrl("privacy-policy.html")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition hover:text-white"
                >
                  Privacy Guard Policy
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-emerald-100/65">
          <p>© 2026 SmartFarm · Powered by AgriMachConnect. All rights reserved.</p>
          <p className="font-semibold text-[#86EFAC]">
            Serving 25 km Radius Around Sullia, Karnataka
          </p>
        </div>
      </div>
    </footer>
  );
}

