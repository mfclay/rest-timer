// ============== KEYBOARD ==============
document.addEventListener('keydown', (e) => {
  // Don't trigger if typing in an input/textarea
  const tag = document.activeElement.tagName;
  const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  const shownModal = document.querySelector('.modal-backdrop.show');
  const focusInModal = !!shownModal && shownModal.contains(document.activeElement);

  if (e.key === 'Escape') {
    // The unfinished-session prompt stays until it's answered
    document.querySelectorAll('.modal-backdrop.show:not(#stale-modal)').forEach(m => dismissModal(m.id));
    if (isInput) document.activeElement.blur();
    return;
  }

  // Enter inside a modal input submits the modal's primary action.
  // Skip textareas so multi-line notes still work — Cmd/Ctrl+Enter submits those.
  if (e.key === 'Enter') {
    if (!shownModal) return;
    if (focusInModal && tag === 'BUTTON') return; // press that button (e.g. Cancel), don't submit
    const isTextarea = tag === 'TEXTAREA';
    const isCmdEnter = e.metaKey || e.ctrlKey;
    const nextField = document.activeElement.dataset.enterTo;
    if (nextField && !isCmdEnter) {
      e.preventDefault();
      // The Core box adds what's typed first; Enter again, when it's empty, moves on
      if (document.activeElement.closest('.core-add') && addCoreItems(document.activeElement.id)) return;
      document.getElementById(nextField).focus();
      return;
    }
    if (isTextarea && !isCmdEnter) return; // allow newline in textareas

    const submitFn = MODAL_SUBMIT[shownModal.id];
    if (submitFn) {
      e.preventDefault();
      submitFn();
    } else if (!focusInModal) {
      e.preventDefault(); // don't press a button behind the modal
    }
    return;
  }

  if (isInput) return;
  // Don't run the timer, or press a focused button, from behind an open modal
  if (shownModal) {
    if (e.code === 'Space' && !focusInModal) e.preventDefault();
    return;
  }

  if (e.code === 'Space') {
    e.preventDefault();
    primaryAction();
  } else if (e.key === 'p' || e.key === 'P') {
    e.preventDefault();
    togglePause();
  } else if (e.key === 'e' || e.key === 'E') {
    if (STATE.mode === MODE.RESTING && STATE.setsThisSession.length > 0) {
      e.preventDefault();
      openEditLastSet();
    }
  }
});

// Map modal IDs to their primary confirmation action
const MODAL_SUBMIT = {
  'custom-value-modal': setCustomValue,
  'custom-exercise-modal': setCustomExercise,
  'edit-set-modal': saveEditedSet,
  'notes-modal': saveNotes,
  'end-modal': endSession,
  'history-modal': saveSessionEdit,
  'fill-core-modal': () => {}, // a long list: only the button saves it
  'import-modal': runImport,
};

// What to save when a modal is closed without submitting it
const MODAL_KEEP_DRAFT = {
  'notes-modal': keepNotesDraft,
  'end-modal': keepEndDraft,
  'history-modal': keepSessionEdit,
  'fill-core-modal': keepFillDrafts,
};
