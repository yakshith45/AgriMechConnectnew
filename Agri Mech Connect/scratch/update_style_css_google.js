const fs = require('fs');
const path = require('path');

const cssPath = path.resolve(__dirname, '../frontend/css/style.css');
let css = fs.readFileSync(cssPath, 'utf8');

const isCrlf = css.includes('\r\n');
const nl = isCrlf ? '\r\n' : '\n';

const googleCss = `${nl}/* =========================================================
   GOOGLE SIGN-IN & AUTHENTICATION STYLING
   ========================================================= */

/* Auth Divider with 'OR' text */
.auth-divider {
    display: flex;
    align-items: center;
    gap: 14px;
    margin: 22px 0 16px;
    width: 100%;
}

.auth-divider-line {
    flex: 1;
    height: 1px;
    background: rgba(255, 255, 255, 0.16);
}

.auth-divider-text {
    color: rgba(236, 253, 245, 0.65);
    font-size: 0.80rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
}

/* Premium White Continue with Google Button */
.btn-google-auth {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    width: 100%;
    padding: 12px 20px;
    background: #ffffff;
    color: #1f2937;
    border: 1px solid rgba(209, 213, 219, 0.9);
    border-radius: 12px;
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
    font-size: 0.95rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04);
    transition: all 180ms cubic-bezier(0.16, 1, 0.3, 1);
    position: relative;
    user-select: none;
    box-sizing: border-box;
    text-decoration: none;
}

.btn-google-auth:hover {
    background: #f9fafb;
    border-color: #9ca3af;
    transform: translateY(-2px);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.08);
}

.btn-google-auth:active {
    transform: translateY(0);
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    background: #f3f4f6;
}

.btn-google-auth:focus-visible {
    outline: 2px solid #3b82f6;
    outline-offset: 2px;
}

.btn-google-auth .google-icon {
    width: 20px;
    height: 20px;
    flex-shrink: 0;
}

.btn-google-auth .btn-google-text {
    letter-spacing: -0.01em;
}

.btn-google-auth.btn-loading {
    opacity: 0.75;
    pointer-events: none;
}

/* Auth Modals for Google Linking & Role Setup */
.auth-modal-overlay {
    position: fixed;
    inset: 0;
    z-index: 1000;
    background: rgba(3, 20, 14, 0.82);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    animation: fadeInModal 200ms ease;
}

.auth-modal-overlay[hidden] {
    display: none !important;
}

@keyframes fadeInModal {
    from { opacity: 0; transform: scale(0.97); }
    to { opacity: 1; transform: scale(1); }
}

.auth-modal-dialog {
    background: #063B2E;
    border: 1.5px solid rgba(52, 211, 153, 0.3);
    border-radius: 20px;
    padding: 28px 24px;
    max-width: 440px;
    width: 100%;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55), 0 0 30px rgba(52, 211, 153, 0.15);
    position: relative;
    color: #e2e8f0;
    box-sizing: border-box;
}

.auth-modal-close {
    position: absolute;
    top: 16px;
    right: 18px;
    background: rgba(255, 255, 255, 0.1);
    border: none;
    color: #ffffff;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    transition: background 150ms ease;
}

.auth-modal-close:hover {
    background: rgba(255, 255, 255, 0.22);
}

.auth-modal-header {
    margin-bottom: 20px;
}

.auth-modal-title {
    margin: 0 0 6px;
    font-size: 1.3rem;
    font-weight: 700;
    color: #ffffff;
    font-family: 'Outfit', 'Inter', sans-serif;
}

.auth-modal-subtitle {
    margin: 0;
    font-size: 0.88rem;
    color: rgba(236, 253, 245, 0.78);
    line-height: 1.5;
}

.auth-modal-icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: rgba(52, 211, 153, 0.15);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 14px;
}
`;

const normGoogleCss = isCrlf ? googleCss.replace(/\n/g, '\r\n') : googleCss;

if (!css.includes('.btn-google-auth')) {
    css += normGoogleCss;
    fs.writeFileSync(cssPath, css, 'utf8');
    console.log('Successfully appended Google Auth styles to style.css!');
} else {
    console.log('style.css already contains .btn-google-auth');
}

