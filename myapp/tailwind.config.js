module.exports = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // ให้ตรงกับโทนของเว็บ (frontend) — ทอง/ครีม/น้ำตาลเข้ม
      colors: {
        cream: "#FAF7F4",
        espresso: "#3B2C25",
        gold: { DEFAULT: "#C9A66B", deep: "#A8854A", light: "#E3C891", ink: "#7A5C2E" },
        ivory: "#FBF7EF",
        sand: "#F0E2CC",
      },
    },
  },
  plugins: [],
};
