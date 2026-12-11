import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

// Identifica cada publicação do site. O sistema compara com /version.json para
// avisar quem está com uma versão antiga aberta ("Nova versão disponível").
const VERSAO_APP = (process.env.VERCEL_GIT_COMMIT_SHA || Date.now().toString(36)).slice(0, 12);

export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(VERSAO_APP),
  },
  plugins: [
    react(),
    {
      name: "atlas-versao",
      apply: "build" as const,
      generateBundle(this: any) {
        this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ versao: VERSAO_APP }) });
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "icons/*.png"],
      // O manifesto do app fica em public/manifest.json (é o que o navegador e o pacote da Google Play leem)
      manifest: false,
      workbox: {
        // Aumentado de 6 para 12 MB -- o bundle principal (6.33 MB) passou
        // do limite anterior depois das dependencias adicionadas hoje
        // (react-markdown etc), quebrando o build inteiro na Vercel.
        // 12 MB da folga real pro app crescer sem quebrar de novo.
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "supabase-cache",
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 },
              networkTimeoutSeconds: 10,
            },
          },
          {
            urlPattern: /^https:\/\/api\.open-meteo\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "weather-cache",
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 30 },
            },
          },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
}));