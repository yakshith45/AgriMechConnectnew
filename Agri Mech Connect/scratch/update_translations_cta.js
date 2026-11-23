const fs = require('fs');
const path = require('path');

const transPath = path.resolve('Agri Mech Connect/frontend/translations.js');
let content = fs.readFileSync(transPath, 'utf8');

// Parse by evaluating
global.window = {};
require('vm').runInThisContext(content);
const trans = global.window.AgriMachTranslations;

const extraEn = {
    ctaFarmerBadge: "For Farmers",
    ctaFarmerTitle: "Looking to rent machinery for your farm?",
    ctaFarmerDesc: "Discover tractors, harvesters, tillers, and sprayers within 25 km of your land. Compare transparent rental rates and book in seconds.",
    ctaOwnerBadge: "For Machinery Owners",
    ctaOwnerTitle: "Own tractors or agricultural equipment?",
    ctaOwnerDesc: "Turn idle equipment into steady rental income during downtime. Review booking requests, choose accepted farmers, and coordinate with ease."
};

const extraKn = {
    ctaFarmerBadge: "ರೈತರಿಗಾಗಿ",
    ctaFarmerTitle: "ನಿಮ್ಮ ಕೃಷಿಗೆ ಯಂತ್ರೋಪಕರಣಗಳನ್ನು ಬಾಡಿಗೆಗೆ ಪಡೆಯಬೇಕೇ?",
    ctaFarmerDesc: "ನಿಮ್ಮ ಭೂಮಿಯಿಂದ 25 ಕಿ.ಮೀ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಟ್ರ್ಯಾಕ್ಟರ್‌ಗಳು, ಹಾರ್ವೆಸ್ಟರ್‌ಗಳು, ಟಿಲ್ಲರ್‌ಗಳು ಮತ್ತು ಸಿಂಪಡಕಗಳನ್ನು ಅನ್ವೇಷಿಸಿ. ಪಾರದರ್ಶಕ ದರಗಳನ್ನು ಹೋಲಿಸಿ ಕ್ಷಣಾರ್ಧದಲ್ಲಿ ಬುಕ್ ಮಾಡಿ.",
    ctaOwnerBadge: "ಯಂತ್ರ ಮಾಲೀಕರಿಗಾಗಿ",
    ctaOwnerTitle: "ಟ್ರ್ಯಾಕ್ಟರ್ ಅಥವಾ ಕೃಷಿ ಸಲಕರಣೆಗಳನ್ನು ಹೊಂದಿದ್ದೀರಾ?",
    ctaOwnerDesc: "ಕೆಲಸವಿಲ್ಲದ ಸಮಯದಲ್ಲಿ ನಿಮ್ಮ ಉಪಕರಣಗಳನ್ನು ಆದಾಯವಾಗಿ ಪರಿವರ್ತಿಸಿ. ಬುಕಿಂಗ್ ವಿನಂತಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ರೈತರನ್ನು ಅನುಮೋದಿಸಿ ಸುಲಭವಾಗಿ ಸಮನ್ವಯಗೊಳಿಸಿ."
};

const extraHi = {
    ctaFarmerBadge: "किसानों के लिए",
    ctaFarmerTitle: "क्या आप अपने खेत के लिए मशीनरी किराए पर लेना चाहते हैं?",
    ctaFarmerDesc: "अपनी जमीन से 25 किमी के दायरे में ट्रैक्टर, हार्वेस्टर, टिलर और स्प्रेयर खोजें। पारदर्शी दरों की तुलना करें और मिनटों में बुक करें।",
    ctaOwnerBadge: "मशीनरी मालिकों के लिए",
    ctaOwnerTitle: "क्या आपके पास ट्रैक्टर या कृषि उपकरण हैं?",
    ctaOwnerDesc: "खाली समय में अपने उपकरणों से स्थिर आय अर्जित करें। बुकिंग अनुरोधों की समीक्षा करें, किसानों को स्वीकार करें और आसानी से समन्वय करें।"
};

// Add to translations.js objects
// We can inject them before `window.AgriMachTranslations = translations;`
const injectCode = `
        Object.assign(translations.en.about, ${JSON.stringify(extraEn, null, 16)});
        Object.assign(translations.kn.about, ${JSON.stringify(extraKn, null, 16)});
        Object.assign(translations.hi.about, ${JSON.stringify(extraHi, null, 16)});

        window.AgriMachTranslations = translations;`;

content = content.replace('window.AgriMachTranslations = translations;', injectCode);
fs.writeFileSync(transPath, content, 'utf8');
console.log('Successfully updated translations.js');

