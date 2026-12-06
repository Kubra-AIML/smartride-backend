const { env } = require('./env');

/**
 * Configurable demo values for SmartRide rule-based dispatch & ETA.
 * These are starting prototype thresholds, not proven optimal settings.
 */
const dispatchConfig = {
  batchingPeriodMinutes: env.dispatchBatchingMinutes,
  normalDemandThreshold: env.dispatchNormalThreshold,
  peakDemandThreshold: env.dispatchPeakThreshold,
  maxWaitMinutes: env.dispatchMaxWaitMinutes,
  estimatedSpeedKmh: env.estimatedBusSpeedKmh,
  staleGpsThresholdSeconds: env.staleGpsThresholdSeconds,
  peakWindows: [
    {
      name: 'morning_peak',
      label: 'Morning Peak (8:45-10:30 AM)',
      startHour: 8,
      startMinute: 45,
      endHour: 10,
      endMinute: 30
    },
    {
      name: 'lunch_window',
      label: 'Lunch Window (1:30-2:30 PM)',
      startHour: 13,
      startMinute: 30,
      endHour: 14,
      endMinute: 30
    },
    {
      name: 'evening_peak',
      label: 'Evening Peak (4:30-5:15 PM)',
      startHour: 16,
      startMinute: 30,
      endHour: 17,
      endMinute: 15
    }
  ]
};

module.exports = dispatchConfig;
