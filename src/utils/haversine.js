const EARTH_RADIUS_KM = 6371;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates straight-line Haversine distance in kilometers between two GPS points.
 */
function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const coords = [lat1, lon1, lat2, lon2];
  if (coords.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
    throw new Error('All coordinates must be finite numbers');
  }

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(3));
}

/**
 * Calculates approximate ETA in minutes from straight-line distance and estimated speed.
 */
function estimateEtaMinutes(distanceKm, estimatedSpeedKmh = 25) {
  if (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm) || distanceKm < 0) {
    throw new Error('distanceKm must be a non-negative finite number');
  }
  if (typeof estimatedSpeedKmh !== 'number' || !Number.isFinite(estimatedSpeedKmh) || estimatedSpeedKmh <= 0) {
    throw new Error('estimatedSpeedKmh must be a positive finite number');
  }

  const minutes = (distanceKm / estimatedSpeedKmh) * 60;
  return Math.max(0, Math.round(minutes));
}

/**
 * Determines whether a GPS timestamp is stale compared to the threshold.
 */
function getGpsFreshness(updatedAt, thresholdSeconds = 60, now = new Date()) {
  if (!updatedAt) {
    return {
      isStale: true,
      secondsSinceUpdate: null,
      warning: 'No GPS coordinates recorded yet.'
    };
  }

  const updatedMs = new Date(updatedAt).getTime();
  const nowMs = new Date(now).getTime();

  if (!Number.isFinite(updatedMs) || !Number.isFinite(nowMs)) {
    return {
      isStale: true,
      secondsSinceUpdate: null,
      warning: 'Invalid GPS timestamp.'
    };
  }

  const secondsSinceUpdate = Math.max(0, Math.floor((nowMs - updatedMs) / 1000));
  const isStale = secondsSinceUpdate > thresholdSeconds;

  return {
    isStale,
    secondsSinceUpdate,
    warning: isStale
      ? `GPS signal is stale (last updated ${secondsSinceUpdate}s ago). Coordinates may not reflect live position.`
      : null
  };
}

module.exports = {
  haversineDistanceKm,
  estimateEtaMinutes,
  getGpsFreshness
};
