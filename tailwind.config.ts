import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { 950: "#07070d", 900: "#0d0d18", 800: "#14142a", 700: "#1d1d3a", 600: "#2a2a52" },
        brand: { yellow: "#FFD83D", violet: "#7C5CFF", coral: "#FF4D5E", mint: "#3DDC97" },
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ['"DM Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      keyframes: {
        fadeUp: { "0%": { opacity: "0", transform: "translateY(18px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        float: { "0%,100%": { transform: "translateY(0) rotate(-1.5deg)" }, "50%": { transform: "translateY(-12px) rotate(1deg)" } },
        pop: { "0%": { transform: "scale(.6)", opacity: "0" }, "70%": { transform: "scale(1.08)" }, "100%": { transform: "scale(1)", opacity: "1" } },
      },
      animation: {
        "fade-up": "fadeUp .7s cubic-bezier(.2,.7,.2,1) both",
        float: "float 7s ease-in-out infinite",
        pop: "pop .6s cubic-bezier(.2,.9,.3,1.2) both",
      },
    },
  },
  plugins: [],
};
export default config;
