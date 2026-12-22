import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        map: "rgb(var(--c-map) / <alpha-value>)",
        surface: "rgb(var(--c-surface) / <alpha-value>)",
        fill: "rgb(var(--c-fill) / <alpha-value>)",
        label: "rgb(var(--c-label) / <alpha-value>)",
        label2: "rgb(var(--c-label2) / <alpha-value>)",
        line: "rgb(var(--c-line) / <alpha-value>)",
        accent: "rgb(var(--c-accent) / <alpha-value>)",
        airport: "rgb(var(--c-airport) / <alpha-value>)",
        ontime: "rgb(var(--c-ontime) / <alpha-value>)",
        minor: "rgb(var(--c-minor) / <alpha-value>)",
        major: "rgb(var(--c-major) / <alpha-value>)",
        early: "rgb(var(--c-early) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-b612)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
