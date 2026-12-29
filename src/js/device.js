// ============== AUDIO ==============
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}
// Browsers keep audio suspended until the user interacts with the page. A restored
// session can reach its rest target before that, so unlock on any click or key.
function unlockAudio() {
  if (SETTINGS.sound && getAudioCtx().state !== 'running') audioCtx.resume().catch(() => {});
}
document.addEventListener('click', unlockAudio, true);
document.addEventListener('keydown', unlockAudio, true);

function beep(freq = 880, duration = 0.18, volume = 0.15) {
  if (!SETTINGS.sound) return;
  if (getAudioCtx().state === 'running') { playTone(freq, duration, volume); return; }
  // Still suspended: play only if audio starts right away. A late chime is misleading.
  const requestedAt = Date.now();
  audioCtx.resume().then(() => {
    if (Date.now() - requestedAt < 1000) playTone(freq, duration, volume);
  }).catch(() => {});
}
function playTone(freq, duration, volume) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, audioCtx.currentTime);
  gain.gain.linearRampToValueAtTime(volume, audioCtx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}
function chimeTarget() { beep(660, 0.15); setTimeout(() => beep(880, 0.2), 160); }
function chimeOver() { beep(440, 0.4, 0.1); }

// ============== WAKE LOCK ==============
async function requestWakeLock() {
  if (!SETTINGS.wake) return;
  if (wakeLock && !wakeLock.released) return;
  try {
    if ('wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch (e) { console.log('Wake lock failed:', e); }
}
function releaseWakeLock() {
  if (wakeLock) { wakeLock.release(); wakeLock = null; }
}
