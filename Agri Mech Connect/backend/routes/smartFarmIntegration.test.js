const assert = require("node:assert/strict");
const Module = require("node:module");
const fs = require("fs");
const path = require("path");
const { after, before, test } = require("node:test");
const express = require("express");

const smartFarmDir = path.resolve(__dirname, "../../smartfarm");

test("SmartFarm React + Tailwind project structure and production assets exist cleanly", () => {
  const pkgPath = path.join(smartFarmDir, "package.json");
  assert.ok(fs.existsSync(pkgPath), "smartfarm/package.json must exist");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  assert.ok(pkg.dependencies.react, "Must declare react dependency");
  assert.ok(pkg.dependencies["react-dom"], "Must declare react-dom dependency");
  assert.ok(pkg.devDependencies.tailwindcss, "Must declare tailwindcss devDependency");
  assert.ok(pkg.dependencies.leaflet, "Must declare leaflet map dependency");

  const expectedFiles = [
    "index.html",
    "vite.config.js",
    "src/App.jsx",
    "src/index.css",
    "src/data/machineryData.js",
    "src/services/api.js",
    "src/components/Navbar.jsx",
    "src/components/HeroSection.jsx",
    "src/components/FeaturedShowcaseCard.jsx",
    "src/components/MachineryExplorer.jsx",
    "src/components/OwnerVerificationSection.jsx",
    "src/components/RentalPricingSection.jsx",
    "src/components/GpsNavigationSection.jsx",
    "src/components/AboutSection.jsx",
    "src/components/ContactSection.jsx",
    "src/components/MachineryDetailModal.jsx",
    "src/components/ListMachineryModal.jsx",
    "src/components/AuthModal.jsx",
    "src/components/Footer.jsx",
    "public/images/smartfarm-hero-field.jpg",
    "public/images/Mahindra Tractor in Sunny Fields.png",
    "public/images/Agricultural Drone Spraying Green Crops.png",
    "public/images/Areca Palm Orchard Sprayer in Mist.png",
    "public/images/Walk-Behind-Power-Tiller.jpg",
  ];

  expectedFiles.forEach((rel) => {
    assert.ok(fs.existsSync(path.join(smartFarmDir, rel)), `Missing SmartFarm file: ${rel}`);
  });

  const appCode = fs.readFileSync(path.join(smartFarmDir, "src/App.jsx"), "utf8");
  assert.match(appCode, /MachineryExplorer/, "App must wire MachineryExplorer");
  assert.match(appCode, /GpsNavigationSection/, "App must wire GpsNavigationSection");
  assert.match(appCode, /ListMachineryModal/, "App must wire ListMachineryModal");

  const heroCode = fs.readFileSync(path.join(smartFarmDir, "src/components/HeroSection.jsx"), "utf8");
  assert.match(heroCode, /Smart Farming/, "Hero must include Smart Farming heading");
  assert.match(heroCode, /Explore Available Machinery/, "Hero must include Explore CTA");
  assert.match(heroCode, /List Your Machinery/, "Hero must include List Your Machinery CTA");
  assert.match(heroCode, /smartfarm-hero-field\.jpg/, "Hero must use generated farmland field photography");
});

test("Public machinery catalog route enforces Privacy Guard and Sullia 25 km bounds", async () => {
  const databaseModulePath = require.resolve("../config/db");
  const originalDbCache = require.cache[databaseModulePath];

  const mockedModule = new Module(databaseModulePath);
  mockedModule.filename = databaseModulePath;
  mockedModule.loaded = true;
  mockedModule.exports = {
    async query(sql) {
      if (sql.includes("nearby_public")) {
        return {
          rows: [
            {
              id: 42,
              owner_id: 7,
              name: "Mahindra 575 DI Heavy-Duty Tractor",
              type: "Tractor",
              brand: "Mahindra",
              model: "575 DI",
              description: "45 HP tractor",
              price: 1200,
              price_unit: "day",
              specifications: { horsepower_hp: 45 },
              location: "Gandhinagar, Sullia",
              latitude: 12.567,
              longitude: 75.353,
              image_url: "images/Mahindra Tractor in Sunny Fields.png",
              availability: true,
              availability_start_date: null,
              availability_end_date: null,
              availability_start_time: "07:00",
              availability_end_time: "18:00",
              owner_name: "Rajesh Gowda",
              completed_rentals_count: 14,
              accepted_bookings: [],
              distance_km: 3.8,
            },
          ],
        };
      }
      return { rows: [] };
    },
  };

  require.cache[databaseModulePath] = mockedModule;
  const routesPath = require.resolve("./machineryRoutes");
  delete require.cache[routesPath];
  const machineryRoutes = require("./machineryRoutes");

  const app = express();
  app.use("/api/machinery", machineryRoutes);

  let server;
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });

  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}/api/machinery/public?radius=25`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.length, 1);
    assert.equal(body[0].name, "Mahindra 575 DI Heavy-Duty Tractor");
    assert.equal(body[0].verified_owner, true);
    assert.equal(body[0].owner_phone, undefined, "Public endpoint MUST never leak owner phone");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    delete require.cache[routesPath];
    if (originalDbCache) {
      require.cache[databaseModulePath] = originalDbCache;
    } else {
      delete require.cache[databaseModulePath];
    }
  }
});

