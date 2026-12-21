import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/context/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        pw: {
          shell: "var(--pw-shell)",
          dark: "var(--pw-dark)",
          canvas: "var(--pw-canvas)",
          card: "var(--pw-card)",
          lime: "var(--pw-lime)",
          lavender: "var(--pw-lavender)",
          muted: "var(--pw-muted)",
        },
      },
      borderRadius: {
        frame: "28px",
        bento: "24px",
        cta: "22px",
      },
    },
  },
  plugins: [],
};

export default config;
