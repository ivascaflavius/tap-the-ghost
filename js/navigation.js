// navigation.js
// The Back button and back swipe. While there's something to go back to, one
// extra history entry (the guard) sits on top; Back uses it up instead of
// leaving. On the bare main menu there's no guard, so Back leaves as normal.

// What Back and Escape should do. Pure, so every screen can be tested.
export function backAction({ screen, paused, dialog }) {
  if (dialog) return 'close-dialog';
  if (screen === 'game') return paused ? 'resume' : 'pause';
  return screen === 'menu' ? 'exit' : 'menu';
}

// where() -> { screen, paused, dialog }; act(action) performs it.
export function createNavigation({ where, act, history = window.history, target = window }) {
  let guarded = false;
  let removing = false;

  // Call whenever the screen or dialog changes.
  function refresh() {
    if (removing) return; // popstate will call back
    const wanted = backAction(where()) !== 'exit';
    if (wanted && !guarded) {
      history.pushState({ guard: true }, '');
      guarded = true;
    } else if (!wanted && guarded) {
      removing = true;
      history.back();
    }
  }

  target.addEventListener('popstate', () => {
    guarded = false;
    if (removing) removing = false;
    else {
      const action = backAction(where());
      if (action !== 'exit') act(action);
    }
    refresh();
  });

  return { refresh };
}
