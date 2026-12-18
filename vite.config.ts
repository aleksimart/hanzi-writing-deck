/// <reference types="vitest/config" />
import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // relative paths so the build works from a GitHub Pages project folder
  test: { css: true }, // without this Vitest blanks style.css?raw, and decks built in tests ship unstyled
});
