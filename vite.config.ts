import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
  },
  esbuild: {
    legalComments: "none",
  },
  build: {
    target: "es2022",
    cssTarget: "es2022",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("/react/") || id.includes("/react-dom/") || id.includes("/scheduler/")) {
            return "vendor-react";
          }
          if (id.includes("/@supabase/")) {
            return "vendor-supabase";
          }
          if (id.includes("/@tanstack/") || id.includes("/zustand/")) {
            return "vendor-state";
          }
          if (id.includes("/i18next") || id.includes("/react-i18next")) {
            return "vendor-i18n";
          }
          return undefined;
        },
      },
    },
  },
});
