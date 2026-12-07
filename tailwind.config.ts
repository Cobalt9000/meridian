import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        white: 'rgb(var(--white) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        night: 'rgb(var(--night) / <alpha-value>)',
        panel: 'rgb(var(--panel) / <alpha-value>)',
        'panel-2': 'rgb(var(--panel-2) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        mint: 'rgb(var(--mint) / <alpha-value>)',
        'mint-strong': 'rgb(var(--mint-strong) / <alpha-value>)',
        'mint-hover': 'rgb(var(--mint-hover) / <alpha-value>)',
        'mint-dim': 'rgb(var(--mint-dim) / <alpha-value>)',
        gold: 'rgb(var(--gold) / <alpha-value>)',
        ember: 'rgb(var(--ember) / <alpha-value>)',
        sky: 'rgb(var(--sky) / <alpha-value>)',
        iris: 'rgb(var(--iris) / <alpha-value>)',
        chalk: 'rgb(var(--chalk) / <alpha-value>)',
        'chalk-soft': 'rgb(var(--chalk-soft) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        'muted-2': 'rgb(var(--muted-2) / <alpha-value>)',
        edge: 'var(--edge)',
        'edge-strong': 'var(--edge-strong)',
        tint: 'var(--tint)',
        'tint-strong': 'var(--tint-strong)',
        'tint-hover': 'var(--tint-hover)',
        shade: 'var(--shade)',
      },
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk Variable', 'Space Grotesk', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        panel: 'var(--panel-shadow)',
        mint: '0 0 0 1px rgb(94 234 212 / 0.25), 0 12px 40px rgb(45 212 191 / 0.18)',
      },
      backgroundImage: {
        'grid-fade':
          'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px)',
        'hero-glow':
          'radial-gradient(ellipse 60% 50% at 50% 0%, rgb(var(--mint) / 0.16), transparent 70%)',
      },
      backgroundSize: {
        grid: '56px 56px',
      },
      animation: {
        'fade-up': 'fade-up 500ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'fade-in': 'fade-in 300ms ease-out both',
        'scale-in': 'scale-in 240ms cubic-bezier(0.16, 1, 0.3, 1) both',
        float: 'float 7s ease-in-out infinite',
        'pulse-soft': 'pulse-soft 2.4s ease-in-out infinite',
        'spin-slow': 'spin 14s linear infinite',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.96)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '0.45' },
          '50%': { opacity: '1' },
        },
      },
      transitionTimingFunction: {
        swift: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
} satisfies Config;
