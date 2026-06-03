/**
 * simulationEngine.js — Layer 6: Master Coordinator
 *
 * SmartPreserve-NG Digital Twin Simulation
 * Orchestrates every other engine module into a unified tick loop.
 *
 * One tick ≈ 3 seconds of real time (configurable).
 *
 * Tick pipeline:
 *   1. Update power system (outages, depletion, failover)
 *   2. Generate sensor readings per zone (affected by power state)
 *   3. Detect breaches
 *   4. Update batch shelf-life scores & exposure penalties
 *   5. Generate alerts for detected problems
 *   6. Auto-generate prescriptive solutions for each new alert
 *   7. Return the complete new state
 */

import { ZONES, generateSensorReading, checkBreaches } from './sensorGrid.js';
import {
  createPowerState,
  updatePowerState,
  triggerGridFailure,
  restoreGrid,
  getZonePowerStatus,
  getZonePCMStatus,
  POWER_TIERS,
} from './powerSystem.js';
import {
  createBatches,
  updateBatches,
  rankByFEFO,
  flag72HourRisk,
  PRODUCT_VALUES,
} from './distributionOptimizer.js';
import {
  calculateZoneLoss,
  calculateTotalLoss,
  projectLossOverTime,
} from './spoilageEstimator.js';
import { getSolutions, breachToProblemType } from './solutionEngine.js';

// ─── Constants ──────────────────────────────────────────────────────────────

const TICK_INTERVAL_SECONDS = 3; // real-world seconds each tick represents
const HISTORY_LIMIT = 200;       // max sensor-history entries per zone
const ALERTS_LIMIT = 500;        // max stored alerts before oldest are pruned

let alertCounter = 0;

function nextAlertId() {
  alertCounter += 1;
  return `ALT-${String(alertCounter).padStart(6, '0')}`;
}

// ─── State factory ──────────────────────────────────────────────────────────

/**
 * Create the full initial simulation state.
 *
 * @returns {object} complete state object
 */
export function createSimulationState() {
  const zones = ZONES.map((z) => ({
    ...z,
    readings: { ...z.baseValues, timestamp: new Date().toISOString() },
    history: [],
    breaches: [],
  }));

  const power = createPowerState();
  const batches = createBatches(zones);

  return {
    tick: 0,
    clock: {
      elapsed: 0,              // cumulative seconds
      startTime: new Date().toISOString(),
    },
    zones,
    power,
    batches,
    alerts: [],
    activeSolutions: [],
    totalMoneySpent: 0,
    fefoRanking: rankByFEFO(batches),
    riskBatches: flag72HourRisk(batches),
    financials: calculateTotalLoss(zones, batches),
    systemLogs: [{ tick: 0, time: '00:00', message: 'Simulation initialized. Grid Power Active.', type: 'SYSTEM' }],
    isRunning: false,
    isAutoPilot: true,
  };
}

// ─── Main tick function ─────────────────────────────────────────────────────

/**
 * Advance the simulation by one tick.
 *
 * @param {object} state – current simulation state
 * @returns {{ state: object, newAlerts: Array }}
 *          state  = updated state (same object, mutated for performance)
 *          newAlerts = alerts generated during THIS tick only
 */
export function tick(state) {
  state.tick += 1;
  state.clock.elapsed += TICK_INTERVAL_SECONDS;

  const newAlerts = [];

  // ── 1. Power system update ──────────────────────────────────────────────
  const prevTier = state.power.currentTier;
  updatePowerState(state.power, state.tick);

  // Alert on tier change
  if (state.power.currentTier !== prevTier) {
    const tierInfo = POWER_TIERS[state.power.currentTier];
    const alert = createAlert(
      state.tick,
      'POWER_TIER_CHANGE',
      state.power.currentTier === 'A' ? 'info' : 'warning',
      null,
      `Power switched to ${tierInfo.label}: ${tierInfo.description}`
    );
    newAlerts.push(alert);
  }

  // ── 2 & 3. Sensor readings + breach detection ──────────────────────────
  for (const zone of state.zones) {
    const hasPower = getZonePowerStatus(state.power, zone.id);
    const hasPCM = getZonePCMStatus(state.power, zone.id);

    // PCM slows drift for Z8 even without active power
    const effectivePower = hasPower || hasPCM;

    // Generate reading
    const newReading = generateSensorReading(
      zone,
      zone.readings,
      effectivePower
    );
    zone.readings = newReading;

    // Append to history (bounded)
    zone.history.push({ tick: state.tick, ...newReading });
    if (zone.history.length > HISTORY_LIMIT) {
      zone.history = zone.history.slice(-HISTORY_LIMIT);
    }
  }

  // ── Apply active solutions effects ────────────────────────────────────
  const solutionsToRemove = [];
  for (let i = 0; i < state.activeSolutions.length; i++) {
    const sol = state.activeSolutions[i];
    sol.ticksRemaining -= 1;
    if (sol.ticksRemaining <= 0) {
      solutionsToRemove.push(i);
      continue;
    }

    // Apply effect based on problem type
    const targetZones = sol.forZone === 'ALL' 
      ? state.zones 
      : state.zones.filter(z => z.id === sol.forZone);

    for (const z of targetZones) {
      const effFactor = (sol.effectiveness / 100);
      switch (sol.forProblem) {
        case 'TEMPERATURE_HIGH':
          z.readings.temp = Math.max(z.safeEnvelopes.tempMin, z.readings.temp - (0.5 * effFactor));
          break;
        case 'TEMPERATURE_LOW':
          z.readings.temp = Math.min(z.safeEnvelopes.tempMax, z.readings.temp + (0.5 * effFactor));
          break;
        case 'HUMIDITY_HIGH':
          z.readings.humidity = Math.max(z.safeEnvelopes.humidityMin, z.readings.humidity - (1.5 * effFactor));
          break;
        case 'CO2_HIGH':
          z.readings.co2 = Math.max(z.baseValues.co2, z.readings.co2 - (15 * effFactor));
          break;
        case 'PACKAGING_BREACH':
          z.readings.packaging = Math.min(100, z.readings.packaging + (1.0 * effFactor));
          break;
        // POWER_FAILURE solutions might restore power or change tier, handled at application
      }
      
      // Update the latest history reading
      if (z.history.length > 0) {
        Object.assign(z.history[z.history.length - 1], z.readings);
      }
    }
  }

  // Clean up expired solutions
  if (solutionsToRemove.length > 0) {
    state.activeSolutions = state.activeSolutions.filter((_, idx) => !solutionsToRemove.includes(idx));
  }

  // ── 3. Check breaches ──────────────────────────────────────────────────
  for (const zone of state.zones) {
    const hasPower = getZonePowerStatus(state.power, zone.id);
    const hasPCM = getZonePCMStatus(state.power, zone.id);

    const breaches = checkBreaches(zone, zone.readings);
    zone.breaches = breaches;

    // ── 5 & 6. Generate alerts + solutions for each breach ──────────────
    for (const breach of breaches) {
      // De-duplicate: don't re-alert the same metric within 5 ticks
      const recentDup = state.alerts.find(
        (a) =>
          a.zone === zone.id &&
          a.breach === breach.metric &&
          state.tick - a.tick < 5
      );
      if (recentDup) continue;

      const problemType = breachToProblemType(breach.metric);
      const solutions = getSolutions({
        type: problemType,
        zone: zone.id,
        severity: breach.severity,
        details: { value: breach.value, threshold: breach.threshold },
      });

      const alert = createAlert(
        state.tick,
        problemType,
        breach.severity,
        zone.id,
        `${zone.name}: ${formatBreachMessage(breach)}`,
        solutions,
        breach.metric
      );
      newAlerts.push(alert);
      addLog(state, `Breach in ${zone.id}: ${breach.metric} reached ${breach.value.toFixed(1)}`, breach.severity === 'critical' ? 'CRITICAL' : 'ALERT');

      // Auto-pilot: Apply best solution immediately
      if (state.isAutoPilot && solutions.length > 0) {
        const bestSol = solutions[0];
        // Ensure not already active
        if (!state.activeSolutions.some(s => s.id === bestSol.id)) {
           // Direct apply logic (reusing triggerEvent logic)
           const durationTicks = (bestSol.implementationMinutes || 5) * 20;
           state.activeSolutions.push({
             ...bestSol,
             appliedAtTick: state.tick,
             ticksRemaining: durationTicks,
             totalTicks: durationTicks
           });
           state.totalMoneySpent += (bestSol.costNaira || 0);
           if (bestSol.forProblem === 'POWER_FAILURE') {
             if (bestSol.name.includes('Generator')) {
                state.power.currentTier = 'C';
                state.power.tiersUsed.push('C');
             } else if (bestSol.name.includes('PCM')) {
                state.power.currentTier = 'D';
                state.power.tiersUsed.push('D');
             }
           }
           newAlerts.push(createAlert(
             state.tick, 'SOLUTION_APPLIED', 'info', bestSol.forZone,
             `Auto-Pilot applied: ${bestSol.name}. Cost: ₦${bestSol.costNaira}`
           ));
           addLog(state, `Auto-Pilot applied ${bestSol.name} for ${bestSol.forZone}.`, 'SOLUTION');
        }
      }
    }

    // Power-off specific alert (once per outage)
    if (!hasPower && !hasPCM) {
      const recentPowerAlert = state.alerts.find(
        (a) =>
          a.zone === zone.id &&
          a.type === 'ZONE_UNPOWERED' &&
          state.tick - a.tick < 15
      );
      if (!recentPowerAlert) {
        const alert = createAlert(
          state.tick,
          'ZONE_UNPOWERED',
          'critical',
          zone.id,
          `${zone.name} has NO active power and NO passive cooling. Product temperature rising.`
        );
        newAlerts.push(alert);
      }
    }
  }

  // ── 4. Update batches ─────────────────────────────────────────────────
  updateBatches(state.batches, state.zones, state.tick);
  state.fefoRanking = rankByFEFO(state.batches);
  state.riskBatches = flag72HourRisk(state.batches);

  // Alert for newly flagged 72-hour risk batches
  for (const batch of state.riskBatches) {
    if (batch.flagged) {
      const recentBatchAlert = state.alerts.find(
        (a) =>
          a.type === 'BATCH_72HR_RISK' &&
          a.batchId === batch.id &&
          state.tick - a.tick < 30
      );
      if (!recentBatchAlert) {
        const alert = createAlert(
          state.tick,
          'BATCH_72HR_RISK',
          'warning',
          batch.zoneId,
          `Batch ${batch.id} (${batch.product}) predicted to spoil within 72 hours. Shelf-life score: ${batch.shelfLifeScore}%`,
          [],
          null,
          batch.id
        );
        newAlerts.push(alert);
      }
    }
  }

  // ── Financial summary ─────────────────────────────────────────────────
  state.financials = calculateTotalLoss(state.zones, state.batches);

  // ── Store new alerts ──────────────────────────────────────────────────
  state.alerts = [...state.alerts, ...newAlerts];
  if (state.alerts.length > ALERTS_LIMIT) {
    state.alerts = state.alerts.slice(-ALERTS_LIMIT);
  }

  return { state, newAlerts };
}

// ─── Manual event injection ─────────────────────────────────────────────────

/**
 * Inject a manual event into the simulation.
 *
 * @param {object} state     – current simulation state
 * @param {string} eventType – one of the supported event types
 * @param {object} params    – event-specific parameters
 * @returns {{ state: object, newAlerts: Array }}
 */
export function triggerEvent(state, eventType, params = {}) {
  const newAlerts = [];

  switch (eventType) {
    case 'APPLY_SOLUTION': {
      const { solution } = params;
      // Add to active solutions if it has an implementation time
      const durationTicks = (solution.implementationMinutes || 5) * 20; // 1 min = 20 ticks (at 3s/tick)
      
      state.activeSolutions.push({
        ...solution,
        appliedAtTick: state.tick,
        ticksRemaining: durationTicks,
        totalTicks: durationTicks
      });

      state.totalMoneySpent += (solution.costNaira || 0);

      // Handle instant power-related solutions
      if (solution.forProblem === 'POWER_FAILURE') {
        if (solution.name.includes('Generator')) {
           state.power.currentTier = 'C';
           state.power.tiersUsed.push('C');
        } else if (solution.name.includes('PCM')) {
           state.power.currentTier = 'D';
           state.power.tiersUsed.push('D');
        }
      }

      const alert = createAlert(
        state.tick,
        'SOLUTION_APPLIED',
        'info',
        solution.forZone,
        `Solution applied: ${solution.name}. Cost: ₦${solution.costNaira}`
      );
      newAlerts.push(alert);
      addLog(state, `Manual Solution applied: ${solution.name} for ${solution.forZone}.`, 'SOLUTION');
      break;
    }

    case 'TOGGLE_AUTO_PILOT': {
      state.isAutoPilot = !state.isAutoPilot;
      newAlerts.push(createAlert(
        state.tick, 'AUTO_PILOT', 'info', null,
        `Auto-Pilot is now ${state.isAutoPilot ? 'ON. System will automatically apply best solutions.' : 'OFF.'}`
      ));
      addLog(state, `Auto-Pilot turned ${state.isAutoPilot ? 'ON' : 'OFF'}.`, 'SYSTEM');
      break;
    }

    case 'POWER_FAILURE': {
      triggerGridFailure(state.power, state.tick);
      const alert = createAlert(
        state.tick,
        'POWER_FAILURE',
        'critical',
        null,
        'Manual grid failure triggered. Switching to backup power.',
        getSolutions({
          type: 'POWER_FAILURE',
          zone: 'ALL',
          severity: 'critical',
        })
      );
      newAlerts.push(alert);
      addLog(state, 'Grid Power Failure! Switching to backup.', 'POWER');
      break;
    }

    case 'POWER_RESTORE': {
      restoreGrid(state.power, state.tick);
      const alert = createAlert(
        state.tick,
        'POWER_RESTORE',
        'info',
        null,
        'Grid power restored. All zones back on mains.'
      );
      newAlerts.push(alert);
      addLog(state, 'Grid Power Restored. Normal operation.', 'POWER');
      break;
    }

    case 'HUMIDITY_SPIKE': {
      const z = state.zones.find((z) => z.id === params.zoneId);
      if (z) {
        z.readings.humidity = 95;
        addLog(state, `Manual injection: Humidity spike forced in ${z.id}.`, 'SYSTEM');
      }
      break;
    }

    case 'TEMPERATURE_RISE': {
      const z = state.zones.find((z) => z.id === params.zoneId);
      if (z) {
        z.readings.temp += 15;
        addLog(state, `Manual injection: Temperature rise forced in ${z.id}.`, 'SYSTEM');
      }
      break;
    }

    case 'PACKAGING_BREACH': {
      const z = state.zones.find((z) => z.id === params.zoneId);
      if (z) {
        z.readings.packaging = 40;
        addLog(state, `Manual injection: Packaging breach forced in ${z.id}.`, 'SYSTEM');
      }
      break;
    }

    default:
      console.warn(`[SimulationEngine] Unknown event type: ${eventType}`);
  }

  state.alerts = [...state.alerts, ...newAlerts];
  return { state, newAlerts };
}

// ─── Alert factory ──────────────────────────────────────────────────────────

/**
 * Create a structured alert object.
 */
function createAlert(
  tickNum,
  type,
  severity,
  zone,
  message,
  solutions = [],
  breach = null,
  batchId = null
) {
  return {
    id: nextAlertId(),
    tick: tickNum,
    timestamp: new Date().toISOString(),
    type,
    severity,    // 'info' | 'warning' | 'critical'
    zone,
    message,
    solutions,
    breach,
    batchId,
    acknowledged: false,
  };
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function addLog(state, message, type = 'INFO') {
  const time = formatTime(state.clock.elapsed);
  state.systemLogs.push({ tick: state.tick, time, message, type });
  if (state.systemLogs.length > 200) {
    state.systemLogs.shift();
  }
}

/**
 * Format a breach into a human-readable message.
 */
function formatBreachMessage(breach) {
  const metricLabels = {
    temperature: 'Temperature',
    temperature_low: 'Temperature (Low)',
    humidity: 'Humidity',
    light: 'Light',
    co2: 'CO₂',
    packaging: 'Packaging Integrity',
  };

  const units = {
    temperature: '°C',
    temperature_low: '°C',
    humidity: '%',
    light: ' lux',
    co2: ' ppm',
    packaging: '%',
  };

  const label = metricLabels[breach.metric] || breach.metric;
  const unit = units[breach.metric] || '';
  const direction = breach.metric === 'packaging' ? 'below' : 'above';

  return `${label} ${direction} threshold — ${breach.value}${unit} (limit: ${breach.threshold}${unit}) [${breach.severity.toUpperCase()}]`;
}

// ─── Re-exports for convenience ─────────────────────────────────────────────
// Consumers can import everything from this single entry point.

export {
  ZONES,
  POWER_TIERS,
  PRODUCT_VALUES,
  calculateZoneLoss,
  calculateTotalLoss,
  projectLossOverTime,
  getSolutions,
  rankByFEFO,
  flag72HourRisk,
  getZonePowerStatus,
};
