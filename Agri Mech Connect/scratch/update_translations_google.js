const fs = require('fs');
const path = require('path');

const targetPath = path.resolve(__dirname, '../frontend/translations.js');
let content = fs.readFileSync(targetPath, 'utf8');

const enKeys = `            "continueWithGoogle": "Continue with Google",
            "orDivider": "OR",
            "googleSigningIn": "Connecting to Google...",
            "googleCompleteTitle": "Complete Google Setup",
            "googleCompleteSubtitle": "Select your role to activate your account",
            "googleLinkTitle": "Link Your Account",
            "googleLinkSubtitle": "An account already exists with this email. Enter your password to link Google Sign-In.",
            "googleLinkBtn": "Link Account & Continue",
            "googleLinkPasswordPlaceholder": "Enter existing account password",
            "errServerProcessing": "The server may still finish processing; try logging in before submitting registration again."`;

const knKeys = `            "continueWithGoogle": "ಗೂಗಲ್ ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ",
            "orDivider": "ಅಥವಾ",
            "googleSigningIn": "ಗೂಗಲ್ ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ...",
            "googleCompleteTitle": "ಗೂಗಲ್ ಸೆಟಪ್ ಪೂರ್ಣಗೊಳಿಸಿ",
            "googleCompleteSubtitle": "ಖಾತೆ ಸಕ್ರಿಯಗೊಳಿಸಲು ನಿಮ್ಮ ಪಾತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ",
            "googleLinkTitle": "ಖಾತೆಯನ್ನು ಲಿಂಕ್ ಮಾಡಿ",
            "googleLinkSubtitle": "ಈ ಇಮೇಲ್‌ನೊಂದಿಗೆ ಈಗಾಗಲೇ ಖಾತೆಯಿದೆ. ಗೂಗಲ್ ಲಾಗಿನ್ ಲಿಂಕ್ ಮಾಡಲು ನಿಮ್ಮ ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ.",
            "googleLinkBtn": "ಖಾತೆ ಲಿಂಕ್ ಮಾಡಿ ಮುಂದುವರಿಯಿರಿ",
            "googleLinkPasswordPlaceholder": "ಖಾತೆಯ ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ",
            "errServerProcessing": "ಸರ್ವರ್ ಇನ್ನೂ ಪ್ರಕ್ರಿಯೆಯನ್ನು ಪೂರ್ಣಗೊಳಿಸುತ್ತಿರಬಹುದು; ಮತ್ತೆ ನೋಂದಾಯಿಸುವ ಮೊದಲು ಲಾಗಿನ್ ಮಾಡಲು ಪ್ರಯತ್ನಿಸಿ."`;

const hiKeys = `            "continueWithGoogle": "Google के साथ जारी रखें",
            "orDivider": "या",
            "googleSigningIn": "Google से कनेक्ट हो रहा है...",
            "googleCompleteTitle": "Google सेटअप पूरा करें",
            "googleCompleteSubtitle": "खाता सक्रिय करने के लिए अपनी भूमिका चुनें",
            "googleLinkTitle": "खाता लिंक करें",
            "googleLinkSubtitle": "इस ईमेल से पहले से एक खाता मौजूद है। Google साइन-इन लिंक करने के लिए अपना पासवर्ड दर्ज करें।",
            "googleLinkBtn": "खाता लिंक करें और जारी रखें",
            "googleLinkPasswordPlaceholder": "मौजूदा खाते का पासवर्ड दर्ज करें",
            "errServerProcessing": "सर्वर अभी भी प्रसंस्करण पूरा कर सकता है; दोबारा पंजीकरण करने से पहले लॉगिन करने का प्रयास करें।"`;

const isCrlf = content.includes('\r\n');
const nl = isCrlf ? '\r\n' : '\n';

const enTarget = '            "errServerProcessing": "The server may still finish processing; try logging in before submitting registration again."';
const knTarget = '            "errServerProcessing": "ಸರ್ವರ್ ಇನ್ನೂ ಪ್ರಕ್ರಿಯೆಯನ್ನು ಪೂರ್ಣಗೊಳಿಸುತ್ತಿರಬಹುದು; ಮತ್ತೆ ನೋಂದಾಯಿಸುವ ಮೊದಲು ಲಾಗಿನ್ ಮಾಡಲು ಪ್ರಯತ್ನಿಸಿ."';
const hiTarget = '            "errServerProcessing": "सर्वर अभी भी प्रसंस्करण पूरा कर सकता है; दोबारा पंजीकरण करने से पहले लॉगिन करने का प्रयास करें।"';

if (content.includes(enTarget)) {
    content = content.replace(enTarget, isCrlf ? enKeys.replace(/\n/g, '\r\n') : enKeys);
}
if (content.includes(knTarget)) {
    content = content.replace(knTarget, isCrlf ? knKeys.replace(/\n/g, '\r\n') : knKeys);
}
if (content.includes(hiTarget)) {
    content = content.replace(hiTarget, isCrlf ? hiKeys.replace(/\n/g, '\r\n') : hiKeys);
}

fs.writeFileSync(targetPath, content, 'utf8');
console.log('Successfully updated translations.js with Google Auth keys for en, kn, and hi!');

