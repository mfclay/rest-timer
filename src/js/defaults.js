// Shown in Settings, under Data, to tell which version a phone is running. The build
// fills these in: the version from package.json, and the start of the source hash.
const APP_VERSION = '{{version}}';
const APP_BUILD = '{{build}}';

// ============== DEFAULTS ==============
// Edit these to change the out-of-the-box configuration.
const DEFAULT_QUICK_WEIGHTS = { lb: [25, 30, 35, 40, 45, 50], kg: [25, 30, 35, 40, 45, 50] };

// Rest target for an exercise that doesn't have its own yet
const DEFAULT_REST_SECONDS = 60;
// How far past the target a rest goes before it turns amber and the second chime plays
const OVER_REST_SECONDS = 15;
// How long a message like "Backed up" stays on screen
const TOAST_MS = 4000;

const DEFAULT_SETTINGS = {
  globalRest: null,
  targets: {
    'Standing Curl': 60,
    'Incline Curl': 60,
    'Iso Curl': 60,
    'Shoulder Shrug': 60,
    'Shoulder Raise': 60,
    'Squat':    60,
    'Bench':    60,
    'Deadlift': 60,
    'OHP':      60,
    'Row':      60,
    'Pullup':   60,
    'Pooping':  600,
  },
  quickWeights: {
    'Standing Curl': [20, 22.5, 25, 30, 35],
    'Incline Curl': [20, 22.5, 25, 30, 35],
    'Iso Curl': [20, 22.5, 25, 30, 35],
    'Shoulder Shrug': [25, 30, 35, 40, 45],
    'Shoulder Raise': [15, 17.5, 20, 22.5, 25, 30, 35],
    'Squat':    [135, 185, 225, 275],
    'Bench':    [135, 155, 175, 185, 205],
    'Deadlift': [185, 225, 275, 315],
    'OHP':      [75, 95, 115, 135],
    'Row':      [95, 115, 135, 155],
    'Pullup':   [0],
    'Pooping':  [350, 475, 650],
  },
  quickReps: [3, 5, 8, 10, 12],
  sound: true,
  wake: true,
  unit: 'lb',
};
