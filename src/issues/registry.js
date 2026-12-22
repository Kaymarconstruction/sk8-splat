// SK8 SPL@ Campaign Registry - modular Level 1–4 roadmap.
// All 4 campaign levels (Levels 1–4) are fully playable; Level 5 is teased as Coming Soon.

export const CAMPAIGN_ISSUES = [
  {
    id: 1,
    code: 'LEVEL 1',
    shortCode: 'LVL 1',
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
    code: 'LEVEL 2',
    shortCode: 'LVL 2',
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
    code: 'LEVEL 3',
    shortCode: 'LVL 3',
    title: 'CAMP WEIRD - TIMBER TERROR',
    world: 'WORLD 02: CAMP WEIRD',
    status: 'playable',
    fragmentsIn: 1,
    fragmentsOut: 2,
    fragmentLabel: '1/8 -> 2/8 TANGERINE',
    accent: '#ff7a18',
    stages: [
      { id: '3-1', name: '3-1 CAMP WEIRD ENTRY + CABINS', mode: 'MODE_PLATFORMER', shortLabel: 'CAMP ENTRY', subtitle: 'SECTION 1 - MUSHROOMS + VOID LOGGERS', drained: false },
      { id: '3-2', name: '3-2 THE LOG RUN DOWNHILL', mode: 'MODE_DOWNHILL', shortLabel: 'LOG RUN', subtitle: 'SECTION 2 - DODGE LOGS + GRIND TRUNKS', drained: false },
      { id: '3-3', name: '3-3 LOG-TRESTLE COASTER', mode: 'MODE_COASTER_GRIND', shortLabel: 'TRESTLE', subtitle: 'SECTION 3 - ELEVATED FOREST RAILS', drained: false },
      { id: '3-4', name: '3-4 BOSS: TIMBER TERROR', mode: 'MODE_BOSS_ARENA', shortLabel: 'TIMBER BOSS', subtitle: 'SECTION 4 - THREE KNOCKS SHOWDOWN', drained: true },
    ],
  },
  {
    id: 4,
    code: 'LEVEL 4',
    shortCode: 'LVL 4',
    title: 'COSMIC ORBIT - CAPTAIN GLITCH',
    world: 'WORLD 03: DEEP COSMIC ORBIT',
    status: 'playable',
    fragmentsIn: 2,
    fragmentsOut: 3,
    fragmentLabel: '2/8 -> 3/8 LIME',
    accent: '#00f5ff',
    stages: [
      { id: '4-1', name: '4-1 ORBIT HUB + 11:59 PLAZA', mode: 'MODE_PLATFORMER', shortLabel: 'ORBIT HUB', subtitle: 'SECTION 1 - LOW-G ISLANDS + 11:59 LOOP', drained: false },
      { id: '4-2', name: '4-2 ORBIT RUSH SKY-RAIL COASTER', mode: 'MODE_COASTER_GRIND', shortLabel: 'SKY COASTER', subtitle: 'SECTION 2 - HIGH-SPEED COSMIC RAIL LAP', drained: false },
      { id: '4-3', name: '4-3 3-LANE STARLIGHT LOOP BREAKER', mode: 'MODE_COASTER_GRIND', shortLabel: 'LOOP BREAKER', subtitle: 'SECTION 3 - 4 UNIQUE TRICKS SHATTER 11:59', drained: false },
      { id: '4-4', name: '4-4 BOSS: CAPTAIN GLITCH', mode: 'MODE_BOSS_ARENA', shortLabel: 'GLITCH BOSS', subtitle: 'SECTION 4 - CLOCKTOWER STADIUM 12:00', drained: true },
    ],
  },
];

export const ROSTER = [
  { id: 'alien', name: 'CHIPEE', role: 'DEFAULT - FAST SPLAT + FLOATY AIR', portraitIdx: 0, accent: '#5cff3b' },
  { id: 'dead_shift', name: 'DEAD SHIFT', role: 'FAST SKATE - HIGH OLLIE', portraitIdx: 1, accent: '#ff2bd6' },
  { id: 'squatch', name: 'SQUATCH', role: 'BALANCED ALL-ROUNDER', portraitIdx: 2, accent: '#ff7a18' },
  { id: 'stardust', name: 'STARDUST', role: 'COSMIC REBEL - NEBULA GLIDE + STAR SPLAT', portraitIdx: 4, accent: '#00f5ff', unlockable: true },
];
