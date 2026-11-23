const fs = require('fs');
const transPath = 'Agri Mech Connect/frontend/translations.js';
let code = fs.readFileSync(transPath, 'utf8');

code = code.replace(
    'ನಿಮ್ಮ ಬುಕಿಂಗ್ ವಿನಂತಿಗಳು, ಸ್ಥಿತಿ ಮತ್ತು ಮಾಲೀಕರ ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ. ವಿನಂತಿಯನ್ನು ಸಲ್ಲಿಸಿದ 6 ಗಂಟೆಗಳ ಒಳಗೆ ನೀವು ರದ್ದುಗೊಳಿಸಬಹುದು.',
    'ನಿಮ್ಮ ಬುಕಿಂಗ್ ವಿನಂತಿಗಳು, ಸ್ಥಿತಿ ಮತ್ತು ಮಾಲೀಕರ ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ. ವಿನಂತಿಯನ್ನು ಸಲ್ಲಿಸಿದ 2 ಗಂಟೆಗಳ ಒಳಗೆ ನೀವು ರದ್ದುಗೊಳಿಸಬಹುದು.'
);

fs.writeFileSync(transPath, code, 'utf8');
console.log('Fixed kn subtitle in translations.js');

