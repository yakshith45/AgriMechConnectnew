const fs = require('fs');
const path = require('path');

const targetFile = path.resolve(__dirname, '../backend/routes/farmerBookingRouteAndDisplay.test.js');
let content = fs.readFileSync(targetFile, 'utf8');

const helper = `const path = require('path');

function resolveFrontend(relPath) {
    const candidates = [
        path.resolve(__dirname, '../../frontend', relPath),
        path.resolve('Agri Mech Connect/frontend', relPath),
        path.resolve('../frontend', relPath),
        path.resolve('frontend', relPath)
    ];
    for (const c of candidates) {
        if (fs.existsSync(c)) return c;
    }
    return path.resolve(__dirname, '../../frontend', relPath);
}`;

content = content.replace("const path = require('path');", helper);
content = content.replace(/path\.resolve\('Agri Mech Connect\/frontend\/([^']+)'\)/g, "resolveFrontend('$1')");
fs.writeFileSync(targetFile, content, 'utf8');
console.log('Successfully updated farmerBookingRouteAndDisplay.test.js');

