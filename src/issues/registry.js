// SK8 SPL@ Campaign Registry - modular Issue 1–4 roadmap.
// Issues 001 & 002 are fully playable; Issues 003–004 are structured slots ready for next builds.

export const CAMPAIGN_ISSUES = [
  {
    id: 1,
    code: 'ISSUE 001',
    title: 'THE SHATTERING OF THE PRISM CORE',
    world: 'MIDNIGHT SPLAT FESTIVAL',
    status: 'playable',
    fragmentsIn: 0,
    fragmentsOut: 0,
    fragmentLabel: '0/8 -> 0/8',
    accent: '#5cff3b',
    stages: [
      { id: '1-1', name: '1-1 FESTIVAL WARM-UP + RAIL JAM', mode: 'MODE_PLATFORMER', shortLabel: 'FESTIVAL', subtitle: 'SECTIONS 1-3 - MUSH SNACKS + RAILS', drained: false },
      { id: '1-2', name: '1-2 MAIN HALFPIPE TRICK JAM', mode: 'MODE_HALFPIPE BOWL', shortLabel: 'TRICK JAM', subtitle: 'SECTION 4 - HIT 1500 PTS OR 3 TRICKS', drained: false },
      { id: '1-3', name: '1-3 VOID-DRAINED FESTIVAL PLAZA', mode: 'MODE_PLATFORMER', shortLabel: 'VOID PLAZA', subtitle: 'SECTION 5 - VOID SKATERS + SLUDGE', drained: true },
      { id: '1-4', name: '1-4 ELEVATED MAGENTA RAIL ESCAPE', mode: 'MODE_COASTER_GRIND', shortLabel: 'RAIL ESCAPE', subtitle: 'SECTION 6 - SPRINT TO CHIPEE OVERLOOK', drained: true },
    ],
  },
  {
    id: 2,
    code: 'ISSUE 002',
    title: 'MIDNIGHT CITY - THE GRIND REAPER',
    world: 'WORLD 01: MIDNIGHT CITY',
    status: 'playable',
    fragmentsIn: 0,
    fragmentsOut: 1,
    fragmentLabel: '0/8 -> 1/8 MAGENTA',
    accent: '#ff2bd6',
    stages: [
      { id: '2-1', name: '2-1 DRAINED MIDNIGHT STREETS', mode: 'MODE_PLATFORMER', shortLabel: 'STREETS', subtitle: 'SECTION 1 - ROOFTOPS TO STORM-DRAIN GRATE', drained: true },
      { id: '2-2', name: '2-2 STORM-DRAIN SEWER TUNNELS', mode: 'MODE_PLATFORMER', shortLabel: 'TUNNELS', subtitle: 'SECTION 2 - SLUDGE MONSTERS + CROWN TAG', drained: true },
      { id: '2-3', name: '2-3 SEWER ROLLERCOASTER CHASE', mode: 'MODE_COASTER_GRIND', shortLabel: 'SEWER CHASE', subtitle: 'SECTION 3 - SMASH BARRICADES + CHASM', drained: true },
      { id: '2-4', name: '2-4 BOSS: THE GRIND REAPER', mode: 'MODE_BOSS_ARENA', shortLabel: 'REAPER BOSS', subtitle: 'SECTION 4 - THE DEEP END BOWL SHOWDOWN', drained: true },
    ],
  },
  {
    id: 3,
    code: 'ISSUE 003',
    title: 'CAMP WEIRD - TIMBER TERROR',
    world: 'WORLD 02: CAMP WEIRD',
    status: 'coming_next',
    fragmentsIn: 1,
    fragmentsOut: 2,
    fragmentLabel: '1/8 -> 2/8 ORANGE',
    accent: '#ff7a18',
    stages: [],
  },
  {
    id: 4,
    code: 'ISSUE 004',
    title: 'DEEP COSMIC ORBIT - CAPTAIN GLITCH',
    world: 'WORLD 03: COSMIC ORBIT',
    status: 'coming_next',
    fragmentsIn: 2,
    fragmentsOut: 3,
    fragmentLabel: '2/8 -> 3/8 LIME + STARDUST',
    accent: '#00f5ff',
    stages: [],
  },
];

export const ROSTER = [
  { id: 'alien', name: 'CHIPEE', role: 'DEFAULT - FAST SPLAT + FLOATY AIR', portraitIdx: 0, accent: '#5cff3b' },
  { id: 'dead_shift', name: 'DEAD SHIFT', role: 'FAST SKATE - HIGH OLLIE', portraitIdx: 1, accent: '#ff2bd6' },
  { id: 'squatch', name: 'SQUATCH', role: 'BALANCED ALL-ROUNDER', portraitIdx: 2, accent: '#ff7a18' },
];
