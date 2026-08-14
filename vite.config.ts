import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig(({ command, mode }) => {
  // Deployment platforms provide Vite variables through process.env rather
  // than checked-in .env files. Explicit process values take precedence.
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  const configuredApiUrl = env.VITE_API_URL?.trim();
  const firebaseStorageBucket = env.VITE_FIREBASE_STORAGE_BUCKET?.trim();
  if (command === "build" && mode === "production" && !configuredApiUrl) {
    throw new Error("VITE_API_URL must be set for a production frontend build.");
  }
  if (command === "build" && mode === "production" && configuredApiUrl && !configuredApiUrl.startsWith("https://")) {
    throw new Error("VITE_API_URL must use https:// for a production frontend build.");
  }
  if (command === "build" && mode === "production" && !firebaseStorageBucket) {
    throw new Error("VITE_FIREBASE_STORAGE_BUCKET must be set to the exact Firebase Storage bucket name.");
  }
  const apiUrl = configuredApiUrl || "http://127.0.0.1:8000";

  return {
    plugins: [react()],
    define: {
      __API_URL__: JSON.stringify(apiUrl),
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "client", "src"),
        "@shared": path.resolve(__dirname, "shared"),
        "@assets": path.resolve(__dirname, "attached_assets"),
      },
    },
    root: path.resolve(__dirname, "client"),
    envDir: path.resolve(__dirname),
    build: {
      outDir: path.resolve(__dirname, "dist/public"),
      emptyOutDir: true,
    },
    server: {
      port: 5173,
      proxy: {
        "/api": {
          target: apiUrl,
          changeOrigin: true,
          secure: false,
        },
      },
      fs: {
        strict: true,
        deny: ["**/.*"],
      },
    },
  };
});
