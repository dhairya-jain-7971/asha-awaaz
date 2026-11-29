/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    // Bundled fonts (imported in src/main.jsx). DM Sans has no Devanagari glyphs, so
    // Hindi/Marathi characters fall through to Noto Sans Devanagari.
    fontFamily: {
      sans: ['"DM Sans"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
    },
    // Only three weights exist in this app: 400 body, 500 buttons/nav, 700 headings.
    // Any other font-* weight class simply does not exist.
    fontWeight: {
      normal: '400',
      medium: '500',
      bold: '700',
    },
    extend: {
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
