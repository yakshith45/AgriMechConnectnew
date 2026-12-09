export const SULLIA_CENTER = {
  lat: 12.561,
  lng: 75.387,
  radiusKm: 25,
  label: "Sullia Center, Dakshina Kannada",
};

export const SULLIA_HUBS = [
  { id: "sullia-town", name: "Sullia Town Center", lat: 12.5645, lng: 75.3895, distanceKm: 0.5 },
  { id: "jalsoor", name: "Jalsoor, Sullia", lat: 12.578, lng: 75.349, distanceKm: 4.5 },
  { id: "aletty", name: "Aletty Road, Sullia", lat: 12.536, lng: 75.381, distanceKm: 2.9 },
  { id: "bellare", name: "Bellare, Dakshina Kannada", lat: 12.634, lng: 75.351, distanceKm: 9.0 },
  { id: "guthigar", name: "Guthigar, Sullia", lat: 12.616, lng: 75.502, distanceKm: 13.9 },
  { id: "subrahmanya", name: "Subrahmanya Road, Sullia", lat: 12.662, lng: 75.534, distanceKm: 19.5 },
];

export const CATEGORY_OPTIONS = [
  { id: "all", label: "All Equipment", shortLabel: "All" },
  { id: "tractor", label: "Tractors", shortLabel: "Tractor" },
  { id: "tiller", label: "Power Tillers", shortLabel: "Tiller" },
  { id: "sprayer", label: "Adike Sprayers", shortLabel: "Sprayer" },
  { id: "drone", label: "Agri Drones", shortLabel: "Drone" },
  { id: "harvester", label: "Harvesters", shortLabel: "Harvester" },
  { id: "implements", label: "Implements & Trailers", shortLabel: "Implements" },
];

export const FEATURED_SHOWCASE_TABS = [
  {
    key: "tractor",
    tabLabel: "Tractor",
    name: "Mahindra 575 DI Heavy-Duty Tractor",
    subtitle: "High-Power Utility Tractor • 3.8 km from Sullia Center",
    specPill: "45 HP Diesel",
    pricePill: "₹1,200",
    priceNumeric: 1200,
    priceUnit: "day",
    rating: "4.9",
    rentalsCount: 42,
    distanceKm: 3.8,
    location: "Gandhinagar, Sullia",
    lat: 12.567,
    lng: 75.353,
    image: "/images/Mahindra Tractor in Sunny Fields.png",
    listingId: "sf-tractor-1",
  },
  {
    key: "tiller",
    tabLabel: "Tiller",
    name: "VST Shakti 130 DI Power Tiller",
    subtitle: "Wetland & Arecanut Rotary Tiller • 5.2 km from Sullia Center",
    specPill: "13 HP Rotary",
    pricePill: "₹650",
    priceNumeric: 650,
    priceUnit: "day",
    rating: "4.8",
    rentalsCount: 31,
    distanceKm: 5.2,
    location: "Jalsoor, Sullia",
    lat: 12.578,
    lng: 75.349,
    image: "/images/Walk-Behind-Power-Tiller.jpg",
    listingId: "sf-tiller-1",
  },
  {
    key: "sprayer",
    tabLabel: "Sprayer",
    name: "Adike Palm Mist High-Pressure Sprayer",
    subtitle: "Areca Canopy Micron Jet Pump • 6.7 km from Sullia Center",
    specPill: "25L Twin Jet",
    pricePill: "₹850",
    priceNumeric: 850,
    priceUnit: "day",
    rating: "4.9",
    rentalsCount: 54,
    distanceKm: 6.7,
    location: "Aletty Belt, Sullia",
    lat: 12.519,
    lng: 75.362,
    image: "/images/Areca Palm Orchard Sprayer in Mist.png",
    listingId: "sf-sprayer-1",
  },
  {
    key: "drone",
    tabLabel: "Drone",
    name: "AgriSpray X16 Autonomous Drone",
    subtitle: "Precision GPS Aerial Crop Sprayer • 8.4 km from Sullia Center",
    specPill: "16L Hexacopter",
    pricePill: "₹2,200",
    priceNumeric: 2200,
    priceUnit: "day",
    rating: "5.0",
    rentalsCount: 27,
    distanceKm: 8.4,
    location: "Bellare Hub, Sullia",
    lat: 12.634,
    lng: 75.351,
    image: "/images/Agricultural Drone Spraying Green Crops.png",
    listingId: "sf-drone-1",
  },
];

export const INITIAL_MACHINERY_CATALOG = [
  {
    id: "sf-tractor-1",
    name: "Mahindra 575 DI Heavy-Duty Tractor",
    category: "tractor",
    type: "Tractor",
    brand: "Mahindra",
    model: "575 DI XP Plus",
    price: 1200,
    priceUnit: "day",
    hourlyRate: 240,
    specBadge: "45 HP Diesel",
    powerLabel: "45 HP • 4WD Assist",
    location: "Gandhinagar, Sullia",
    lat: 12.567,
    lng: 75.353,
    distanceKm: 3.8,
    ownerName: "Rajesh Gowda (Verified)",
    verifiedOwner: true,
    rating: 4.9,
    rentalsCount: 42,
    operatingHours: "06:30 – 18:30",
    image: "/images/Mahindra Tractor in Sunny Fields.png",
    description:
      "Ideal for deep ploughing, wet puddling, and heavy haulage across uneven Dakshina Kannada terrain. Regularly serviced with dual-acting hydraulic hitch.",
    highlights: ["Power Steering", "Reverse PTO", "Free Delivery < 5 km", "Zero Deposit"],
  },
  {
    id: "sf-tractor-2",
    name: "John Deere 5045D 4WD Orchard Tractor",
    category: "tractor",
    type: "Tractor",
    brand: "John Deere",
    model: "5045D GearPro",
    price: 1450,
    priceUnit: "day",
    hourlyRate: 280,
    specBadge: "46 HP • 4WD",
    powerLabel: "46 HP • Oil Immersed Brakes",
    location: "Kurunjibhag, Sullia",
    lat: 12.553,
    lng: 75.409,
    distanceKm: 2.5,
    ownerName: "Praveen Rai (Verified)",
    verifiedOwner: true,
    rating: 4.8,
    rentalsCount: 36,
    operatingHours: "07:00 – 18:00",
    image: "/images/john-deere-d-series-tractor.avif",
    description:
      "High-torque John Deere 5045D tuned for paddy fields, rotary tilling, and inter-row orchard work in Sullia taluk.",
    highlights: ["Planetary Axle", "Dry Type Dual Filter", "GPS Logged"],
  },
  {
    id: "sf-tiller-1",
    name: "VST Shakti 130 DI Power Tiller",
    category: "tiller",
    type: "Power Tiller",
    brand: "VST Shakti",
    model: "130 DI",
    price: 650,
    priceUnit: "day",
    hourlyRate: 130,
    specBadge: "13 HP Rotary",
    powerLabel: "13 HP Diesel • 600mm Tilling",
    location: "Jalsoor, Sullia",
    lat: 12.578,
    lng: 75.349,
    distanceKm: 5.2,
    ownerName: "Mohan Acharya (Verified)",
    verifiedOwner: true,
    rating: 4.8,
    rentalsCount: 31,
    operatingHours: "07:00 – 18:00",
    image: "/images/Walk-Behind-Power-Tiller.jpg",
    description:
      "Agile walk-behind power tiller specifically maintained for compact areca gardens, terraced bunds, and wet paddy soil preparation.",
    highlights: ["20-Blade Rotavator", "Fuel Efficient", "Easy Maneuver"],
  },
  {
    id: "sf-sprayer-1",
    name: "Adike Palm Mist High-Pressure Sprayer",
    category: "sprayer",
    type: "Adike (Arecanut) Sprayer",
    brand: "Aspee",
    model: "HTP-25 Orchard",
    price: 850,
    priceUnit: "day",
    hourlyRate: 160,
    specBadge: "25L Tank • 50ft Jet",
    powerLabel: "4-Stroke Honda Pump • 25L Tank",
    location: "Aletty Belt, Sullia",
    lat: 12.519,
    lng: 75.362,
    distanceKm: 6.7,
    ownerName: "Sudhakar Bhat (Verified)",
    verifiedOwner: true,
    rating: 4.9,
    rentalsCount: 54,
    operatingHours: "06:00 – 17:30",
    image: "/images/Areca Palm Orchard Sprayer in Mist.png",
    description:
      "Engineered for Bordeaux mixture spraying on tall arecanut crowns with 60-meter high-pressure hose reel and fine mist nozzle.",
    highlights: ["60m Hose Reel", "Brass Triplex Pump", "Areca Canopy Reach"],
  },
  {
    id: "sf-drone-1",
    name: "AgriSpray X16 Autonomous Drone",
    category: "drone",
    type: "Agricultural Drone",
    brand: "Garuda",
    model: "AgriSpray X16",
    price: 2200,
    priceUnit: "day",
    hourlyRate: 450,
    specBadge: "16L Hexacopter",
    powerLabel: "RTK GPS • Terrain Radar",
    location: "Bellare Hub, Sullia",
    lat: 12.634,
    lng: 75.351,
    distanceKm: 8.4,
    ownerName: "Kiran Shetty (Verified)",
    verifiedOwner: true,
    rating: 5.0,
    rentalsCount: 27,
    operatingHours: "06:30 – 17:00",
    image: "/images/Agricultural Drone Spraying Green Crops.png",
    description:
      "DGCA-compliant 16-litre precision agricultural drone with automated terrain-following radar for steep coconut and arecanut valleys.",
    highlights: ["Covers 18 Acres/Day", "4x Fast Batteries", "Certified Pilot Included"],
  },
  {
    id: "sf-harvester-1",
    name: "Swaraj Pro Combine Track Harvester",
    category: "harvester",
    type: "Harvester",
    brand: "Swaraj",
    model: "Pro Combine 7060",
    price: 2800,
    priceUnit: "day",
    hourlyRate: 580,
    specBadge: "72 HP Tracked",
    powerLabel: "72 HP Crawler • Clean Grain Sieve",
    location: "Guthigar, Sullia",
    lat: 12.616,
    lng: 75.502,
    distanceKm: 13.9,
    ownerName: "Harish Poojary (Verified)",
    verifiedOwner: true,
    rating: 4.9,
    rentalsCount: 19,
    operatingHours: "07:00 – 19:00",
    image: "/images/8. Combine Harvester Working, Uses, and Importance-min (1)_0.jpg.jpeg",
    description:
      "Crawler track paddy harvester built for soggy monsoon soils in Dakshina Kannada without sinking or lodging grain.",
    highlights: ["Zero Crop Shatter", "Mud-Track Grip", "High Threshing Speed"],
  },
  {
    id: "sf-implements-1",
    name: "Heavy 6-Ft Tractor Rotavator Attachment",
    category: "implements",
    type: "Tiller / Rotavator",
    brand: "Shaktiman",
    model: "Champion 6ft",
    price: 550,
    priceUnit: "day",
    hourlyRate: 110,
    specBadge: "42 L-Blades",
    powerLabel: "Fits 40-55 HP PTO Tractors",
    location: "Panjathadka, Sullia",
    lat: 12.548,
    lng: 75.442,
    distanceKm: 6.1,
    ownerName: "Nagesh Naik (Verified)",
    verifiedOwner: true,
    rating: 4.7,
    rentalsCount: 23,
    operatingHours: "07:00 – 18:30",
    image: "/images/rotavator.jpg",
    description:
      "Boron-steel L-blade rotavator providing uniform fine seedbed mulching in a single tractor pass.",
    highlights: ["Oil-Bath Gearbox", "Mulching Ready", "3-Point Hitch"],
  },
  {
    id: "sf-implements-2",
    name: "Hydraulic Tipping Farm Trailer (3 Ton)",
    category: "implements",
    type: "Trailer",
    brand: "KisanCart",
    model: "HT-3000",
    price: 500,
    priceUnit: "day",
    hourlyRate: 95,
    specBadge: "3-Ton Tipper",
    powerLabel: "Heavy Steel Deck • Single Axle",
    location: "Subrahmanya Rd, Sullia",
    lat: 12.662,
    lng: 75.534,
    distanceKm: 19.5,
    ownerName: "Dinesh Gowda (Verified)",
    verifiedOwner: true,
    rating: 4.8,
    rentalsCount: 29,
    operatingHours: "06:30 – 19:30",
    image: "/images/trailer.jpg",
    description:
      "Heavy-duty hydraulic tipping agricultural trailer for rapid arecanut, manure, compost, and timber transport.",
    highlights: ["Hydraulic Lift", "LED Tail Indicators", "Anti-Skid Floor"],
  },
  {
    id: "sf-tractor-3",
    name: "New Holland Workhorse & Cultivator Rig",
    category: "tractor",
    type: "Tractor",
    brand: "New Holland",
    model: "3630 TX Special",
    price: 1350,
    priceUnit: "day",
    hourlyRate: 260,
    specBadge: "50 HP Turbo",
    powerLabel: "50 HP • Independent PTO",
    location: "Kallugundi, Sullia",
    lat: 12.517,
    lng: 75.468,
    distanceKm: 10.1,
    ownerName: "Venkatesh Pai (Verified)",
    verifiedOwner: true,
    rating: 4.9,
    rentalsCount: 38,
    operatingHours: "06:30 – 18:30",
    image: "/images/Golden Hour Tractor in Farmland.png",
    description:
      "50 HP turbo-assisted utility tractor paired with deep disc harrow for heavy land leveling and pre-monsoon soil aeration.",
    highlights: ["50 HP Turbo", "Dual Clutch", "Includes Operator Option"],
  },
];

export const RENTAL_PRICING_TIERS = [
  {
    category: "Tractors (40–55 HP)",
    categoryId: "tractor",
    hourlyRate: 240,
    dailyRate: 1200,
    unitNote: "Fuel transparent • Zero commission",
    bestFor: "Heavy ploughing, wet puddling & haulage",
    image: "/images/Mahindra Tractor in Sunny Fields.png",
  },
  {
    category: "Power Tillers (10–15 HP)",
    categoryId: "tiller",
    hourlyRate: 130,
    dailyRate: 650,
    unitNote: "Compact areca garden clearance",
    bestFor: "Inter-row soil turning & terrace plots",
    image: "/images/Walk-Behind-Power-Tiller.jpg",
  },
  {
    category: "Adike Palm Sprayers",
    categoryId: "sprayer",
    hourlyRate: 160,
    dailyRate: 850,
    unitNote: "Includes 60m mist hose & nozzles",
    bestFor: "Tall arecanut & pepper Bordeaux sprays",
    image: "/images/Areca Palm Orchard Sprayer in Mist.png",
  },
  {
    category: "16L Crop Spraying Drones",
    categoryId: "drone",
    hourlyRate: 450,
    dailyRate: 2200,
    unitNote: "Includes DGCA pilot & 4 battery cycles",
    bestFor: "Precision hillside orchard & paddy spraying",
    image: "/images/Agricultural Drone Spraying Green Crops.png",
  },
];

export function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((6371 * c).toFixed(1));
}

export function mapTypeToCategoryId(rawType = "") {
  const value = String(rawType).toLowerCase();
  if (value.includes("tractor") && !value.includes("tiller") && !value.includes("rotavator")) {
    return "tractor";
  }
  if (value.includes("power tiller")) return "tiller";
  if (value.includes("drone")) return "drone";
  if (value.includes("sprayer") || value.includes("adike")) return "sprayer";
  if (value.includes("harvester")) return "harvester";
  if (value.includes("tiller") || value.includes("rotavator") || value.includes("trailer") || value.includes("plough")) {
    return "implements";
  }
  return "implements";
}

export function fallbackImageForCategory(categoryId) {
  switch (categoryId) {
    case "tractor":
      return "/images/Mahindra Tractor in Sunny Fields.png";
    case "tiller":
      return "/images/Walk-Behind-Power-Tiller.jpg";
    case "sprayer":
      return "/images/Areca Palm Orchard Sprayer in Mist.png";
    case "drone":
      return "/images/Agricultural Drone Spraying Green Crops.png";
    case "harvester":
      return "/images/8. Combine Harvester Working, Uses, and Importance-min (1)_0.jpg.jpeg";
    default:
      return "/images/rotavator.jpg";
  }
}

export function normalizeApiListing(row) {
  const category = mapTypeToCategoryId(row.type);
  const specs = row.specifications && typeof row.specifications === "object" ? row.specifications : {};
  const hp = specs.horsepower_hp ? `${specs.horsepower_hp} HP` : null;
  const tank = specs.tank_capacity_l ? `${specs.tank_capacity_l}L Tank` : null;
  const specBadge = hp || tank || specs.condition || row.type;

  const rawImg = row.image_url;
  let image = fallbackImageForCategory(category);
  if (typeof rawImg === "string" && rawImg.trim()) {
    if (rawImg.startsWith("data:") || rawImg.startsWith("http") || rawImg.startsWith("/")) {
      image = rawImg;
    } else if (rawImg.startsWith("images/")) {
      image = `/${rawImg}`;
    } else {
      image = `/images/${rawImg}`;
    }
  }

  const price = Number(row.price) || 1000;
  const lat = Number(row.latitude) || SULLIA_CENTER.lat;
  const lng = Number(row.longitude) || SULLIA_CENTER.lng;
  const dist = Number.isFinite(Number(row.distance_km))
    ? Number(Number(row.distance_km).toFixed(1))
    : calculateDistanceKm(SULLIA_CENTER.lat, SULLIA_CENTER.lng, lat, lng);

  return {
    id: `db-${row.id}`,
    dbId: Number(row.id),
    name: row.name,
    category,
    type: row.type,
    brand: row.brand || "Verified Local",
    model: row.model || "",
    totalQuantity: Math.max(1, Number(row.total_quantity ?? 1)),
    availableQuantity: row.available_quantity != null ? Math.max(0, Number(row.available_quantity)) : Math.max(1, Number(row.total_quantity ?? 1)),
    bookedQuantity: Math.max(0, Number(row.booked_quantity ?? 0)),
    isPaused: row.is_paused === true,
    operatorWeeklySchedule: row.operator_weekly_schedule || null,
    price,
    priceUnit: row.price_unit || "day",
    operatorAvailable: row.operator_available === true,
    operatorPrice: row.operator_available && row.operator_price != null ? Number(row.operator_price) : null,
    operatorPriceUnit: row.operator_available ? (row.operator_price_unit || "day") : null,
    operatorExperience: row.operator_available ? (row.operator_experience || null) : null,
    operatorDescription: row.operator_available ? (row.operator_description || null) : null,
    operatorSchedules: Array.isArray(row.operator_schedules) ? row.operator_schedules : [],
    operatorActiveBookings: Array.isArray(row.operator_active_bookings) ? row.operator_active_bookings : [],
    deliveryAvailable: row.delivery_available === true,
    deliveryPrice: row.delivery_available && row.delivery_price != null ? Number(row.delivery_price) : null,
    deliveryServiceArea: row.delivery_available ? (row.delivery_service_area || null) : null,
    deliveryMaxDistanceKm: row.delivery_available && row.delivery_max_distance_km != null ? Number(row.delivery_max_distance_km) : null,
    pickupLocation: row.pickup_location || row.location || "Sullia, Karnataka",
    deliveryInstructions: row.delivery_instructions || null,
    hourlyRate: Math.max(80, Math.round(price / 5)),
    specBadge,
    powerLabel: specs.tractor_type || specs.fuel_type || row.type,
    location: row.location || "Sullia, Karnataka",
    lat,
    lng,
    distanceKm: dist,
    ownerName: row.owner_name ? `${row.owner_name} (Verified)` : "Verified Sullia Owner",
    verifiedOwner: true,
    rating: row.completed_rentals_count > 0 ? 4.9 : 4.8,
    rentalsCount: Number.isFinite(Number(row.completed_rentals_count))
      ? Math.max(0, Math.trunc(Number(row.completed_rentals_count)))
      : 0,
    operatingHours:
      row.availability_start_time && row.availability_end_time
        ? `${String(row.availability_start_time).slice(0, 5)} – ${String(row.availability_end_time).slice(0, 5)}`
        : "07:00 – 18:00",
    image,
    description:
      row.description ||
      "Owner-verified agricultural machinery maintained for reliable field performance across Sullia taluk.",
    highlights: [
      specs.condition ? `${specs.condition} Condition` : "Field Ready",
      "25 km Sullia Verified",
      "Privacy Guard Protected",
    ],
    acceptedBookings: Array.isArray(row.accepted_bookings) ? row.accepted_bookings : [],
    isLiveDb: true,
  };
}

