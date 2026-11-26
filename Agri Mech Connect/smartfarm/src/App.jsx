import React, { useCallback, useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import HeroSection from "./components/HeroSection";
import MachineryExplorer from "./components/MachineryExplorer";
import OwnerVerificationSection from "./components/OwnerVerificationSection";
import RentalPricingSection from "./components/RentalPricingSection";
import GpsNavigationSection from "./components/GpsNavigationSection";
import AboutSection from "./components/AboutSection";
import ContactSection from "./components/ContactSection";
import Footer from "./components/Footer";
import MachineryDetailModal from "./components/MachineryDetailModal";
import ListMachineryModal from "./components/ListMachineryModal";
import AuthModal from "./components/AuthModal";
import { Wifi, WifiOff } from "lucide-react";
import { INITIAL_MACHINERY_CATALOG, normalizeApiListing } from "./data/machineryData";
import {
  clearSession,
  fetchAuthenticatedMachinery,
  fetchPublicMachinery,
  getSavedSession,
  subscribeNetworkEvents,
} from "./services/api";

const SECTION_IDS = ["home", "machinery", "services", "gps-navigation", "about", "contact"];

export default function App() {
  const [listings, setListings] = useState(INITIAL_MACHINERY_CATALOG);
  const [isSyncingDb, setIsSyncingDb] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== "undefined" && navigator.onLine === false
  );
  const [isSlow, setIsSlow] = useState(false);
  const [cachedSyncInfo, setCachedSyncInfo] = useState(null);

  const [activeSection, setActiveSection] = useState("home");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [maxRadius, setMaxRadius] = useState(25);

  const [focusedGpsMachine, setFocusedGpsMachine] = useState(INITIAL_MACHINERY_CATALOG[0]);
  const [detailMachine, setDetailMachine] = useState(null);
  const [listModalOpen, setListModalOpen] = useState(false);
  const [authModalState, setAuthModalState] = useState({ open: false, mode: "login" });

  const [currentUser, setCurrentUser] = useState(() => getSavedSession().user);

  // Sync live machinery records from AgriMachConnect Express/PostgreSQL API when available
  const syncLiveListings = useCallback(async () => {
    setIsSyncingDb(true);
    try {
      const { token, user } = getSavedSession();
      let apiRows = null;

      if (token && user?.role === "farmer") {
        try {
          apiRows = await fetchAuthenticatedMachinery(token);
        } catch {
          apiRows = await fetchPublicMachinery();
        }
      } else {
        apiRows = await fetchPublicMachinery();
      }

      if (Array.isArray(apiRows) && apiRows.length > 0) {
        const normalizedDb = apiRows.map(normalizeApiListing);
        const dbNames = new Set(normalizedDb.map((item) => item.name.toLowerCase()));
        const complementary = INITIAL_MACHINERY_CATALOG.filter(
          (item) => !dbNames.has(item.name.toLowerCase())
        );
        const merged = [...normalizedDb, ...complementary];
        setListings(merged);
        setFocusedGpsMachine(merged[0]);
        if (apiRows.__fromCache) {
          setCachedSyncInfo({ cachedAt: apiRows.__cachedAt });
        } else {
          setCachedSyncInfo(null);
        }
      }
    } catch {
      // Backend public endpoint unavailable: keep loaded/curated fleet cleanly
    } finally {
      setIsSyncingDb(false);
    }
  }, []);

  useEffect(() => {
    syncLiveListings();
  }, [syncLiveListings]);

  useEffect(() => {
    const unsub = subscribeNetworkEvents((evt) => {
      if (evt.type === "offline") setIsOffline(Boolean(evt.offline));
      if (evt.type === "slow") setIsSlow(Boolean(evt.active));
    });
    const onOffline = () => setIsOffline(true);
    const onOnline = () => {
      setIsOffline(false);
      syncLiveListings();
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      unsub();
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [syncLiveListings]);

  // Active nav highlighting synchronized with viewport scroll position
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visible.length > 0) {
          const id = visible[0].target.id;
          setActiveSection(id === "gps-navigation" ? "services" : id);
        }
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: [0.1, 0.35] }
    );

    SECTION_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const scrollToSection = useCallback((sectionId) => {
    setActiveSection(sectionId === "gps-navigation" ? "services" : sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const handleSearchChange = (value) => {
    setSearchQuery(value);
  };

  const handleSearchSubmit = () => {
    scrollToSection("machinery");
  };

  const handleExploreMachinery = () => {
    setSelectedCategory("all");
    scrollToSection("machinery");
  };

  const handleSelectCategoryAndScroll = (categoryId) => {
    setSelectedCategory(categoryId);
    scrollToSection("machinery");
  };

  const handleSelectFeaturedMachine = (showcaseTab) => {
    const matched =
      listings.find((item) => item.id === showcaseTab.listingId) ||
      listings.find((item) => item.category === showcaseTab.key) ||
      listings[0];
    setDetailMachine(matched);
  };

  const handleOpenGps = (machineOrTab) => {
    const target =
      listings.find((item) => item.id === machineOrTab?.id || item.id === machineOrTab?.listingId) ||
      listings[0];
    setFocusedGpsMachine(target);
    scrollToSection("gps-navigation");
  };

  const handleMachineryAdded = (newItem) => {
    setListings((prev) => [newItem, ...prev]);
    setFocusedGpsMachine(newItem);
  };

  const handleLogout = () => {
    clearSession();
    setCurrentUser(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F5] text-[#24352F]">
      {(isOffline || isSlow) && (
        <div
          role={isOffline ? "alert" : "status"}
          aria-live={isOffline ? "assertive" : "polite"}
          className={`fixed top-3 left-1/2 -translate-x-1/2 z-[10050] w-[min(620px,calc(100vw-24px))] rounded-2xl px-4 py-3 shadow-xl border flex items-center justify-between gap-3 ${
            isOffline
              ? "bg-[#103D30] text-white border-[#F2C14E]/80"
              : "bg-white text-[#24352F] border-[#F2C14E]"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                isOffline
                  ? "bg-[#F2C14E]/20 text-[#F2C14E]"
                  : "bg-[#FEF8E6] text-[#103D30]"
              }`}
            >
              {isOffline ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug">
                {isOffline
                  ? "You're currently offline."
                  : "Your connection is a little slow. Loading may take longer."}
              </p>
              {isOffline && (
                <p className="text-xs opacity-85">
                  Please check your internet connection and try again.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => syncLiveListings()}
            className="shrink-0 rounded-full bg-[#F2C14E] px-3.5 py-1.5 text-xs font-extrabold text-[#103D30] hover:bg-[#F7CE6B] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <Navbar
        activeSection={activeSection}
        onNavigate={scrollToSection}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        onSearchSubmit={handleSearchSubmit}
        currentUser={currentUser}
        onOpenAuth={(mode = "login") => setAuthModalState({ open: true, mode })}
        onLogout={handleLogout}
        onOpenListModal={() => setListModalOpen(true)}
      />

      <main className="flex-1">
        <HeroSection
          onExploreMachinery={handleExploreMachinery}
          onOpenListModal={() => setListModalOpen(true)}
          onSelectFeaturedMachine={handleSelectFeaturedMachine}
          onOpenGpsForMachine={handleOpenGps}
        />

        <MachineryExplorer
          listings={listings}
          isSyncingDb={isSyncingDb}
          cachedSyncInfo={cachedSyncInfo}
          onRetrySync={syncLiveListings}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          maxRadius={maxRadius}
          onRadiusChange={setMaxRadius}
          onInspectMachine={setDetailMachine}
          onLocateMachine={handleOpenGps}
          onOpenListModal={() => setListModalOpen(true)}
        />

        <OwnerVerificationSection
          onOpenListModal={() => setListModalOpen(true)}
          onExploreMachinery={handleExploreMachinery}
        />

        <RentalPricingSection onSelectCategory={handleSelectCategoryAndScroll} />

        <GpsNavigationSection
          listings={listings}
          focusedMachine={focusedGpsMachine}
          onSelectFocusedMachine={setFocusedGpsMachine}
          onInspectMachine={setDetailMachine}
        />

        <AboutSection
          onExploreMachinery={handleExploreMachinery}
          onOpenListModal={() => setListModalOpen(true)}
        />

        <ContactSection />
      </main>

      <Footer
        onNavigate={scrollToSection}
        onOpenListModal={() => setListModalOpen(true)}
        onOpenAuth={(mode = "login") => setAuthModalState({ open: true, mode })}
      />

      <MachineryDetailModal
        machine={detailMachine}
        onClose={() => setDetailMachine(null)}
        onOpenGps={handleOpenGps}
        onOpenAuth={(mode = "login") => {
          setDetailMachine(null);
          setAuthModalState({ open: true, mode });
        }}
        currentUser={currentUser}
      />

      <ListMachineryModal
        isOpen={listModalOpen}
        onClose={() => setListModalOpen(false)}
        currentUser={currentUser}
        onOpenAuth={(mode = "register") => setAuthModalState({ open: true, mode })}
        onMachineryAdded={handleMachineryAdded}
      />

      <AuthModal
        isOpen={authModalState.open}
        initialMode={authModalState.mode}
        onClose={() => setAuthModalState({ open: false, mode: "login" })}
        onAuthenticated={(user) => {
          setCurrentUser(user);
          syncLiveListings();
        }}
      />
    </div>
  );
}

