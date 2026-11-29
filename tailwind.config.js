/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        // system fonts only (works offline); Devanagari-capable fallbacks on every platform
        sans: ['system-ui', '-apple-system', '"Segoe UI"', '"Nirmala UI"', '"Noto Sans Devanagari"', '"Noto Sans"', 'Roboto', 'Mangal', 'sans-serif'],
      },
      keyframes: {
        ripple: { '0%': { transform: 'scale(1)', opacity: '0.55' }, '100%': { transform: 'scale(1.75)', opacity: '0' } },
        wave: { '0%, 100%': { transform: 'scaleY(0.35)' }, '50%': { transform: 'scaleY(1)' } },
      },
      animation: {
        ripple: 'ripple 1.8s ease-out infinite',
        wave: 'wave 0.9s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
