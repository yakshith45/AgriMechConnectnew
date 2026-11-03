"use strict";

const fs = require("fs");
const path = require("path");

const frontendDir = path.join(__dirname, "../frontend");
const htmlFiles = fs.readdirSync(frontendDir).filter(f => f.endsWith(".html") && f !== "preview-logo-dual.html" && f !== "dashboard.html");

const report = {};

htmlFiles.forEach(file => {
    const content = fs.readFileSync(path.join(frontendDir, file), "utf8");
    const untranslated = [];

    // Find tags like <button>, <a>, <h1>-<h6>, <label>, <p>, <th>, <td>, <legend>, <option>
    // that don't have data-i18n on themselves or parent, and have non-empty text
    const tagRegex = /<(button|a|h[1-6]|p|label|legend|th|span)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    let match;
    while ((match = tagRegex.exec(content)) !== null) {
        const tag = match[1];
        const attrs = match[2];
        const inner = match[3];

        if (attrs.includes("data-i18n") || attrs.includes("data-font")) continue;
        // Strip tags
        const textOnly = inner.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&copy;/g, "").trim();
        // Ignore single symbols, numbers, empty, or icon-only
        if (!textOnly || textOnly.length <= 1 || /^[\d\s.,:;!?%₹#\/()\-+*•×→←▼▲✓📍🚜🌾⚙️🛸🚛🛠️📞📅🟢🟠🔴⚪©]+$/.test(textOnly)) {
            continue;
        }
        // Ignore scripts/styles/template interpolations
        if (textOnly.includes("{") && textOnly.includes("}")) continue;
        if (textOnly.startsWith("var ") || textOnly.startsWith("function")) continue;

        // Check if inner already has data-i18n children
        if (inner.includes("data-i18n")) continue;

        untranslated.push({ tag, text: textOnly.slice(0, 60), snippet: match[0].slice(0, 100).replace(/\s+/g, " ") });
    }

    if (untranslated.length) {
        report[file] = untranslated;
    }
});

console.log("=== UNTRANSLATED ELEMENTS SCAN REPORT ===");
for (const [file, items] of Object.entries(report)) {
    console.log(`\n📄 ${file} (${items.length} untranslated items):`);
    items.slice(0, 10).forEach(item => {
        console.log(`   [<${item.tag}>] "${item.text}"`);
    });
    if (items.length > 10) console.log(`   ... and ${items.length - 10} more`);
}

