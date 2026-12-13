/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 2px 10px -2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04)',
        elevated: '0 18px 40px -15px rgba(15, 23, 42, 0.14), 0 4px 12px -4px rgba(79, 70, 229, 0.08)',
        glow: '0 0 0 1px rgba(99, 102, 241, 0.25), 0 10px 25px -8px rgba(79, 70, 229, 0.35)',
      },
      keyframes: {
        'radar-sweep': {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'radar-sweep': 'radar-sweep 5s linear infinite',
        'fade-up': 'fade-up 0.28s ease-out both',
      },
    },
  },
  plugins: [],
};
