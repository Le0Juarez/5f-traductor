/** @type {import('tailwindcss').Config} */
import typography from '@tailwindcss/typography';

export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        // BurnSub brand — orange/red, "burn" semantic
        brand: {
          DEFAULT: '#F97316', // orange-500
          dark: '#9A3412',    // orange-800
          light: '#FFEDD5'    // orange-100
        },
        flame: {
          DEFAULT: '#EF4444', // red-500 — secondary "burn" accent
          dark: '#7F1D1D'
        },
        ink: {
          DEFAULT: '#0B1120', // dark bg
          soft: '#1E293B'     // slate-800
        }
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace']
      },
      animation: {
        'flame-pulse': 'flame-pulse 2s ease-in-out infinite',
        'caption-glow': 'caption-glow 3s ease-in-out infinite'
      },
      keyframes: {
        'flame-pulse': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.85', transform: 'scale(1.05)' }
        },
        'caption-glow': {
          '0%, 100%': { textShadow: '0 0 12px rgba(249, 115, 22, 0.3)' },
          '50%': { textShadow: '0 0 24px rgba(249, 115, 22, 0.6)' }
        }
      }
    }
  },
  plugins: [typography]
};
