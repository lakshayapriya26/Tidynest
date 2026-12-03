/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Custom dark theme colors for better contrast
        slate: {
          850: '#172438', // Sidebar
          875: '#1E293B', // Cards
          900: '#0F172A', // Main background
        },
        // Text colors for dark mode
        gray: {
          50: '#F8FAFC', // Main headings
          300: '#CBD5E1', // Body text
          400: '#94A3B8', // Secondary text
        },
        lavender: {
          50: '#f5f3ff',
          100: '#ede9fe',
          200: '#ddd6fe',
          300: '#c4b5fd',
          400: '#A78BFA', // Accent
          500: '#8b5cf6',
          600: '#7c3aed',
          700: '#6d28d9',
          800: '#5b21b6',
          900: '#4c1d95',
          950: '#2e1065',
        },
        highlight: {
          400: '#C4B5FD', // Highlight
        },
      },
    },
  },
  plugins: [],
}
