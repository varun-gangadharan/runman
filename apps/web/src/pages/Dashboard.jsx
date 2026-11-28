/**
 * Dashboard — the composite training-status read.
 *
 * All of this comes from `analyzeTrainingStatus` in `@runman/core`, the same
 * function RunCoach's `analyze_training_status` MCP tool calls. Asking Claude
 * "how's my training going" and loading this page produce the same answer from
 * the same code, which is the point of having a shared core at all.
 *
 * Layout: one hero that answers "how am I doing?" in a few words over the
 * athlete's own fitness curve, then the evidence one click away. The numbers
 * are all still here — they just stopped competing with the answer.
 */

import { useMemo, useRef, useState } from 'react';
import { Box, Button, Collapse, Grid, Card, CardContent, Typography } from '@mui/material';
import { ExpandMore } from '@mui/icons-material';
import { analyzeTrainingStatus, computeLoadSeries } from '@runman/core';
import { useAthleteData } from '../hooks/useAthleteData';
import { Caveats, ConfidenceChip } from '../components/Provenance';
import StatCard from '../components/StatCard';
import HeroCurve from '../components/HeroCurve';
import { useDataGate } from '../hooks/useDataGate';

/** The hero's few words per state. The full sentence from core sits underneath. */
const HERO_WORDS = {
  building_well: 'Building.',
  well_trained: 'Holding steady.',
  overreaching: 'Ease off.',
  detraining: 'Time to restart.',
  undertrained: 'Find your rhythm.',
  returning: 'Welcome back.',
  insufficient_data: 'Getting started.',
};

/** Accent for the status dot: calm for good states, amber when it wants attention. */
const STATE_TONE = {
  building_well: '#34D399',
  well_trained: '#34D399',
  overreaching: '#FBBF24',
  detraining: '#FBBF24',
  undertrained: '#60A5FA',
  returning: '#60A5FA',
  insufficient_data: '#9AA3BE',
};

const HERO_DAYS = 120;

export default function Dashboard() {
  const { activities, profile, sync } = useAthleteData();
  const [showNumbers, setShowNumbers] = useState(false);
  const scrollOnOpen = useRef(false);
  const scrollToNumbers = () =>
    document.getElementById('the-numbers')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const training = useMemo(
    () => (activities.length > 0 ? analyzeTrainingStatus(activities, { profile }) : null),
    [activities, profile],
  );

  // A longer window than the status read uses, so the hero shows a shape, not a blip.
  const curve = useMemo(() => {
    if (activities.length === 0) return [];
    const series = computeLoadSeries(activities, { days: HERO_DAYS, profile });
    return series ? series.series.map((day) => day.ctl) : [];
  }, [activities, profile]);

  const gate = useDataGate();
  if (gate) return gate;

  const m = training.metrics;
  const facts = [
    `${m.weeklyDistanceKm} km / week`,
    `${m.runsPerWeek} runs / week`,
    m.form === null ? null : `form ${m.form > 0 ? '+' : ''}${m.form}`,
  ].filter(Boolean);

  return (
    <Box>
      {/* ------------------------------------------------------------ hero */}
      <Box
        component="section"
        sx={{
          position: 'relative',
          overflow: 'hidden',
          mx: { xs: -3, md: -3 },
          mt: -3,
          minHeight: { xs: 'calc(100dvh - 112px)', md: 'calc(100dvh - 64px)' },
          display: 'grid',
          placeItems: 'center',
          px: 3,
          isolation: 'isolate',
        }}
      >
        <HeroCurve values={curve} />

        <Box
          sx={{
            position: 'relative',
            textAlign: 'center',
            maxWidth: 900,
            pb: { xs: '30vh', md: '26vh' },
            '@keyframes hero-rise': {
              from: { opacity: 0, transform: 'translateY(28px)', filter: 'blur(10px)' },
              to: { opacity: 1, transform: 'none', filter: 'blur(0)' },
            },
            '& > *': { animation: 'hero-rise 0.9s cubic-bezier(0.16, 1, 0.3, 1) both' },
            '& > *:nth-of-type(2)': { animationDelay: '120ms' },
            '& > *:nth-of-type(3)': { animationDelay: '240ms' },
            '& > *:nth-of-type(4)': { animationDelay: '360ms' },
            '@media (prefers-reduced-motion: reduce)': { '& > *': { animation: 'none' } },
          }}
        >
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, mb: 3 }}>
            <Box
              sx={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                bgcolor: STATE_TONE[training.state] ?? '#9AA3BE',
                boxShadow: `0 0 12px ${STATE_TONE[training.state] ?? '#9AA3BE'}`,
              }}
            />
            <Typography variant="overline" component="h2" sx={{ color: 'text.secondary', m: 0, lineHeight: 1 }}>
              Training status
            </Typography>
          </Box>

          <Typography
            component="h1"
            sx={{
              fontFamily: '"Sora", sans-serif',
              fontWeight: 700,
              fontSize: 'clamp(3.5rem, 11vw, 9.5rem)',
              letterSpacing: '-0.055em',
              lineHeight: 0.9,
              textWrap: 'balance',
              background: 'linear-gradient(180deg, #FFFFFF 30%, rgba(232,236,248,0.55) 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {HERO_WORDS[training.state] ?? training.headline}
          </Typography>

          <Typography
            sx={{ mt: 3, mx: 'auto', maxWidth: '38ch', fontSize: 'clamp(1.05rem, 1.4vw, 1.25rem)', color: 'text.secondary', lineHeight: 1.55 }}
          >
            {training.headline}.
          </Typography>

          <Box
            sx={{
              mt: 4,
              display: 'inline-flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              columnGap: { xs: 2, sm: 0 },
              rowGap: 0.5,
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: '0.8125rem',
              color: 'text.disabled',
              // Separators only when the facts sit on one line; on phones they wrap instead.
              '& > span + span::before': { content: '"·"', mx: 1.5, color: 'rgba(255,255,255,0.2)', display: { xs: 'none', sm: 'inline' } },
            }}
          >
            {facts.map((fact) => (
              <span key={fact}>{fact}</span>
            ))}
          </Box>
        </Box>

        <Button
          variant="outlined"
          onClick={() => {
            if (showNumbers) scrollToNumbers();
            else {
              scrollOnOpen.current = true;
              setShowNumbers(true);
            }
          }}
          endIcon={<ExpandMore />}
          sx={{
            position: 'absolute',
            bottom: { xs: 20, md: 32 },
            left: '50%',
            transform: 'translateX(-50%)',
            backdropFilter: 'blur(12px)',
            backgroundColor: 'rgba(11,16,32,0.4)',
            '&:hover': { transform: 'translateX(-50%) translateY(-1px)' },
          }}
        >
          See the numbers
        </Button>
      </Box>

      {/* --------------------------------------------------------- evidence */}
      <Box id="the-numbers" sx={{ scrollMarginTop: 80, pt: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
          <Button
            color="inherit"
            onClick={() => setShowNumbers((v) => !v)}
            endIcon={<ExpandMore sx={{ transition: 'transform .3s', transform: showNumbers ? 'rotate(180deg)' : 'none' }} />}
            sx={{ px: 0, color: 'text.secondary', '&:hover': { backgroundColor: 'transparent', color: 'text.primary' } }}
          >
            {showNumbers ? 'Hide the numbers' : 'The numbers behind it'}
          </Button>
          <ConfidenceChip confidence={training.confidence} />
        </Box>

        <Collapse
          in={showNumbers}
          onEntered={() => {
            // Scroll once the section has its full height, or the jump stops short.
            if (scrollOnOpen.current) scrollToNumbers();
            scrollOnOpen.current = false;
          }}
        >
          <Typography variant="body1" sx={{ mb: 3, maxWidth: '70ch' }}>
            {training.narrative}
          </Typography>

          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={6} md={3}>
              <StatCard title="Fitness (CTL)" value={m.fitness ?? '—'} subtitle="42-day load average" />
            </Grid>
            <Grid item xs={6} md={3}>
              <StatCard title="Fatigue (ATL)" value={m.fatigue ?? '—'} subtitle="7-day load average" />
            </Grid>
            <Grid item xs={6} md={3}>
              <StatCard
                title="Form (TSB)"
                value={m.form === null ? '—' : `${m.form > 0 ? '+' : ''}${m.form}`}
                subtitle="Fitness minus fatigue"
              />
            </Grid>
            <Grid item xs={6} md={3}>
              <StatCard title="Weekly volume" value={m.weeklyDistanceKm} unit="km" subtitle="Last 28 calendar days" />
            </Grid>
          </Grid>

          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    What the data shows
                  </Typography>
                  <Box component="ul" sx={{ pl: 2, m: 0 }}>
                    {training.observations.map((observation) => (
                      <Typography key={observation} component="li" variant="body2" sx={{ mb: 1 }}>
                        {observation}
                      </Typography>
                    ))}
                  </Box>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={6}>
              <Card sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    What to do about it
                  </Typography>
                  <Box component="ul" sx={{ pl: 2, m: 0 }}>
                    {training.recommendations.map((recommendation) => (
                      <Typography key={recommendation} component="li" variant="body2" sx={{ mb: 1 }}>
                        {recommendation}
                      </Typography>
                    ))}
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Caveats items={training.caveats} />

          {sync?.lastSyncedAt && (
            <Typography variant="caption" sx={{ display: 'block', mt: 3 }}>
              Computed from {activities.length} stored activities, last synced{' '}
              {new Date(sync.lastSyncedAt).toLocaleString()}.
            </Typography>
          )}
        </Collapse>
      </Box>
    </Box>
  );
}
