const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateDispatch } = require('../src/services/dispatchEngine');

const baseConfig = {
  batchingPeriodMinutes: 5,
  normalDemandThreshold: 10,
  peakDemandThreshold: 5,
  maxWaitMinutes: 10,
  peakWindows: [
    {
      name: 'morning_peak',
      label: 'Morning Peak (9:00-10:00 AM)',
      startHour: 9,
      startMinute: 0,
      endHour: 10,
      endMinute: 0
    }
  ]
};

const sampleBuses = [
  { id: 'b1', bus_number: 'BUS-01', capacity: 20, status: 'available' },
  { id: 'b2', bus_number: 'BUS-02', capacity: 25, status: 'available' },
  { id: 'b3', bus_number: 'BUS-03', capacity: 30, status: 'available' }
];

const sampleDrivers = [
  { id: 'd1', name: 'Driver A', is_available: true, isBusyOnTrip: false },
  { id: 'd2', name: 'Driver B', is_available: true, isBusyOnTrip: false }
];

// Normal time (11:00 AM local)
const normalTime = new Date(2026, 11, 6, 11, 0, 0);
// Peak time (9:30 AM local)
const peakTime = new Date(2026, 11, 6, 9, 30, 0);

test('1. One or two check-ins start batching with no unnecessary immediate dispatch', () => {
  const result = evaluateDispatch({
    stopDemands: [
      { stopId: 's1', stopName: 'Bus Stand', waitingCount: 2, oldestWaitMinutes: 2 },
      { stopId: 's2', stopName: 'Court Stop', waitingCount: 0, oldestWaitMinutes: 0 }
    ],
    buses: sampleBuses,
    drivers: sampleDrivers,
    now: normalTime,
    config: baseConfig
  });

  assert.equal(result.recommendations.length, 0);
  assert.equal(result.stopEvaluations[0].triggerType, 'batching');
  assert.equal(result.stopEvaluations[1].triggerType, 'no_demand');
});

test('2. Demand reaching threshold recommends smallest suitable bus when bus and driver are available', () => {
  const result = evaluateDispatch({
    stopDemands: [
      { stopId: 's1', stopName: 'Bus Stand', waitingCount: 10, oldestWaitMinutes: 4 },
      { stopId: 's2', stopName: 'Court Stop', waitingCount: 1, oldestWaitMinutes: 1 }
    ],
    buses: sampleBuses,
    drivers: sampleDrivers,
    now: normalTime,
    config: baseConfig
  });

  assert.equal(result.recommendations.length, 1);
  assert.equal(result.recommendations[0].stopName, 'Bus Stand');
  assert.equal(result.recommendations[0].busNumber, 'BUS-01');
  assert.equal(result.recommendations[0].assignedCount, 10);
  assert.equal(result.recommendations[0].requiresApproval, true);
  assert.match(result.recommendations[0].reason, /threshold/i);
});

test('3. Maximum wait time reached recommends dispatch even with low waiting count', () => {
  const result = evaluateDispatch({
    stopDemands: [
      { stopId: 's1', stopName: 'Bus Stand', waitingCount: 3, oldestWaitMinutes: 11 }
    ],
    buses: sampleBuses,
    drivers: sampleDrivers,
    now: normalTime,
    config: baseConfig
  });

  assert.equal(result.recommendations.length, 1);
  assert.equal(result.recommendations[0].triggerType, 'max_wait');
  assert.equal(result.recommendations[0].assignedCount, 3);
  assert.match(result.recommendations[0].reason, /maximum wait/i);
});

test('4. Demand exceeding one bus capacity splits across another bus without overbooking', () => {
  const result = evaluateDispatch({
    stopDemands: [
      { stopId: 's1', stopName: 'Bus Stand', waitingCount: 38, oldestWaitMinutes: 6 }
    ],
    buses: [
      { id: 'b1', bus_number: 'BUS-01', capacity: 20, status: 'available' },
      { id: 'b2', bus_number: 'BUS-02', capacity: 25, status: 'available' }
    ],
    drivers: sampleDrivers,
    now: normalTime,
    config: baseConfig
  });

  assert.equal(result.recommendations.length, 2);
  assert.equal(result.recommendations[0].busNumber, 'BUS-02');
  assert.equal(result.recommendations[0].assignedCount, 25);
  assert.equal(result.recommendations[1].busNumber, 'BUS-01');
  assert.equal(result.recommendations[1].assignedCount, 13);
  assert.equal(result.unavailabilityAlerts.length, 0);
});

test('5. No bus or driver available reports unavailability and does not claim dispatch', () => {
  const result = evaluateDispatch({
    stopDemands: [
      { stopId: 's1', stopName: 'Court Stop', waitingCount: 12, oldestWaitMinutes: 6 }
    ],
    buses: [{ id: 'b1', bus_number: 'BUS-01', capacity: 20, status: 'on_trip' }],
    drivers: sampleDrivers,
    now: normalTime,
    config: baseConfig
  });

  assert.equal(result.recommendations.length, 0);
  assert.equal(result.unavailabilityAlerts.length, 1);
  assert.equal(result.unavailabilityAlerts[0].status, 'unavailable');
  assert.match(result.unavailabilityAlerts[0].reason, /no available bus/i);
});

test('6. Peak-hour window lowers threshold and triggers faster dispatch', () => {
  const result = evaluateDispatch({
    stopDemands: [
      { stopId: 's2', stopName: 'Court Stop', waitingCount: 5, oldestWaitMinutes: 2 }
    ],
    buses: sampleBuses,
    drivers: sampleDrivers,
    now: peakTime,
    config: baseConfig
  });

  assert.equal(result.operatingMode, 'morning_peak');
  assert.equal(result.effectiveThreshold, 5);
  assert.equal(result.recommendations.length, 1);
  assert.equal(result.recommendations[0].triggerType, 'peak_threshold');
});
