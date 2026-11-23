const fs = require('fs');
const path = require('path');

const cssPath = path.resolve(__dirname, '../frontend/css/style.css');
let css = fs.readFileSync(cssPath, 'utf8');

const target = `.home-footer-nav-links {
    display: flex !important;
    flex-direction: column !important;
    align-items: flex-start !important;
    text-align: left !important;
    gap: 10px;
}

.home-footer-nav-links a {
    color: rgba(255, 255, 255, 0.85);
    text-decoration: none;
    font-size: 0.92rem;
    font-weight: 500;
    transition: color 180ms ease, transform 180ms ease;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    text-align: left;
}

.home-footer-nav-links a:hover {
    color: #ffd768;
    transform: translateX(3px);
}`;

const replacement = `.home-footer-nav-links,
nav.home-footer-nav-links {
    display: flex !important;
    flex-direction: column !important;
    align-items: flex-start !important;
    text-align: left !important;
    gap: 12px !important;
    width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
}

.home-footer-nav-links a,
nav.home-footer-nav-links a {
    color: rgba(236, 253, 245, 0.85) !important;
    text-decoration: none !important;
    font-size: 0.92rem !important;
    font-weight: 500 !important;
    line-height: 1.4 !important;
    transition: all 180ms ease !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: flex-start !important;
    text-align: left !important;
}

.home-footer-nav-links a:hover,
nav.home-footer-nav-links a:hover {
    color: #ffffff !important;
    transform: translateX(4px) !important;
}

.home-footer-nav-links a::before,
nav.home-footer-nav-links a::before {
    content: "→";
    display: inline-block;
    color: #34D399;
    font-size: 0.92rem;
    line-height: 1;
    margin-right: 8px;
    transition: transform 180ms ease, color 180ms ease;
}

.home-footer-nav-links a:hover::before,
nav.home-footer-nav-links a:hover::before {
    transform: translateX(3px);
    color: #FFD768;
}`;

// Normalize line endings for replacement
const isCrlf = css.includes('\r\n');
const normalizedTarget = isCrlf ? target.replace(/\n/g, '\r\n') : target;
const normalizedReplacement = isCrlf ? replacement.replace(/\n/g, '\r\n') : replacement;

if (css.includes(normalizedTarget)) {
    css = css.replace(normalizedTarget, normalizedReplacement);
    fs.writeFileSync(cssPath, css, 'utf8');
    console.log('Successfully updated style.css with arrow pseudo-elements and strict left-align!');
} else {
    console.error('Target not found in style.css');
    process.exit(1);
}

