// ============== STATE ==============
const STATE = {
  mode: 'ready', // 'ready' | 'lifting' | 'resting'
  sessionStart: null,
  modeStart: null,
  currentSetNumber: 0,
  currentExercise: null,
  currentWeight: null,
  currentReps: null,
  setsThisSession: [],
  sessionNotes: '',
  sessionName: '',
  sessionCore: '', // core workout note; saved with the live session, no UI for it yet
  lastWarningPlayed: null, // 'target' | 'over' | null
  paused: false,
  pausedAt: null, // timestamp when pause started
  pages: { exercise: 0, weight: 0, reps: 0 }, // pagination index per zone
  configTab: 'exercise', // active tab in phone layout: 'exercise' | 'weight' | 'reps'
};

const unreadableData = []; // filled by readStored, reported once after the first render
const SETTINGS = loadSettings();
let history = loadHistory();
let wakeLock = null;
let timerInterval = null;
let elapsedInterval = null;
