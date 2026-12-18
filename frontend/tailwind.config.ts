import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          main: "#FAF9F6",
          secondary: "#F3F0E9",
          card: "#FFFFFF",
        },
        ink: {
          primary: "#252525",
          secondary: "#77736C",
        },
        border: {
          subtle: "#EAE7E0",
        },
        accent: {
          DEFAULT: "#9B8265",
          soft: "#EFE9E0",
        },
        status: {
          success: "#478568",
          warning: "#C18C46",
          danger: "#C45F5F",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(37, 37, 37, 0.04), 0 1px 2px rgba(37, 37, 37, 0.02)",
        elevated: "0 8px 24px rgba(37, 37, 37, 0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
