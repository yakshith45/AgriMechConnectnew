const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "../..");
const frontendDir = path.join(repoRoot, "frontend");
const indexHtmlPath = path.join(frontendDir, "index.html");

test("AgriMachConnect opening splash screen meets all design and functional specifications", () => {
    assert.ok(fs.existsSync(indexHtmlPath), "index.html must exist");
    const html = fs.readFileSync(indexHtmlPath, "utf8");

    // 1. Center logo and asset verification
    assert.match(html, /id="agrimachSplashScreen"/, "Must contain splash screen overlay container with id='agrimachSplashScreen'");
    assert.match(html, /src="images\/agrimach-icon\.png"/, "Must use the official AgriMachConnect logo asset");

    // 2. Dark forest-green background (#062B1E)
    assert.match(html, /#062B1E/i, "Must use dark forest-green background (#062B1E)");

    // 3. Smooth fade-in and subtle zoom animations
    assert.match(html, /splashLogoEnter/, "Must define logo enter animation");
    assert.match(html, /scale\(0\.85\)/, "Must include subtle zoom effect from scale(0.85)");

    // 4. Thin emerald-green circular loading ring
    assert.match(html, /splash-ring-svg/, "Must include circular ring SVG");
    assert.match(html, /splashRingSpin/, "Must include circular spinner rotation animation");
    assert.match(html, /#10B981/, "Must use emerald green (#10B981) for the circular loading blade");

    // 5. Elegant typography: AgriMachConnect and tagline
    assert.match(html, /AgriMach<span class="splash-brand-highlight">Connect<\/span>/, "Must display 'AgriMachConnect' in elegant typography");
    assert.match(html, /Rent \| Farm \| Grow Together\./, "Must display brand slogan below name");

    // 6. Small gold (#D4AF37) loading indicator
    assert.match(html, /#D4AF37/i, "Must specify gold loading indicator with color #D4AF37");
    assert.match(html, /splash-gold-indicator/, "Must contain gold loading indicator element");
    assert.match(html, /splashGoldSlide/, "Must animate gold shimmer/slide loading indicator");

    // 7. Functional Session Guard & Instant Paint
    assert.match(html, /sessionStorage\.getItem\(['"]agrimach_splash_seen['"]\)/, "Must check sessionStorage to prevent repeated appearances");
    assert.match(html, /sessionStorage\.setItem\(['"]agrimach_splash_seen['"]/, "Must record session view in sessionStorage");
    assert.match(html, /\.no-splash\s+#agrimachSplashScreen/, "Must prevent flash with .no-splash immediate rule");

    // 8. Zero Artificial Delay & Clean DOM Removal
    assert.match(html, /window\.addEventListener\(['"]load['"]/, "Must dismiss immediately upon page resources ready");
    assert.match(html, /splash-dismiss/, "Must apply smooth fade-out dismissal class");
    assert.match(html, /removeChild|splash\.remove/, "Must cleanly remove element from DOM after fade-out");
});
