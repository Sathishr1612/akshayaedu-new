import type { Config } from 'tailwindcss';

// Brand tokens are taken from the public website (style.css): navy #12324a, gold #e0a82e, cream #fbf7ec.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#12324a', 2: '#0c2234' },
        gold: { DEFAULT: '#e0a82e', soft: '#fbefcb' },
        cream: '#fbf7ec',
        ink: '#1d2b36',
        muted: '#5a6b77',
        line: '#e6e0cf',
      },
      fontFamily: {
        head: ['"Plus Jakarta Sans"', '"Segoe UI"', 'Arial', 'sans-serif'],
        sans: ['"Nunito Sans"', '"Segoe UI"', 'Arial', 'sans-serif'],
      },
      borderRadius: { xl: '14px', '2xl': '20px' },
      boxShadow: { card: '0 10px 30px rgba(18,50,74,.10)' },
    },
  },
  plugins: [],
} satisfies Config;
