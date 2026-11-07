/**
 * AgriMachConnect - Localized Map & Location Integration Helper
 * Provides multilingual geocoding, reverse geocoding, and tile layer configuration
 * across English ('en'), Kannada ('kn'), and Hindi ('hi').
 */

(function () {
    "use strict";

    const NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";
    const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
    const PHOTON_REVERSE_URL = "https://photon.komoot.io/reverse";
    const PHOTON_SEARCH_URL = "https://photon.komoot.io/api/";

    // Cache to prevent repetitive requests for the same coordinates & language
    const geocodeCache = new Map();

    /**
     * Multilingual reverse geocoding with Nominatim & graceful fallback
     */
    async function reverseGeocodeLocalized(lat, lng, lang = "en") {
        if (!lat || !lng) return null;
        const cacheKey = `rev_${Number(lat).toFixed(4)}_${Number(lng).toFixed(4)}_${lang}`;
        if (geocodeCache.has(cacheKey)) {
            return geocodeCache.get(cacheKey);
        }

        let result = null;

        // 1. Query OpenStreetMap Nominatim with accept-language parameter
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 4000);
            const res = await fetch(`${NOMINATIM_REVERSE_URL}?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=${lang}&zoom=18&addressdetails=1`, {
                headers: { "Accept": "application/json" },
                signal: controller.signal
            });
            clearTimeout(timer);
            if (res.ok) {
                const data = await res.json();
                if (data && data.address) {
                    const addr = data.address;
                    const village = addr.village || addr.suburb || addr.neighbourhood || addr.hamlet || addr.town || addr.city || addr.county || "";
                    const taluk = addr.county || addr.taluk || addr.subdistrict || "";
                    const district = addr.state_district || addr.district || "";
                    const state = addr.state || "";
                    const country = addr.country || "";

                    result = {
                        displayName: data.display_name,
                        village: village,
                        taluk: taluk,
                        district: district,
                        state: state,
                        country: country,
                        lat: Number(lat),
                        lng: Number(lng),
                        source: "nominatim",
                        language: lang
                    };
                }
            }
        } catch (e) {
            console.warn("[MapConfig] Nominatim reverse geocode attempt:", e.message);
        }

        // 2. Fallback to Photon if Nominatim failed or returned empty
        if (!result) {
            try {
                const pRes = await fetch(`${PHOTON_REVERSE_URL}?lat=${lat}&lon=${lng}&lang=en`);
                if (pRes.ok) {
                    const pData = await pRes.json();
                    const feature = pData.features?.[0];
                    if (feature && feature.properties) {
                        const p = feature.properties;
                        const village = p.village || p.name || p.city || p.town || p.district || "";
                        const taluk = p.district || p.county || "";
                        const state = p.state || "";
                        const country = p.country || "";
                        const labelParts = [village, taluk, state, country].filter(Boolean);

                        result = {
                            displayName: labelParts.join(", "),
                            village: village,
                            taluk: taluk,
                            district: p.district || "",
                            state: state,
                            country: country,
                            lat: Number(lat),
                            lng: Number(lng),
                            source: "photon_fallback",
                            language: "en"
                        };
                    }
                }
            } catch (err) {
                console.warn("[MapConfig] Photon fallback reverse geocode failed:", err.message);
            }
        }

        if (result) {
            geocodeCache.set(cacheKey, result);
        }
        return result;
    }

    /**
     * Multilingual location search with Nominatim & graceful fallback
     */
    async function searchLocalized(query, lang = "en") {
        if (!query || query.trim().length < 2) return [];
        const cacheKey = `search_${query.trim().toLowerCase()}_${lang}`;
        if (geocodeCache.has(cacheKey)) {
            return geocodeCache.get(cacheKey);
        }

        let items = [];

        // 1. Try Nominatim with accept-language and bounded regional search
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 4000);
            const res = await fetch(`${NOMINATIM_SEARCH_URL}?format=jsonv2&q=${encodeURIComponent(query)}&accept-language=${lang}&countrycodes=in&viewbox=74.8,12.8,75.8,12.3&bounded=0&limit=6&addressdetails=1`, {
                headers: { "Accept": "application/json" },
                signal: controller.signal
            });
            clearTimeout(timer);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data) && data.length > 0) {
                    items = data.map(d => ({
                        displayName: d.display_name,
                        name: d.name || d.display_name.split(",")[0],
                        lat: parseFloat(d.lat),
                        lng: parseFloat(d.lon),
                        address: d.address || {},
                        source: "nominatim"
                    }));
                }
            }
        } catch (e) {
            console.warn("[MapConfig] Nominatim search attempt:", e.message);
        }

        // 2. Fallback to Photon if Nominatim returned 0 items
        if (items.length === 0) {
            try {
                const pRes = await fetch(`${PHOTON_SEARCH_URL}?q=${encodeURIComponent(query)}&lat=12.5645&lon=75.3888&limit=6`);
                if (pRes.ok) {
                    const pData = await pRes.json();
                    if (pData.features) {
                        items = pData.features.map(f => {
                            const p = f.properties;
                            const name = p.name || p.village || p.city || "";
                            const parts = [name, p.district || p.county, p.state, p.country].filter(Boolean);
                            return {
                                displayName: parts.join(", "),
                                name: name,
                                lat: f.geometry.coordinates[1],
                                lng: f.geometry.coordinates[0],
                                address: p,
                                source: "photon_fallback"
                            };
                        });
                    }
                }
            } catch (err) {
                console.warn("[MapConfig] Photon search fallback failed:", err.message);
            }
        }

        if (items.length > 0) {
            geocodeCache.set(cacheKey, items);
        }
        return items;
    }

    /**
     * Get Tile Layer URL and localized attribution
     */
    function getTileLayerConfig(lang = "en") {
        const maptilerKey = window.AGRIMACHCONNECT_MAP_CONFIG?.maptilerApiKey;
        if (maptilerKey) {
            return {
                url: `https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=${maptilerKey}&language=${lang}`,
                options: {
                    maxZoom: 19,
                    attribution: '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'
                }
            };
        }

        // Standard clean OpenStreetMap tile layer with localized attribution
        const localizedAttribution = lang === "kn"
            ? 'ನಕ್ಷೆ ಡೇಟಾ &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> ಕೊಡುಗೆದಾರರು. ಸ್ಥಳ ಸೇವೆಗಳು: Nominatim (ಕನ್ನಡ).'
            : lang === "hi"
            ? 'मानचित्र डेटा &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> योगदानकर्ता। स्थान सेवाएं: Nominatim (हिन्दी).'
            : 'Map data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors. Localized places via Nominatim.';

        return {
            url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            options: {
                maxZoom: 19,
                attribution: localizedAttribution
            }
        };
    }

    window.AGRIMACHCONNECT_MAP_CONFIG = {
        googleMapsApiKey: "",
        maptilerApiKey: "",
        reverseGeocodeLocalized,
        searchLocalized,
        getTileLayerConfig
    };
})();
