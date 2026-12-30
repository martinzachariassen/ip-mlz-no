const REFRESH_MIN_MS = 10_000;

export function createRefresh({
  lookup,
  onAddress,
  onFailure,
  isHidden,
  hasFailed,
}) {
  let lastCheck = 0;
  let checkId = 0;
  let recheckTimer;

  function check() {
    const id = ++checkId;
    lastCheck = performance.now();
    return lookup().then(
      (ip) => {
        if (id === checkId) onAddress(ip);
      },
      () => {
        if (id === checkId) onFailure();
      },
    );
  }

  function refresh() {
    if (isHidden()) return;
    clearTimeout(recheckTimer);
    const wait = hasFailed()
      ? 0
      : lastCheck + REFRESH_MIN_MS - performance.now();
    if (wait > 0) recheckTimer = setTimeout(refresh, wait);
    else check();
  }

  return { check, refresh };
}
