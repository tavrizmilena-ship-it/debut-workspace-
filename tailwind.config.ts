import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy:     { DEFAULT: '#203D57', 50: '#EEF2F6', 100: '#DCE4EC', 600: '#203D57', 700: '#18303F' },
        teal:     { DEFAULT: '#357D77', 50: '#EAF4F3', 600: '#357D77', 700: '#2A645F' },
        sun:      { DEFAULT: '#FBCB3E', 50: '#FEF8E6' },
        burgundy: { DEFAULT: '#912A2D', 50: '#F8ECEC' },
        cream:    { DEFAULT: '#F8E2B9', 50: '#FDF8EF' },
        paper:    '#FAF8F4',
        ink:      { DEFAULT: '#1B2B3A', muted: '#6B7280', faint: '#9CA3AF' },
        line:     '#E7E3DC',
      },
      fontFamily: { sans: ['"Manrope Variable"', 'system-ui', 'sans-serif'] },
      borderRadius: { xl: '0.875rem' },
      boxShadow: { card: '0 1px 2px rgba(27,43,58,.05), 0 1px 1px rgba(27,43,58,.03)' },
    },
  },
  plugins: [],
} satisfies Config;
