const defaultConfig = require('../config/dispatchConfig');
const { getActivePeakWindow, minutesSince } = require('../utils/time');

/**
 * Pure, deterministic Rule-Based Constraint Filtering + Priority-Based Greedy Selection.
 * Evaluates live stop demand against available buses, eligible drivers, legal capacity,
 * batching period, maximum waiting time, and peak-hour thresholds.
 */
function evaluateDispatch({
  stopDemands = [],
  buses = [],
  drivers = [],
  now = new Date(),
  config = defaultConfig
}) {
  const peakWindow = getActivePeakWindow(now, config.peakWindows);
  const isPeak = Boolean(peakWindow);
  const effectiveThreshold = isPeak
    ? config.peakDemandThreshold
    : config.normalDemandThreshold;

  // 1. Evaluate each stop independently (never merge Bus Stand & Court Stop counts)
  const stopEvaluations = stopDemands.map((stop) => {
    const waitingCount = Number(stop.waitingCount || 0);
    const oldestWaitMinutes =
      typeof stop.oldestWaitMinutes === 'number'
        ? stop.oldestWaitMinutes
        : stop.oldestWaitingAt
          ? minutesSince(stop.oldestWaitingAt, now)
          : 0;

    if (waitingCount <= 0) {
      return {
        ...stop,
        waitingCount: 0,
        oldestWaitMinutes: 0,
        shouldDispatch: false,
        triggerType: 'no_demand',
        reason: 'No students waiting at this stop.'
      };
    }

    const maxWaitReached = oldestWaitMinutes >= config.maxWaitMinutes;
    const thresholdReached = waitingCount >= effectiveThreshold;

    if (maxWaitReached) {
      return {
        ...stop,
        waitingCount,
        oldestWaitMinutes,
        shouldDispatch: true,
        triggerType: 'max_wait',
        priorityScore: 1000 + oldestWaitMinutes * 10 + waitingCount,
        reason: `Maximum wait time reached (${Math.floor(oldestWaitMinutes)} min >= ${config.maxWaitMinutes} min).`
      };
    }

    if (thresholdReached) {
      return {
        ...stop,
        waitingCount,
        oldestWaitMinutes,
        shouldDispatch: true,
        triggerType: isPeak ? 'peak_threshold' : 'demand_threshold',
        priorityScore: (isPeak ? 500 : 300) + waitingCount * 10 + oldestWaitMinutes,
        reason: isPeak
          ? `Peak-hour urgency (${peakWindow.label}): ${waitingCount} waiting reached lower threshold (${effectiveThreshold}).`
          : `Demand threshold reached (${waitingCount} waiting >= ${effectiveThreshold}).`
      };
    }

    return {
      ...stop,
      waitingCount,
      oldestWaitMinutes,
      shouldDispatch: false,
      triggerType: 'batching',
      priorityScore: 0,
      reason: `Batching in progress (${waitingCount}/${effectiveThreshold} waiting, oldest wait ${oldestWaitMinutes.toFixed(1)}/${config.maxWaitMinutes} min).`
    };
  });

  // 2. Resource constraint filtering: only available buses with legal free seats & eligible drivers
  const freeBuses = buses
    .map((bus) => {
      const onboard = Number(bus.onboardCount || 0);
      const remainingCapacity = Math.max(0, Number(bus.capacity) - onboard);
      return {
        ...bus,
        remainingCapacity
      };
    })
    .filter((bus) => bus.status === 'available' && bus.remainingCapacity > 0)
    .sort((a, b) => a.remainingCapacity - b.remainingCapacity);

  const freeDrivers = drivers.filter(
    (driver) => Boolean(driver.is_available) && !driver.isBusyOnTrip
  );

  // 3. Priority-based greedy selection across triggered stops
  const triggeredStops = stopEvaluations
    .filter((s) => s.shouldDispatch)
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const recommendations = [];
  const unavailabilityAlerts = [];

  for (const stop of triggeredStops) {
    let remainingDemand = stop.waitingCount;
    let splitIndex = 0;

    while (remainingDemand > 0) {
      if (freeBuses.length === 0 || freeDrivers.length === 0) {
        const missingParts = [];
        if (freeBuses.length === 0) missingParts.push('no available bus with legal capacity');
        if (freeDrivers.length === 0) missingParts.push('no eligible available driver');

        unavailabilityAlerts.push({
          stopId: stop.stopId,
          stopName: stop.stopName,
          unassignedCount: remainingDemand,
          triggerType: stop.triggerType,
          status: 'unavailable',
          reason: `Cannot dispatch for ${remainingDemand} student(s) at ${stop.stopName}: ${missingParts.join(' and ')}. Recommend a later trip or operational intervention.`
        });
        break;
      }

      // Select smallest suitable bus that fits remainingDemand; if none fits all, pick largest available to split
      let busIndex = freeBuses.findIndex((b) => b.remainingCapacity >= remainingDemand);
      let isSplitTrip = false;

      if (busIndex === -1) {
        busIndex = freeBuses.length - 1; // largest available bus
        isSplitTrip = true;
      }

      const selectedBus = freeBuses.splice(busIndex, 1)[0];
      const selectedDriver = freeDrivers.shift();

      const assignedCount = Math.min(remainingDemand, selectedBus.remainingCapacity);
      remainingDemand -= assignedCount;
      splitIndex += 1;

      const splitNote =
        isSplitTrip || splitIndex > 1
          ? ` Split assignment #${splitIndex}: carrying ${assignedCount} within legal capacity (${selectedBus.remainingCapacity} seats)${remainingDemand > 0 ? `, ${remainingDemand} remaining for next bus/trip` : ''}.`
          : '';

      recommendations.push({
        stopId: stop.stopId,
        stopName: stop.stopName,
        busId: selectedBus.id,
        busNumber: selectedBus.bus_number,
        busCapacity: selectedBus.capacity,
        remainingLegalCapacity: selectedBus.remainingCapacity,
        driverId: selectedDriver.id,
        driverName: selectedDriver.name,
        assignedCount,
        overflowRemaining: remainingDemand,
        isSplitTrip: isSplitTrip || splitIndex > 1,
        triggerType: stop.triggerType,
        requiresApproval: true,
        reason: `${stop.reason}${splitNote}`
      });
    }
  }

  return {
    evaluatedAt: new Date(now).toISOString(),
    operatingMode: peakWindow ? peakWindow.name : 'normal',
    peakWindowLabel: peakWindow ? peakWindow.label : 'Normal Operations',
    effectiveThreshold,
    maxWaitMinutes: config.maxWaitMinutes,
    batchingPeriodMinutes: config.batchingPeriodMinutes,
    stopEvaluations,
    recommendations,
    unavailabilityAlerts,
    availableResources: {
      busesCount: freeBuses.length,
      driversCount: freeDrivers.length
    }
  };
}

module.exports = {
  evaluateDispatch
};
