/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-manrope)", "Manrope", "system-ui", "sans-serif"],
        serif: ["var(--font-instrument-serif)", "Instrument Serif", "Georgia", "serif"],
        display: ["var(--font-instrument-serif)", "Instrument Serif", "Georgia", "serif"],
      },
      colors: {
        bg: "var(--bg)",
        text: "var(--text)",
        "text-2": "var(--text-2)",
        muted: "var(--muted)",
        line: "var(--line)",
        accent: "var(--accent)",
      },
      borderRadius: {
        poster: "14px",
      },
    },
  },
  plugins: [],
};
