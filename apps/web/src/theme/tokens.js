/**
 * Night Run design tokens.
 *
 * One source for every colour, font and curve in the app, so the MUI theme,
 * the atmosphere stylesheet and the Recharts charts (which take raw colour
 * strings, not theme keys) can never drift apart.
 *
 * Palette logic: a deep ink-navy ground that reads as "night", one electric
 * coral accent that carries every primary action and the fatigue line, and a
 * cool mint for fitness — so on the load chart the two lines read as a
 * temperature contrast (cool = adaptation, hot = strain) before anyone reads
 * the legend.
 */

export const color = {
  bg: '#0B1020',
  bgRaised: '#10172E',
  glass: 'rgba(255, 255, 255, 0.035)',
  glassHover: 'rgba(255, 255, 255, 0.055)',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',

  text: '#E8ECF8',
  text2: '#9AA3BE',
  text3: '#6B7493',

  coral: '#FF6B5B',
  coralHover: '#FF8577',
  coralRgb: '255, 107, 91',
  mint: '#5EEAD4',
  mintRgb: '94, 234, 212',
  indigo: '#818CF8',
  indigoRgb: '129, 140, 248',

  success: '#34D399',
  warning: '#FBBF24',
  error: '#F87171',
  info: '#60A5FA',
};

export const font = {
  display: '"Sora", "Inter", system-ui, sans-serif',
  body: '"Inter", system-ui, -apple-system, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, Menlo, monospace',
};

export const ease = {
  out: 'cubic-bezier(0.16, 1, 0.3, 1)',
  snap: 'cubic-bezier(0.22, 1, 0.36, 1)',
};

/** Recharts props. Charts take literal colours, so they read them from here. */
export const chart = {
  grid: 'rgba(255, 255, 255, 0.06)',
  axis: { stroke: color.text3, tick: { fill: color.text3, fontSize: 11, fontFamily: font.mono } },
  tooltip: {
    contentStyle: {
      background: 'rgba(16, 23, 46, 0.92)',
      border: `1px solid ${color.border}`,
      borderRadius: 12,
      backdropFilter: 'blur(12px)',
      boxShadow: '0 12px 32px rgba(0, 0, 0, 0.4)',
      fontFamily: font.body,
      fontSize: 13,
    },
    labelStyle: { color: color.text2, fontFamily: font.mono, fontSize: 11 },
    itemStyle: { color: color.text },
    cursor: { fill: 'rgba(255, 255, 255, 0.04)' },
  },
  fitness: color.mint,
  fatigue: color.coral,
  load: color.indigo,
  volume: color.coral,
  count: color.indigo,
  fitted: color.mint,
  points: color.coral,
};
