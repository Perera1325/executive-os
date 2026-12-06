import type { Config } from "tailwindcss";

const c = (v: string) => `hsl(var(--${v}) / <alpha-value>)`;
const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: c("bg"), surface: c("surface"), fg: c("fg"), muted: c("muted"), border: c("border"),
        navy: c("navy"), accent: c("accent"), pos: c("pos"), neg: c("neg"), warn: c("warn"),
      },
      fontFamily: { sans: ["Inter", "ui-sans-serif", "system-ui", "Segoe UI", "Roboto", "Noto Sans Sinhala", "Noto Sans Tamil", "sans-serif"] },
      boxShadow: { card: "0 1px 2px hsl(var(--navy) / 0.06), 0 1px 1px hsl(var(--navy) / 0.04)" },
    },
  },
  plugins: [],
};
export default config;
