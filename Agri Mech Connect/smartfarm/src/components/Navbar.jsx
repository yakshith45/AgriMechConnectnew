import React, { useState } from "react";
import { Menu, Search, User, X, LogOut, LayoutDashboard, PlusCircle } from "lucide-react";

const NAV_ITEMS = [
  { id: "home", label: "Home" },
  { id: "machinery", label: "Machinery" },
  { id: "services", label: "Services" },
  { id: "about", label: "About" },
  { id: "contact", label: "Contact" },
];

export default function Navbar({
  activeSection,
  onNavigate,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  currentUser,
  onOpenAuth,
  onLogout,
  onOpenListModal,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const handleNavClick = (sectionId) => {
    setMobileMenuOpen(false);
    onNavigate(sectionId);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    onSearchSubmit();
  };

  const userInitial = currentUser?.name ? currentUser.name.trim().charAt(0).toUpperCase() : null;

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/15 bg-gradient-to-b from-[#06291D]/95 via-[#093224]/88 to-[#0B3929]/80 backdrop-blur-lg shadow-[0_6px_28px_rgba(3,20,12,0.35)]">
      <div className="mx-auto flex h-[68px] max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Brand Logo: Dual Green Leaves + SmartFarm */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick("home");
          }}
          className="group flex shrink-0 items-center gap-2.5 rounded-xl py-1 pr-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
          aria-label="SmartFarm Home"
        >
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-[#4ADE80]/40 transition-transform duration-200 group-hover:scale-105">
            <svg
              viewBox="0 0 36 36"
              fill="none"
              className="h-7 w-7"
              aria-hidden="true"
            >
              <path
                d="M17.5 29C17.5 29 9 25 7.5 16.5C6.3 9.7 11.8 6 11.8 6C11.8 6 16.2 10.6 17.5 17.8C18.2 21.8 17.5 29 17.5 29Z"
                fill="url(#sfLeafLeft)"
              />
              <path
                d="M18 29C18 29 27.5 24 28.5 14.5C29.4 6.5 23.2 4 23.2 4C23.2 4 18.4 9.5 17.6 17.2C17.1 21.7 18 29 18 29Z"
                fill="url(#sfLeafRight)"
              />
              <path
                d="M18 29.5V14.5M18 22L22.5 17.5M17.5 20L13 15.5"
                stroke="#062817"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <defs>
                <linearGradient id="sfLeafLeft" x1="7" y1="6" x2="18" y2="29" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#86EFAC" />
                  <stop offset="1" stopColor="#16A34A" />
                </linearGradient>
                <linearGradient id="sfLeafRight" x1="28" y1="4" x2="18" y2="29" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#4ADE80" />
                  <stop offset="1" stopColor="#15803D" />
                </linearGradient>
              </defs>
            </svg>
          </span>
          <span className="font-display text-xl sm:text-[22px] font-extrabold tracking-tight text-white">
            Smart<span className="text-[#4ADE80]">Farm</span>
          </span>
        </a>

        {/* Desktop Center Navigation */}
        <nav className="hidden lg:flex items-center gap-1.5" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item.id);
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-all duration-200 ${isActive
                    ? "bg-[#16A34A] text-white shadow-[0_3px_14px_rgba(22,163,74,0.48)] ring-1 ring-[#4ADE80]/50"
                    : "text-white/90 hover:bg-white/10 hover:text-white"
                  }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Right Utility Cluster: Search Pill + Account Button + Mobile Toggle */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <form
            onSubmit={handleFormSubmit}
            className="hidden sm:flex items-center gap-2 rounded-full border border-white/25 bg-[#061D14]/65 px-3.5 py-1.5 transition-all duration-200 focus-within:border-[#FACC15] focus-within:bg-[#061D14]/90 md:w-56 lg:w-60"
            role="search"
          >
            <button
              type="submit"
              aria-label="Run machinery search"
              className="shrink-0 text-white/75 hover:text-[#FACC15] cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search machinery..."
              aria-label="Search machinery"
              className="w-full bg-transparent text-sm text-white placeholder:text-white/65 focus:outline-none"
            />
          </form>

          {/* User Profile Icon / Account Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (currentUser) {
                  setAccountMenuOpen((prev) => !prev);
                } else {
                  onOpenAuth("login");
                }
              }}
              aria-label={currentUser ? `Account: ${currentUser.name}` : "Sign in or register"}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/45 bg-white/15 text-white shadow-sm transition-all duration-200 hover:border-[#FACC15] hover:bg-white/25 cursor-pointer"
            >
              {userInitial ? (
                <span className="font-display text-sm font-bold text-[#FACC15]">{userInitial}</span>
              ) : (
                <User className="h-4 w-4" />
              )}
              {currentUser && (
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#06291D] bg-[#4ADE80]" />
              )}
            </button>

            {accountMenuOpen && currentUser && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-emerald-400/25 bg-[#07291A]/95 p-3 text-white shadow-2xl backdrop-blur-xl animate-fade-in-scale">
                <div className="border-b border-white/10 pb-2.5 mb-2">
                  <p className="font-display text-sm font-bold text-white truncate">{currentUser.name}</p>
                  <p className="text-xs font-medium text-[#86EFAC] capitalize">
                    {currentUser.role === "owner" ? "Verified Machinery Owner" : "Registered Farmer"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    handleNavClick("machinery");
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-white/90 hover:bg-white/10 cursor-pointer"
                >
                  <LayoutDashboard className="h-4 w-4 text-[#4ADE80]" />
                  <span>Browse Available Machinery</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onOpenListModal();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-white/90 hover:bg-white/10 cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4 text-[#FACC15]" />
                  <span>List Your Machinery</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onLogout();
                  }}
                  className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-red-200 hover:bg-red-500/20 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Log Out</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="flex lg:hidden h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile & Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-white/10 bg-[#052316]/98 px-4 py-4 backdrop-blur-xl lg:hidden animate-fade-in-scale">
          <form onSubmit={handleFormSubmit} className="mb-3 flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 sm:hidden">
            <Search className="h-4 w-4 text-white/75" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search machinery..."
              className="w-full bg-transparent text-sm text-white placeholder:text-white/65 focus:outline-none"
            />
          </form>

          <nav className="grid grid-cols-1 gap-1.5" aria-label="Mobile Navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.id);
                  }}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${isActive
                      ? "bg-[#16A34A] text-white"
                      : "bg-white/5 text-white/90 hover:bg-white/10"
                    }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAuth("login");
              }}
              className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white cursor-pointer"
            >
              {currentUser ? currentUser.name : "Login / Account"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenListModal();
              }}
              className="rounded-xl bg-[#FACC15] px-3 py-2 text-xs font-extrabold text-[#052E16] cursor-pointer"
            >
              List Machinery ↗
            </button>
          </div>
        </div>
      )}
    </header>
  );
}