/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f2faf9',
          100: '#d7f0ef',
          200: '#afe0de',
          300: '#7ac9c6',
          400: '#4db5b0',
          500: '#41b6b0',
          600: '#2b908b',
          700: '#267370',
          800: '#235c5a',
          900: '#204d4b',
          950: '#0f2e2d',
        }
      }
    },
  },
  plugins: [],
};
