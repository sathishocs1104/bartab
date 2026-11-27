export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', '"Noto Sans Tamil Variable"', 'system-ui', 'sans-serif'],
        display: ['"Sora Variable"', '"Noto Sans Tamil Variable"', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: '#06070f',
        amber: { glow: '#ffb53d' },
        mint: '#2ee6a6',
        rose: { glow: '#ff5470' },
        sky: { glow: '#5ec8ff' },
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
