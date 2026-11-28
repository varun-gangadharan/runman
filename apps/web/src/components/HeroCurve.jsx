/**
 * The dashboard's focal visual: the athlete's own fitness (CTL) curve, drawn
 * huge across the hero like a glowing night-run trace.
 *
 * It is decoration made of real data — the shape is their last few months of
 * training — so the flair says something true at a glance (climbing, flat,
 * falling) without a single number on screen. It draws itself in, a light
 * streak runs along it, and a pulse marks today. With reduced motion it
 * renders still.
 */

import { useId, useMemo } from 'react';
import { Box } from '@mui/material';

const W = 1200;
const H = 420;
const PAD_TOP = 70;
const PAD_BOTTOM = 40;
/** The curve stops short of the right edge so today's pulse isn't clipped. */
const END_X = 0.93;

/** Catmull-Rom → cubic Bézier, so a jagged daily series reads as one smooth stroke. */
function smoothPath(points) {
  if (points.length < 2) return '';
  let d = `M ${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

/** 7-day trailing mean: keeps the trend, drops the day-to-day sawtooth. */
function smooth(values, window = 7) {
  return values.map((_, i) => {
    const slice = values.slice(Math.max(0, i - window + 1), i + 1);
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}

/** Thin to roughly one point every few days — smoother, and a lighter path. */
function sample(values, target = 30) {
  if (values.length <= target) return values;
  const step = (values.length - 1) / (target - 1);
  return Array.from({ length: target }, (_, i) => values[Math.round(i * step)]);
}

/** @param {{ values: number[] }} props CTL values, oldest first. */
export default function HeroCurve({ values }) {
  const uid = useId().replace(/:/g, '');

  const geometry = useMemo(() => {
    // No history yet: a gentle placeholder wave, so the hero is never empty.
    const raw = values && values.length > 1
      ? sample(smooth(values))
      : Array.from({ length: 24 }, (_, i) => 40 + Math.sin(i / 3) * 6);
    const min = Math.min(...raw);
    const max = Math.max(...raw);
    // Keep a flat history looking flat rather than stretching noise to fill the box.
    const span = Math.max(max - min, max * 0.25, 1);
    const mid = (max + min) / 2;
    const lo = mid - span / 2;
    const points = raw.map((v, i) => [
      (i / (raw.length - 1)) * W * END_X,
      PAD_TOP + (1 - (v - lo) / span) * (H - PAD_TOP - PAD_BOTTOM),
    ]);
    const line = smoothPath(points);
    const end = points[points.length - 1];
    return { line, area: `${line} L ${end[0]},${H} L 0,${H} Z`, end };
  }, [values]);

  const [ex, ey] = geometry.end;

  return (
    <Box
      aria-hidden
      sx={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        '@keyframes hero-draw': { from: { strokeDashoffset: 1 }, to: { strokeDashoffset: 0 } },
        '@keyframes hero-fade': { from: { opacity: 0 }, to: { opacity: 1 } },
        '@keyframes hero-pulse': {
          '0%': { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 0.9 },
          '100%': { transform: 'translate(-50%, -50%) scale(2.6)', opacity: 0 },
        },
        '@keyframes hero-drift': {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '50%': { transform: 'translate3d(3%, -4%, 0) scale(1.08)' },
        },
        '& .hero-line': {
          strokeDasharray: 1,
          strokeDashoffset: 1,
          animation: 'hero-draw 2.4s cubic-bezier(0.65, 0, 0.35, 1) 0.2s forwards',
        },
        '& .hero-area, & .hero-end': { opacity: 0, animation: 'hero-fade 1.2s ease-out 1.6s forwards' },
        // Hidden until its motion starts, so it never sits parked at the origin.
        '& .hero-comet': { opacity: 0, animation: 'hero-fade 0.4s ease-out 2.6s forwards' },
        '& .hero-ring': { animation: 'hero-pulse 2.6s cubic-bezier(0.16, 1, 0.3, 1) 2.2s infinite' },
        '& .hero-ring-2': { animationDelay: '3.5s' },
        '& .hero-orb': { animation: 'hero-drift 14s ease-in-out infinite', transformOrigin: 'center' },
        '@media (prefers-reduced-motion: reduce)': {
          '& .hero-line': { animation: 'none', strokeDashoffset: 0 },
          '& .hero-area, & .hero-end': { animation: 'none', opacity: 1 },
          '& .hero-comet, & .hero-ring': { display: 'none' },
          '& .hero-orb': { animation: 'none' },
        },
      }}
    >
      {/* Ambient light sources behind the curve. */}
      <Box
        className="hero-orb"
        sx={{
          position: 'absolute',
          width: '55%',
          aspectRatio: '1',
          right: '-8%',
          top: '-20%',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,107,91,0.22), transparent 62%)',
          filter: 'blur(20px)',
        }}
      />
      <Box
        className="hero-orb"
        sx={{
          position: 'absolute',
          width: '45%',
          aspectRatio: '1',
          left: '-10%',
          bottom: '-30%',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(129,140,248,0.16), transparent 62%)',
          filter: 'blur(24px)',
          animationDelay: '-7s',
        }}
      />

      <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: { xs: '58%', md: '66%' } }}>
      <Box
        component="svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}
      >
        <defs>
          <linearGradient id={`stroke-${uid}`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#FF6B5B" stopOpacity="0" />
            <stop offset="35%" stopColor="#FF6B5B" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FF8577" stopOpacity="1" />
          </linearGradient>
          <linearGradient id={`fill-${uid}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#FF6B5B" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FF6B5B" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`fade-${uid}`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#fff" stopOpacity="0" />
            <stop offset="30%" stopColor="#fff" stopOpacity="1" />
            <stop offset="86%" stopColor="#fff" stopOpacity="1" />
            <stop offset={`${END_X * 100}%`} stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id={`mask-${uid}`}>
            <rect width={W} height={H} fill={`url(#fade-${uid})`} />
          </mask>
          <filter id={`glow-${uid}`} x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="10" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Track lanes: faint horizontals that give the curve a ground to run on. */}
        <g stroke="rgba(255,255,255,0.045)" strokeWidth="1" vectorEffect="non-scaling-stroke">
          {[0.3, 0.5, 0.7, 0.9].map((f) => (
            <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} vectorEffect="non-scaling-stroke" />
          ))}
        </g>

        <path className="hero-area" d={geometry.area} fill={`url(#fill-${uid})`} mask={`url(#mask-${uid})`} />
        <path
          className="hero-line"
          d={geometry.line}
          pathLength="1"
          fill="none"
          stroke={`url(#stroke-${uid})`}
          strokeWidth="3"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          filter={`url(#glow-${uid})`}
        />

        {/* A light streak that keeps running the route. */}
        <circle className="hero-comet" r="5" fill="#FFD3CC" filter={`url(#glow-${uid})`}>
          <animateMotion dur="5.5s" begin="2.6s" repeatCount="indefinite" path={geometry.line} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.45 0 0.55 1" />
        </circle>

      </Box>

      {/* Today: HTML rather than SVG, so the stretched viewBox can't squash it into an oval. */}
      <Box className="hero-end" sx={{ position: 'absolute', left: `${(ex / W) * 100}%`, top: `${(ey / H) * 100}%` }}>
        {['hero-ring', 'hero-ring hero-ring-2'].map((cls) => (
          <Box
            key={cls}
            className={cls}
            sx={{ position: 'absolute', width: 36, height: 36, borderRadius: '50%', border: '1.5px solid #FF6B5B', transform: 'translate(-50%, -50%)' }}
          />
        ))}
        <Box
          sx={{
            position: 'absolute',
            width: 14,
            height: 14,
            borderRadius: '50%',
            transform: 'translate(-50%, -50%)',
            background: '#FFB3A8',
            boxShadow: '0 0 0 4px rgba(255,107,91,0.35), 0 0 28px 6px rgba(255,107,91,0.8)',
          }}
        />
      </Box>
      </Box>

      {/* Scrim so the headline always reads over the glow. */}
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(ellipse 70% 55% at 50% 38%, rgba(11,16,32,0.55), transparent 75%)',
        }}
      />
    </Box>
  );
}
