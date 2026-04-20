/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        "night-black": "#000000",
        "night-porcelain": "#FFFFFC",
        "night-khaki": "#BEB7A4",
      },
      boxShadow: {
        glow: "0 0 80px rgba(190, 183, 164, 0.18)",
      },
      backgroundImage: {
        "khaki-glow":
          "radial-gradient(circle at top, rgba(190, 183, 164, 0.22), transparent 42%)",
      },
      fontFamily: {
        sans: ["'Plus Jakarta Sans'", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
