const fs = require('fs');
const path = require('path');

const transPath = path.resolve('Agri Mech Connect/frontend/translations.js');
let code = fs.readFileSync(transPath, 'utf8');

// Global window mock to inspect
global.window = {};
require('vm').runInThisContext(code);
const trans = global.window.AgriMachTranslations;

// 1. farmerDashboard.policyConsent
code = code.replace(
    'I may cancel within 6 hours of submitting this booking request; the server enforces this limit using the recorded booking time.',
    'I may cancel within 2 hours of submitting this booking request; the server enforces this limit using the recorded booking time.'
);
code = code.replace(
    'ಬುಕಿಂಗ್ ವಿನಂತಿಯನ್ನು ಸಲ್ಲಿಸಿದ 6 ಗಂಟೆಗಳ ಒಳಗೆ ನಾನು ರದ್ದುಗೊಳಿಸಬಹುದು.',
    'ಬುಕಿಂಗ್ ವಿನಂತಿಯನ್ನು ಸಲ್ಲಿಸಿದ 2 ಗಂಟೆಗಳ ಒಳಗೆ ನಾನು ರದ್ದುಗೊಳಿಸಬಹುದು; ಸರ್ವರ್ ಈ ಮಿತಿಯನ್ನು ಜಾರಿಗೊಳಿಸುತ್ತದೆ.'
);
code = code.replace(
    'अनुरोध सबमिट करने के 6 घंटे के भीतर मैं रद्द कर सकता हूं।',
    'अनुरोध सबमिट करने के 2 घंटे के भीतर मैं रद्द कर सकता हूं; सर्वर इस सीमा को लागू करता है।'
);

// 2. myBookings.subtitle
code = code.replace(
    'You may cancel within 6 hours of submitting a request.',
    'You may cancel within 2 hours of submitting a request.'
);
code = code.replace(
    'ವಿನಂತಿ ಸಲ್ಲಿಸಿದ 6 ಗಂಟೆಗಳ ಒಳಗೆ ನೀವು ರದ್ದುಗೊಳಿಸಬಹುದು.',
    'ವಿನಂತಿ ಸಲ್ಲಿಸಿದ 2 ಗಂಟೆಗಳ ಒಳಗೆ ನೀವು ರದ್ದುಗೊಳಿಸಬಹುದು.'
);
code = code.replace(
    'आप अनुरोध सबमिट करने के 6 घंटे के भीतर रद्द कर सकते हैं।',
    'आप अनुरोध सबमिट करने के 2 घंटे के भीतर रद्द कर सकते हैं।'
);

// 3. about.stat3Num
code = code.replace('"stat3Num": "6 Hours"', '"stat3Num": "2 Hours"');
code = code.replace('"stat3Num": "6 ಗಂಟೆ"', '"stat3Num": "2 ಗಂಟೆ"');
code = code.replace('"stat3Num": "6 घंटे"', '"stat3Num": "2 घंटे"');

// 4. about.faq3A
code = code.replace(
    'Yes! Farmers can cancel any pending booking request free of charge within 6 hours of creation. After 6 hours or upon owner acceptance, cancellations require owner agreement.',
    'Yes! Farmers can cancel their booking request (whether Pending or Accepted) free of charge within 2 hours of submission. After 2 hours, the cancellation window automatically expires.'
);
code = code.replace(
    'ಹೌದು! ರೈತರು ರಚಿಸಿದ 6 ಗಂಟೆಗಳ ಒಳಗೆ ಯಾವುದೇ ಬಾಕಿ ಉಳಿದಿರುವ ಬುಕಿಂಗ್ ವಿನಂತಿಯನ್ನು ಉಚಿತವಾಗಿ ರದ್ದುಗೊಳಿಸಬಹುದು. 6 ಗಂಟೆಗಳ ನಂತರ ಅಥವಾ ಮಾಲೀಕರ ಒಪ್ಪಿಗೆಯ ನಂತರ, ರದ್ದತಿಗೆ ಮಾಲೀಕರ ಒಪ್ಪಂದದ ಅಗತ್ಯವಿದೆ.',
    'ಹೌದು! ರೈತರು ಬುಕಿಂಗ್ ವಿನಂತಿ ಸಲ್ಲಿಸಿದ 2 ಗಂಟೆಗಳ ಒಳಗೆ (ಬಾಕಿ ಅಥವಾ ಅಂಗೀಕರಿಸಲ್ಪಟ್ಟಿದ್ದರೂ) ಉಚಿತವಾಗಿ ರದ್ದುಗೊಳಿಸಬಹುದು. 2 ಗಂಟೆಗಳ ನಂತರ ರದ್ದತಿ ಅವಕಾಶ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಕೊನೆಗೊಳ್ಳುತ್ತದೆ.'
);
code = code.replace(
    'हाँ! किसान अनुरोध करने के 6 घंटे के भीतर नि:शुल्क रद्द कर सकते हैं। उसके बाद मालिक की सहमति आवश्यक है।',
    'हाँ! किसान बुकिंग अनुरोध सबमिट करने के 2 घंटे के भीतर (चाहे वह लंबित हो या स्वीकृत) नि:शुल्क रद्द कर सकते हैं। 2 घंटे के बाद रद्दीकरण का विकल्प स्वतः समाप्त हो जाता है।'
);

// 5. terms.quickSummary
code = code.replace(
    'and 6-hour cancellation window.',
    'and 2-hour cancellation window.'
);
code = code.replace(
    'ಮತ್ತು 6 ಗಂಟೆಗಳ ರದ್ದತಿ ವಿಂಡೋ.',
    'ಮತ್ತು 2 ಗಂಟೆಗಳ ರದ್ದತಿ ಅವಕಾಶ.'
);
code = code.replace(
    'और 6 घंटे की रद्दीकरण अवधि।',
    'और 2 घंटे की रद्दीकरण अवधि।'
);

// 6. terms.sec9Body
code = code.replace(
    'Cancellation Policy: Farmers may cancel a pending booking request free of charge within 6 hours of submitting the request. Once a booking is accepted by the owner, or after the 6-hour cancellation window has elapsed, cancellations require direct mutual agreement with the machinery owner. Because all payments are handled directly between parties, any refunds for prepaid bookings or security deposits must be requested from and processed directly by the machinery owner according to their agreed terms.',
    'Cancellation Policy: Farmers may cancel a booking request (whether Pending or Accepted) within exactly 2 hours of the booking request submission time, based on the creation timestamp recorded in the database. After 2 hours, the cancellation option is automatically disabled by the system and server. Owner acceptance does not restart or truncate the 2-hour window. Subsequent cancellations after the 2-hour window has elapsed require direct mutual agreement with the machinery owner. Because all payments are handled directly between parties, any refunds for prepaid bookings or security deposits must be requested from and processed directly by the machinery owner according to their agreed terms.'
);
code = code.replace(
    'ರದ್ದತಿ ನೀತಿ: ರೈತರು ವಿನಂತಿಯನ್ನು ಸಲ್ಲಿಸಿದ 6 ಗಂಟೆಗಳ ಒಳಗೆ ಬಾಕಿ ಉಳಿದಿರುವ ಬುಕಿಂಗ್ ವಿನಂತಿಯನ್ನು ಉಚಿತವಾಗಿ ರದ್ದುಗೊಳಿಸಬಹುದು. ಮಾಲೀಕರು ಬುಕಿಂಗ್ ಅನ್ನು ಸ್ವೀಕರಿಸಿದ ನಂತರ, ಅಥವಾ 6 ಗಂಟೆಗಳ ರದ್ದತಿ ವಿಂಡೋ ಕಳೆದ ನಂತರ, ರದ್ದತಿಗೆ ಯಂತ್ರೋಪಕರಣಗಳ ಮಾಲೀಕರೊಂದಿಗೆ ನೇರ ಪರಸ್ಪರ ಒಪ್ಪಂದದ ಅಗತ್ಯವಿದೆ. ಎಲ್ಲಾ ಪಾವತಿಗಳನ್ನು ಪಕ್ಷಗಳ ನಡುವೆ ನೇರವಾಗಿ ನಿರ್ವಹಿಸುವುದರಿಂದ, ಮುಂಗಡ-ಪಾವತಿಸಿದ ಬುಕಿಂಗ್‌ಗಳು ಅಥವಾ ಭದ್ರತಾ ಠೇವಣಿಗಳ ಯಾವುದೇ ಮರುಪಾವತಿಗಳನ್ನು ನೇರವಾಗಿ ಮಾಲೀಕರೊಂದಿಗೆ ಇತ್ಯರ್ಥಪಡಿಸಿಕೊಳ್ಳಬೇಕು.',
    'ರದ್ದತಿ ನೀತಿ: ರೈತರು ಬುಕಿಂಗ್ ವಿನಂತಿ ಸಲ್ಲಿಸಿದ ನಿಖರ 2 ಗಂಟೆಗಳ ಒಳಗೆ ಡೇಟಾಬೇಸ್‌ನಲ್ಲಿ ದಾಖಲಾದ ಸಮಯದ ಆಧಾರದ ಮೇಲೆ (ಸ್ಥಿತಿ ಬಾಕಿ ಅಥವಾ ಅಂಗೀಕಾರವಾಗಿದ್ದರೂ) ರದ್ದುಗೊಳಿಸಬಹುದು. 2 ಗಂಟೆಗಳ ನಂತರ ರದ್ದತಿ ಆಯ್ಕೆಯನ್ನು ವ್ಯವಸ್ಥೆಯು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನಿಷ್ಕ್ರಿಯಗೊಳಿಸುತ್ತದೆ. ಮಾಲೀಕರ ಅಂಗೀಕಾರವು 2 ಗಂಟೆಯ ಸಮಯವನ್ನು ಮರುಪ್ರಾರಂಭಿಸುವುದಿಲ್ಲ. ನಂತರದ ರದ್ದತಿಗಳಿಗೆ ಮಾಲೀಕರ ನೇರ ಸಮ್ಮತಿ ಅಗತ್ಯವಿದೆ.'
);
code = code.replace(
    'रद्दीकरण नीति: किसान बुकिंग अनुरोध सबमिट करने के 6 घंटे के भीतर नि:शुल्क रद्द कर सकते हैं। 6 घंटे के बाद या मालिक द्वारा बुकिंग स्वीकार किए जाने के बाद, रद्दीकरण के लिए मशीनरी मालिक से सीधा समझौता आवश्यक है। भुगतान सीधे किए जाने के कारण किसी भी धनवापसी का निपटारा सीधे मालिक के साथ किया जाना चाहिए।',
    'रद्दीकरण नीति: किसान डेटाबेस में दर्ज समय के आधार पर बुकिंग अनुरोध सबमिट करने के ठीक 2 घंटे के भीतर (चाहे स्थिति लंबित हो या स्वीकृत) रद्द कर सकते हैं। 2 घंटे के बाद सिस्टम द्वारा रद्दीकरण विकल्प स्वतः अक्षम कर दिया जाता है। मालिक की स्वीकृति से 2 घंटे की उल्टी गिनती दोबारा शुरू नहीं होती है।'
);

// 7. Inject new keys into myBookings for en, kn, hi
const myBookingsEn = {
    cancellationTimeExpired: "Cancellation time expired. You can no longer cancel this booking.",
    cancellationDeadlinePrefix: "Cancellation Deadline",
    remainingTimeToCancel: "Remaining cancellation time",
    heroPolicy: "Free cancellation within 2 hours of submission"
};

const myBookingsKn = {
    cancellationTimeExpired: "ರದ್ದತಿ ಸಮಯ ಮುಗಿದಿದೆ. ನೀವು ಇನ್ನು ಮುಂದೆ ಈ ಬುಕಿಂಗ್ ಅನ್ನು ರದ್ದುಗೊಳಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.",
    cancellationDeadlinePrefix: "ರದ್ದತಿ ಗಡುವು",
    remainingTimeToCancel: "ಉಳಿದಿರುವ ರದ್ದತಿ ಸಮಯ",
    heroPolicy: "ಸಲ್ಲಿಕೆಯಾದ 2 ಗಂಟೆಗಳ ಒಳಗೆ ಉಚಿತ ರದ್ದತಿ"
};

const myBookingsHi = {
    cancellationTimeExpired: "रद्दीकरण का समय समाप्त हो गया है। अब आप इस बुकिंग को रद्द नहीं कर सकते।",
    cancellationDeadlinePrefix: "रद्दीकरण की अंतिम समय सीमा",
    remainingTimeToCancel: "रद्द करने के लिए शेष समय",
    heroPolicy: "अनुरोध सबमिट करने के 2 घंटे के भीतर निःशुल्क रद्दीकरण"
};

const injectCode = `
        Object.assign(translations.en.myBookings, ${JSON.stringify(myBookingsEn, null, 16)});
        Object.assign(translations.kn.myBookings, ${JSON.stringify(myBookingsKn, null, 16)});
        Object.assign(translations.hi.myBookings, ${JSON.stringify(myBookingsHi, null, 16)});
`;

code = code.replace('window.AgriMachTranslations = translations;', injectCode + '\n        window.AgriMachTranslations = translations;');

fs.writeFileSync(transPath, code, 'utf8');
console.log('translations.js updated successfully');

