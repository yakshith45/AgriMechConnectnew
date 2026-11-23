const fs = require('fs');
const path = 'Agri Mech Connect/frontend/translations.js';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(
    'ಮತ್ತು 6 ಗಂಟೆಗಳ ರದ್ದತಿ ಅವಕಾಶ.',
    'ಮತ್ತು 2 ಗಂಟೆಗಳ ರದ್ದತಿ ಅವಕಾಶ.'
);

fs.writeFileSync(path, code, 'utf8');
console.log('Fixed kn terms.quickSummary in translations.js');

