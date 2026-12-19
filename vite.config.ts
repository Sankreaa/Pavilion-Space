import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        topbar: resolve(import.meta.dirname, "pages/topbar.html"),
        dock: resolve(import.meta.dirname, "pages/dock.html"),
        settings: resolve(import.meta.dirname, "pages/settings.html"),
        japanese: resolve(import.meta.dirname, "pages/japanese.html"),
        japaneseQuiz: resolve(import.meta.dirname, "pages/japanese-quiz.html"),
        moodboard: resolve(import.meta.dirname, "pages/moodboard.html"),
        startMenu: resolve(import.meta.dirname, "pages/start-menu.html"),
      },
    },
  },
});
