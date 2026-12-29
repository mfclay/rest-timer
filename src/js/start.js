// Wake lock on visibility change
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && inSession() && SETTINGS.wake) {
    requestWakeLock();
  }
});

document.getElementById('app-version').textContent = `Version ${APP_VERSION} · ${APP_BUILD}`;

// Initial render, then pick up a session that was in progress
render();
restoreLiveSession();
reportUnreadableData();

// Clicking anywhere in the stage (outside the primary button and session rail) triggers primaryAction
document.querySelector('.stage').addEventListener('click', (e) => {
  if (!inSession()) return;
  if (e.target.closest('#primary-btn')) return;
  if (e.target.closest('.session-rail-item')) return;
  primaryAction();
});
