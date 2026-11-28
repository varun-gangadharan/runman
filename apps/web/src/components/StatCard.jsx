import { Box, Card, CardContent, Typography } from '@mui/material';

/**
 * A single headline metric, styled like an instrument readout: mono label,
 * large display numeral with tabular figures, quiet unit and footnote.
 */
export default function StatCard({ title, value, unit, subtitle }) {
  return (
    <Card sx={{ height: '100%', position: 'relative', overflow: 'hidden' }}>
      <Box
        aria-hidden
        sx={{
          position: 'absolute',
          inset: '0 auto auto 0',
          width: 56,
          height: 2,
          background: 'linear-gradient(90deg, #FF6B5B, transparent)',
        }}
      />
      <CardContent>
        <Typography variant="overline" component="div" sx={{ color: 'text.disabled', lineHeight: 1.4, mb: 1.5 }}>
          {title}
        </Typography>
        <Typography
          component="div"
          sx={{
            fontFamily: '"Sora", sans-serif',
            fontWeight: 600,
            fontSize: 'clamp(2rem, 3.4vw, 2.75rem)',
            letterSpacing: '-0.04em',
            lineHeight: 1,
            fontVariantNumeric: 'tabular-nums',
            color: 'text.primary',
          }}
        >
          {value}
          {unit && (
            <Typography
              component="span"
              sx={{ ml: 0.75, fontFamily: '"JetBrains Mono", monospace', fontSize: '0.8125rem', letterSpacing: 0, color: 'text.secondary' }}
            >
              {unit}
            </Typography>
          )}
        </Typography>
        {subtitle && (
          <Typography variant="caption" component="div" sx={{ mt: 1.5 }}>
            {subtitle}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
