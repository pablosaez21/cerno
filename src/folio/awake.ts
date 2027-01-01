// A mobile browser may suspend the workers or discard the tab after the screen locks.
// Only ask while an analysis is visible. Denial (e.g. low battery) is harmless.
export function keepScreenAwake(): () => void {
  let lock: WakeLockSentinel | undefined;
  let generation = 0;
  const release = () => {
    generation++;
    void lock?.release().catch(() => {});
    lock = undefined;
  };
  const refresh = async () => {
    release();
    if (document.hidden) return;
    const id = generation;
    try {
      const current = await navigator.wakeLock?.request("screen");
      if (id === generation) lock = current;
      else await current?.release();
    } catch {
      // The request is optional or the document is no longer active.
    }
  };
  document.addEventListener("visibilitychange", refresh);
  void refresh();
  return () => {
    document.removeEventListener("visibilitychange", refresh);
    release();
  };
}
