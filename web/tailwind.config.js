/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eff9ff',
          100: '#dcf2ff',
          200: '#b2e6ff',
          300: '#6fd3ff',
          400: '#22baff',
          500: '#03a2ef',
          600: '#0082cc',
          700: '#0067a6',
          800: '#075789',
          900: '#0c4971'
        }
      },
      fontFamily: {
        sans: [
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif'
        ]
      },
      boxShadow: {
        soft: '0 12px 32px -16px rgba(15, 23, 42, 0.28)',
        float: '0 18px 50px -20px rgba(15, 23, 42, 0.45)'
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' }
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(3, 162, 239, 0.45)' },
          '70%': { boxShadow: '0 0 0 12px rgba(3, 162, 239, 0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(3, 162, 239, 0)' }
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.94)' },
          '100%': { opacity: '1', transform: 'scale(1)' }
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' }
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' }
        }
      },
      animation: {
        'fade-in': 'fade-in 180ms ease-out both',
        'slide-up': 'slide-up 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'pulse-ring': 'pulse-ring 2.2s ease-out infinite',
        'pop-in': 'pop-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'pulse-soft': 'pulse-soft 2.4s ease-in-out infinite',
        shimmer: 'shimmer 1.4s linear infinite'
      }
    }
  },
  plugins: []
}
