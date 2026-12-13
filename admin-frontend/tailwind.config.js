/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{html,js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#F0E9DD",
        secondary: "#3B2C25",
        // ธีมฝั่ง Super Admin — โทนเหลืองครีม (ทอง) ใช้กับปุ่ม/จุดโต้ตอบเท่านั้น ไม่ทาพื้นหลังทั้งหน้า
        // โทนกลางอุ่น (แทน stone) ใช้ฝั่ง Super Admin ให้เข้ากับธีมน้ำตาล/ทอง
        // เส้นขอบการ์ด/ตาราง — สีเดียวทั้งระบบ Super Admin
        line: "#EEE6D8",
        sand: {
          50: "#FBF8F2",
          100: "#F3ECDF",
          200: "#EADFC9",
          300: "#D9CCB6",
          400: "#B3A897",
          500: "#928474",
          600: "#7A6B5C",
          700: "#5F5144",
          800: "#4A3B31",
          900: "#3B2C25",
        },
        admin: {
          50: "#fbf9f2",
          100: "#f5efdf",
          200: "#eadfbf",
          300: "#dcc79a",
          400: "#cfae6e",
          500: "#c2974a",
          600: "#ab7d33",
          700: "#8d6428",
          800: "#72521f",
          900: "#5d431d",
          950: "#3e2c12",
        },
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', "ui-serif", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(59,44,37,0.03), 0 6px 20px -12px rgba(59,44,37,0.10)",
        "card-hover": "0 2px 4px rgba(59,44,37,0.04), 0 14px 28px -14px rgba(59,44,37,0.18)",
        modal: "0 24px 64px -16px rgba(28,20,16,0.45)",
      },
      keyframes: {
        "modal-fade": { from: { opacity: "0" }, to: { opacity: "1" } },
        shimmer: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(100%)" },
        },
        "modal-pop": {
          from: { opacity: "0", transform: "translateY(8px) scale(0.96)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
      },
      animation: {
        "modal-fade": "modal-fade 180ms ease-out",
        shimmer: "shimmer 3.2s ease-in-out infinite",
        "modal-pop": "modal-pop 220ms cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
}

