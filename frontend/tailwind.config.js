/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6f2',
          100: '#d6ebe1',
          200: '#afd7c5',
          300: '#7fbea4',
          400: '#4e9f80',
          500: '#2f8465',
          600: '#1f6b51',
          700: '#175843',
          800: '#124737',
          900: '#0f3b2e',
          950: '#08241c',
        },
        cream: '#f8f5ee',
        parchment: '#f2ede2',
        ink: '#1d2a24',
        muted: '#64746c',
        sand: '#e7dfd0',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(29, 42, 36, 0.04), 0 10px 30px -12px rgba(29, 42, 36, 0.18)',
        lift: '0 18px 50px -20px rgba(18, 71, 55, 0.35)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in': {
          '0%': { opacity: '0', transform: 'translateY(12px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        blink: {
          '0%, 100%': { opacity: '0.25' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.4s ease-out both',
        'slide-in': 'slide-in 0.25s ease-out both',
        blink: 'blink 1.2s infinite',
      },
    },
  },
  plugins: [],
}
