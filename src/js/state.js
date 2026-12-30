// ============== STATE ==============
// These values are saved in rt-live, so changing one would orphan a session in progress
const MODE = Object.freeze({ READY: 'ready', LIFTING: 'lifting', RESTING: 'resting' });

const STATE = {
  mode: MODE.READY,
  sessionStart: null,
  modeStart: null,
  currentSetNumber: 0,
  currentExercise: null,
  currentWeight: null,
  currentReps: null,
  setsThisSession: [],
  sessionNotes: '',
  sessionName: '',
  sessionCore: '', // what core work was done, if any
  lastWarningPlayed: null, // 'target' | 'over' | null
  paused: false,
  pausedAt: null, // timestamp when pause started
  pages: { exercise: 0, weight: 0, reps: 0 }, // pagination index per zone
  configTab: 'exercise', // active tab in phone layout: 'exercise' | 'weight' | 'reps'
};

// Is a workout going on, whether lifting or resting?
function inSession() { return STATE.mode !== MODE.READY; }

const SETTINGS = loadSettings();
let history = loadHistory();
let deletedSessions = loadDeleted();
let wakeLock = null;
let timerInterval = null;
let elapsedInterval = null;
