/**
 * powerSystem.js — Layer 2: Power System
 *
 * SmartPreserve-NG Digital Twin Simulation
 * Models a 4-tier cascading power supply for the warehouse:
 *   Tier A  – National Grid (PHCN)        — powers everything
 *   Tier B  – Solar + Battery Bank         — powers everything, 4-hr capacity
 *   Tier C  – Diesel Generator             — powers Z5 & Z8 only (high-risk)
 *   Tier D  – PCM Passive Failsafe         — thermal buffer for Z8 only, 6 hrs
 *
 * Failover is automatic: A → B → C → D.
 * The tick function handles depletion and auto-switching.
 */

// ─── Tier definitions (exported for UI labels / colors) ─────────────────────

export const POWER_TIERS = {
  A: {
    id: 'A',
    label: 'National Grid (PHCN)',
    color: '#22c55e',       // green
    description: 'Full mains power — all zones active.',
  },
  B: {
    id: 'B',
    label: 'Solar / Battery Bank',
    color: '#f59e0b',       // amber
    description: 'Backup solar + battery — all zones powered. 4-hour capacity.',
  },
  C: {
    id: 'C',
    label: 'Diesel Generator',
    color: '#ef4444',       // red
    description: 'Emergency diesel — only Powdered Milk (Z5) and Frozen Fish (Z8).',
  },
  D: {
    id: 'D',
    label: 'PCM Passive Failsafe',
    color: '#6b7280',       // gray
    description: 'Phase-change material panels — thermal buffer for Frozen Fish (Z8) only. No active power.',
  },
};

// ─── Constants ──────────────────────────────────────────────────────────────

const BATTERY_MAX_TICKS   = 480;   // 4 hours × 120 ticks/hr (1 tick = 2 s × 60 = ~3 s)
const DIESEL_MAX_TICKS    = 600;   // ~5 hours of fuel
const PCM_MAX_TICKS       = 720;   // 6 hours thermal mass
const GRID_OUTAGE_MIN     = 60;    // minimum ticks between outages
const GRID_OUTAGE_MAX     = 120;   // maximum ticks between outages
const GRID_RESTORE_MIN    = 10;    // minimum outage duration
const GRID_RESTORE_MAX    = 40;    // maximum outage duration

/** Zones powered by each tier */
const TIER_ZONE_COVERAGE = {
  A: ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7', 'Z8'],
  B: ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7', 'Z8'],
  C: ['Z5', 'Z8'],
  D: ['Z8'],     // thermal buffer only — no active climate control
};

// ─── State factory ──────────────────────────────────────────────────────────

/**
 * Create the initial power state.
 * Starts on Tier A (grid) with full reserves.
 */
export function createPowerState() {
  return {
    currentTier: 'A',

    // Grid
    gridStable: true,
    nextOutageTick: randomBetween(GRID_OUTAGE_MIN, GRID_OUTAGE_MAX),
    outageStart: null,
    outageEnd: null,
    totalOutages: 0,

    // Battery (Tier B)
    batterySOC: 100,                     // state of charge (%)
    batteryTicksRemaining: BATTERY_MAX_TICKS,

    // Diesel (Tier C)
    dieselFuel: 100,                     // fuel level (%)
    dieselTicksRemaining: DIESEL_MAX_TICKS,

    // PCM (Tier D)
    pcmCapacity: 100,                    // remaining thermal capacity (%)
    pcmTicksRemaining: PCM_MAX_TICKS,

    // History for UI charting
    tierHistory: [],
  };
}

// ─── Main update loop ───────────────────────────────────────────────────────

/**
 * Advance the power system by one tick.
 * Handles random outages, depletion, and automatic failover.
 *
 * @param {object} state – current power state (mutated in place for perf)
 * @param {number} tick  – current simulation tick
 * @returns {object} updated state (same reference)
 */
export function updatePowerState(state, tick) {
  // ── Auto grid outage scheduling ─────────────────────────────────────────
  if (state.gridStable && tick >= state.nextOutageTick) {
    triggerGridFailure(state, tick);
  }

  // ── Auto grid restoration ───────────────────────────────────────────────
  if (!state.gridStable && state.outageEnd !== null && tick >= state.outageEnd) {
    restoreGrid(state, tick);
  }

  // ── Tier-specific depletion ─────────────────────────────────────────────
  switch (state.currentTier) {
    case 'A':
      // Grid is on — slowly recharge battery if below max
      if (state.batterySOC < 100) {
        state.batterySOC = Math.min(100, state.batterySOC + 0.05);
        state.batteryTicksRemaining = Math.round(
          (state.batterySOC / 100) * BATTERY_MAX_TICKS
        );
      }
      break;

    case 'B':
      // Deplete battery
      state.batteryTicksRemaining = Math.max(0, state.batteryTicksRemaining - 1);
      state.batterySOC = parseFloat(
        ((state.batteryTicksRemaining / BATTERY_MAX_TICKS) * 100).toFixed(2)
      );
      // Auto-failover to C when battery is empty
      if (state.batteryTicksRemaining <= 0) {
        state.currentTier = 'C';
      }
      break;

    case 'C':
      // Deplete diesel
      state.dieselTicksRemaining = Math.max(0, state.dieselTicksRemaining - 1);
      state.dieselFuel = parseFloat(
        ((state.dieselTicksRemaining / DIESEL_MAX_TICKS) * 100).toFixed(2)
      );
      // Auto-failover to D when diesel is empty
      if (state.dieselTicksRemaining <= 0) {
        state.currentTier = 'D';
      }
      break;

    case 'D':
      // Deplete PCM thermal capacity
      state.pcmTicksRemaining = Math.max(0, state.pcmTicksRemaining - 1);
      state.pcmCapacity = parseFloat(
        ((state.pcmTicksRemaining / PCM_MAX_TICKS) * 100).toFixed(2)
      );
      // When PCM is exhausted — total power loss, stay on D but capacity = 0
      break;

    default:
      break;
  }

  // Record history point
  state.tierHistory.push({ tick, tier: state.currentTier, batterySOC: state.batterySOC });
  // Keep history buffer bounded (last 500 points)
  if (state.tierHistory.length > 500) {
    state.tierHistory = state.tierHistory.slice(-500);
  }

  return state;
}

// ─── Manual controls ────────────────────────────────────────────────────────

/**
 * Force a grid failure.  Cascades to Tier B immediately.
 */
export function triggerGridFailure(state, tick = 0) {
  state.gridStable = false;
  state.outageStart = tick;
  state.totalOutages += 1;

  // Schedule auto-restore after random duration
  const outageDuration = randomBetween(GRID_RESTORE_MIN, GRID_RESTORE_MAX);
  state.outageEnd = tick + outageDuration;

  // Failover to B if currently on A
  if (state.currentTier === 'A') {
    state.currentTier = 'B';
  }

  return state;
}

/**
 * Restore grid power.  Jumps back to Tier A.
 */
export function restoreGrid(state, tick = 0) {
  state.gridStable = true;
  state.outageStart = null;
  state.outageEnd = null;
  state.currentTier = 'A';

  // Schedule next outage
  state.nextOutageTick = tick + randomBetween(GRID_OUTAGE_MIN, GRID_OUTAGE_MAX);

  return state;
}

// ─── Zone power query ───────────────────────────────────────────────────────

/**
 * Determine whether a given zone has active climate-control power
 * under the current tier.
 *
 * Note: Tier D (PCM) keeps Z8 thermally buffered but provides NO active power.
 * This function returns `false` for Tier D — callers should treat the zone as
 * "passively maintained" and drift temp more slowly.
 *
 * @param {object} state  – power state
 * @param {string} zoneId – e.g. 'Z1'
 * @returns {boolean}
 */
export function getZonePowerStatus(state, zoneId) {
  const tier = state.currentTier;

  // Tier D provides no ACTIVE power — only thermal inertia for Z8
  if (tier === 'D') {
    // Z8 still has passive cooling (handled by reduced drift in sensorGrid)
    // but we return false so the sensor knows no compressor is running.
    return false;
  }

  const covered = TIER_ZONE_COVERAGE[tier] || [];
  return covered.includes(zoneId);
}

/**
 * Check if a zone has PCM passive protection (Tier D only for Z8).
 */
export function getZonePCMStatus(state, zoneId) {
  return state.currentTier === 'D' && zoneId === 'Z8' && state.pcmCapacity > 0;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
