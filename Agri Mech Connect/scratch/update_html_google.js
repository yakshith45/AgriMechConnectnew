const fs = require('fs');
const path = require('path');

const loginPath = path.resolve(__dirname, '../frontend/login.html');
const registerPath = path.resolve(__dirname, '../frontend/register.html');

let loginHtml = fs.readFileSync(loginPath, 'utf8');
let registerHtml = fs.readFileSync(registerPath, 'utf8');

const isLoginCrlf = loginHtml.includes('\r\n');
const isRegCrlf = registerHtml.includes('\r\n');

const googleBtnHtml = `            <!-- OR Divider -->
            <div class="auth-divider" role="separator" aria-label="Alternative sign-in method">
                <span class="auth-divider-line"></span>
                <span class="auth-divider-text" data-i18n="auth.orDivider">OR</span>
                <span class="auth-divider-line"></span>
            </div>

            <!-- Premium White Continue with Google Button -->
            <button type="button" class="btn-google-auth" id="googleSignInBtn" aria-label="Continue with Google">
                <svg class="google-icon" width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                    <path fill="none" d="M0 0h48v48H0z"/>
                </svg>
                <span class="btn-google-text" data-i18n="auth.continueWithGoogle">Continue with Google</span>
            </button>
            <div id="gsiHiddenMount" style="display:none;" aria-hidden="true"></div>`;

// 1. Update login.html
const loginTarget = `            </form>
            <p class="auth-switch">`;

const normLoginBtnHtml = isLoginCrlf ? googleBtnHtml.replace(/\n/g, '\r\n') : googleBtnHtml;
const normLoginTarget = isLoginCrlf ? loginTarget.replace(/\n/g, '\r\n') : loginTarget;

if (loginHtml.includes(normLoginTarget) && !loginHtml.includes('id="googleSignInBtn"')) {
    loginHtml = loginHtml.replace(
        normLoginTarget,
        `            </form>\r\n${normLoginBtnHtml}\r\n            <p class="auth-switch">`
    );
}

// Add script to login.html
if (!loginHtml.includes('src="google-auth.js"')) {
    loginHtml = loginHtml.replace(
        '<script src="login.js"></script>',
        '<script src="google-auth.js"></script>\r\n    <script src="login.js"></script>'
    );
}

fs.writeFileSync(loginPath, loginHtml, 'utf8');
console.log('Successfully updated login.html with Google Sign-In button and script!');

// 2. Update register.html
const regTarget = `            <p class="auth-switch"><span data-i18n="auth.alreadyHaveAccount">Already have an account?</span> <a href="login.html" data-i18n="auth.logIn">Log in</a></p>
        </form>`;

const normRegBtnHtml = isRegCrlf ? googleBtnHtml.replace(/\n/g, '\r\n') : googleBtnHtml;
const normRegTarget = isRegCrlf ? regTarget.replace(/\n/g, '\r\n') : regTarget;

if (registerHtml.includes(normRegTarget) && !registerHtml.includes('id="googleSignInBtn"')) {
    registerHtml = registerHtml.replace(
        normRegTarget,
        `            <p class="auth-switch"><span data-i18n="auth.alreadyHaveAccount">Already have an account?</span> <a href="login.html" data-i18n="auth.logIn">Log in</a></p>\r\n        </form>\r\n${normRegBtnHtml}`
    );
}

// Add script to register.html
if (!registerHtml.includes('src="google-auth.js"')) {
    registerHtml = registerHtml.replace(
        '<script src="i18n.js"></script>',
        '<script src="i18n.js"></script>\r\n<script src="google-auth.js"></script>'
    );
}

fs.writeFileSync(registerPath, registerHtml, 'utf8');
console.log('Successfully updated register.html with Google Sign-In button and script!');

