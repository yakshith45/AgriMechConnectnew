"use strict";

global.window = global;
const fs = require("fs");
const path = require("path");

const code = fs.readFileSync(path.join(__dirname, "../frontend/translations.js"), "utf8");
eval(code);

function getKeys(obj, prefix = "") {
    let keys = [];
    for (let k in obj) {
        if (typeof obj[k] === "object" && obj[k] !== null) {
            keys = keys.concat(getKeys(obj[k], prefix ? `${prefix}.${k}` : k));
        } else {
            keys.push(prefix ? `${prefix}.${k}` : k);
        }
    }
    return keys;
}

const enKeys = new Set(getKeys(window.AgriMachTranslations.en));
const frontendDir = path.join(__dirname, "../frontend");
const files = fs.readdirSync(frontendDir);
const usedKeys = new Set();
const keySources = new Map();

for (let file of files) {
    if (!file.endsWith(".html") && !file.endsWith(".js")) continue;
    if (file === "translations.js") continue;
    const content = fs.readFileSync(path.join(frontendDir, file), "utf8");

    // Match data-i18n attributes
    const regexI18n = /data-i18n(?:-placeholder|-title|-aria|-value)?=["']([^"']+)["']/g;
    let match;
    while ((match = regexI18n.exec(content)) !== null) {
        const k = match[1];
        usedKeys.add(k);
        if (!keySources.has(k)) keySources.set(k, []);
        keySources.get(k).push(`${file} (data-i18n)`);
    }

    // Match t("...") or t('...')
    const regexT = /\bt\(\s*["']([a-zA-Z0-9_.-]+)["']/g;
    while ((match = regexT.exec(content)) !== null) {
        const k = match[1];
        usedKeys.add(k);
        if (!keySources.has(k)) keySources.set(k, []);
        keySources.get(k).push(`${file} (t())`);
    }
}

const missing = Array.from(usedKeys).filter(k => !enKeys.has(k) && !window.AgriMachPhraseMaps.kn.has(k));
console.log("Total unique keys used in HTML/JS:", usedKeys.size);
console.log("Keys missing from dictionary & phraseMap:", missing.length);
if (missing.length) {
    console.log("Missing keys list:");
    missing.forEach(k => {
        console.log(` - ${k}: in ${keySources.get(k).join(", ")}`);
    });
}

