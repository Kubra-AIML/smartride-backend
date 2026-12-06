/**
 * Returns minutes elapsed between an ISO timestamp/Date and `now`.
 */
function minutesSince(timestamp, now = new Date()) {
  if (!timestamp) return 0;
  const thenMs = new Date(timestamp).getTime();
  const nowMs = new Date(now).getTime();
  if (!Number.isFinite(thenMs) || !Number.isFinite(nowMs)) return 0;
  return Math.max(0, (nowMs - thenMs) / 60000);
}

/**
 * Checks whether `now` falls within any configured peak window (local time).
 * Returns the matching window object or null.
 */
function getActivePeakWindow(now = new Date(), peakWindows = []) {
  const date = new Date(now);
  const currentMinutes = date.getHours() * 60 + date.getMinutes();

  for (const window of peakWindows) {
    const startMinutes = window.startHour * 60 + window.startMinute;
    const endMinutes = window.endHour * 60 + window.endMinute;
    if (currentMinutes >= startMinutes && currentMinutes <= endMinutes) {
      return window;
    }
  }

  return null;
}

module.exports = {
  minutesSince,
  getActivePeakWindow
};
