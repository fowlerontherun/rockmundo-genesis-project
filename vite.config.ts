import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Use relative asset paths so the production build also works when loaded
  // via file:// inside the Electron desktop shell (Phase 1 of Steam release).
  base: './',
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),

  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@/components/gig/GigBookingDialog": path.resolve(__dirname, "./src/components/gig/StableGigBookingDialog.tsx"),
      "@/hooks/useRecordingData": path.resolve(__dirname, "./src/hooks/useRecordingDataAtomic.tsx"),
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    manifest: true,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, "index.html"),
        totpRender: path.resolve(__dirname, "totp-render.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("@supabase")) {
              return "supabase";
            }
            if (id.includes("@tanstack")) {
              return "react-query";
            }
            if (id.includes("recharts")) {
              return "recharts";
            }
            if (id.includes("@radix-ui")) {
              return "radix";
            }
            if (id.includes("react-router")) {
              return "react-router";
            }
            if (id.includes("lucide-react")) {
              return "icons";
            }
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.ts",
  },
}));
