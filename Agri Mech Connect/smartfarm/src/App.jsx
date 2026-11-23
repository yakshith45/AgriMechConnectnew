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
import { INITIAL_MACHINERY_CATALOG, normalizeApiListing } from "./data/machineryData";
import {
  clearSession,
  fetchAuthenticatedMachinery,
  fetchPublicMachinery,
  getSavedSession,
} from "./services/api";

const SECTION_IDS = ["home", "machinery", "services", "gps-navigation", "about", "contact"];

export default function App() {
  const [listings, setListings] = useState(INITIAL_MACHINERY_CATALOG);
  const [isSyncingDb, setIsSyncingDb] = useState(false);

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
      }
    } catch {
      // Backend public endpoint unavailable (e.g. legacy backend instance): keep curated fleet
    } finally {
      setIsSyncingDb(false);
    }
  }, []);

  useEffect(() => {
    syncLiveListings();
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
    <div className="min-h-screen flex flex-col bg-[#F4F8F4]">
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

