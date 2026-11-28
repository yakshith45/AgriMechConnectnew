import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const CLASSIC_FRONTEND_DIR = path.resolve(__dirname, "../frontend");
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
};

function serveClassicFrontendPlugin() {
  const middleware = (req, res, next) => {
    const rawUrl = req.url || "";
    const [requestPath] = rawUrl.split("?");
    if (requestPath === "/admin-login" || requestPath === "/admin-login/") {
      res.writeHead(302, { Location: "/classic/admin-login.html" });
      res.end();
      return;
    }
    if (requestPath === "/admin-dashboard" || requestPath === "/admin-dashboard/") {
      res.writeHead(302, { Location: "/classic/admin-dashboard.html" });
      res.end();
      return;
    }
    if (!rawUrl.startsWith("/classic/")) return next();

    const cleanPath = decodeURIComponent(rawUrl.split("?")[0].slice("/classic/".length)) || "index.html";
    const resolved = path.resolve(CLASSIC_FRONTEND_DIR, cleanPath);
    if (!resolved.startsWith(CLASSIC_FRONTEND_DIR) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      return next();
    }

    const ext = path.extname(resolved).toLowerCase();
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    fs.createReadStream(resolved).pipe(res);
  };

  return {
    name: "serve-classic-agrimach-frontend",
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serveClassicFrontendPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom"],
          maps: ["leaflet"],
          icons: ["lucide-react"],
        },
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:5000",
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:5000",
        changeOrigin: true,
      },
    },
  },
});
