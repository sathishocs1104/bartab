export default {
  darkMode: ['variant', '[data-theme="dark"] &'],
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', '"Noto Sans Tamil Variable"', 'system-ui', 'sans-serif'],
        display: ['"Sora Variable"', '"Noto Sans Tamil Variable"', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        content: 'rgb(var(--content-rgb) / <alpha-value>)',
        tint: 'rgb(var(--tint-rgb) / <alpha-value>)',
        line: 'rgb(var(--line-rgb) / <alpha-value>)',
        accent: 'rgb(var(--accent-rgb) / <alpha-value>)',
        amber: { glow: 'rgb(var(--amber-rgb) / <alpha-value>)' },
        mint: 'rgb(var(--mint-rgb) / <alpha-value>)',
        rose: { glow: 'rgb(var(--rose-rgb) / <alpha-value>)' },
        sky: { glow: 'rgb(var(--sky-rgb) / <alpha-value>)' },
      },
      borderRadius: { '4xl': '2rem' },
      keyframes: {
        rise: { '0%': { opacity: 0, transform: 'translateY(14px) scale(.98)' }, '100%': { opacity: 1, transform: 'none' } },
        drain: { '0%': { transform: 'scaleX(1)' }, '100%': { transform: 'scaleX(0)' } },
        pulseGlow: { '0%,100%': { boxShadow: '0 0 0 0 rgba(255,181,61,.0)' }, '50%': { boxShadow: '0 0 36px 2px rgba(255,181,61,.28)' } },
        float: { '0%,100%': { transform: 'translate3d(0,0,0) scale(1)' }, '50%': { transform: 'translate3d(30px,-40px,0) scale(1.12)' } },
        sheet: { '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'none' } },
        fade: { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
      },
      animation: {
        rise: 'rise .5s cubic-bezier(.2,.8,.2,1) both',
        drain: 'drain 5s linear forwards',
        pulseGlow: 'pulseGlow 2.6s ease-in-out infinite',
        float: 'float 18s ease-in-out infinite',
        sheet: 'sheet .32s cubic-bezier(.2,.8,.2,1) both',
        fade: 'fade .25s ease both',
      },
    },
  },
  plugins: [],
};
