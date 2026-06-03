/**
 * spoilageEstimator.js — Layer 4: Financial Loss Estimation
 *
 * SmartPreserve-NG Digital Twin Simulation
 * Projects spoilage losses in Nigerian Naira (₦) based on:
 *   - Current sensor conditions vs. safe envelopes
 *   - Batch shelf-life scores and cumulative exposure
 *   - Time-forward projection for "what-if" charting
 *
 * All monetary values are in ₦ (Nigerian Naira).
 */

import { PRODUCT_VALUES } from './distributionOptimizer.js';

// ─── Market prices (₦) — denormalised here for fast lookup ──────────────────

const PRICES = {
  'Kilishi/Suya':          8000,
  'Canned Tomato Paste':   500,
  'Bottled Palm Oil':      2500,
  'Garri':                 1200,
  'Powdered Milk':         4500,
  'Bottled Groundnut Oil': 3000,
  'Chin-Chin/Biscuits':    1500,
  'Frozen Catfish/Fish':   6000,
};

// ─── Spoilage probability curve ─────────────────────────────────────────────

/**
 * Estimate the probability that a batch will spoil given its current
 * shelfLifeScore.  Uses a logistic curve so that:
 *   score ≥ 80  →  ~0% spoilage risk
 *   score  ~ 50 →  ~12% risk
 *   score  ~ 20 →  ~73% risk
 *   score  ≤  5 →  ~98% risk
 *
 * @param {number} score – shelfLifeScore (0–100)
 * @returns {number} probability 0–1
 */
function spoilageProbability(score) {
  // Logistic: P = 1 / (1 + e^(k*(score - midpoint)))
  const k = 0.12;
  const midpoint = 30;
  return 1 / (1 + Math.exp(k * (score - midpoint)));
}

/**
 * Condition severity multiplier.
 * If current conditions are breaching thresholds, spoilage accelerates.
 *
 * @param {object} conditions – { temp, humidity, co2, packaging } current readings
 * @param {object} envelopes  – zone.safeEnvelopes
 * @returns {number} multiplier ≥ 1.0
 */
function conditionMultiplier(conditions, envelopes) {
  if (!conditions || !envelopes) return 1.0;

  let multiplier = 1.0;

  if (conditions.temp > envelopes.tempMax) {
    const delta = conditions.temp - envelopes.tempMax;
    multiplier += delta * 0.08; // +8% per °C over
  }
  if (conditions.temp < envelopes.tempMin) {
    const delta = envelopes.tempMin - conditions.temp;
    multiplier += delta * 0.05;
  }
  if (conditions.humidity > envelopes.humidityMax) {
    const delta = conditions.humidity - envelopes.humidityMax;
    multiplier += delta * 0.04;
  }
  if (conditions.co2 > envelopes.co2Max) {
    const delta = conditions.co2 - envelopes.co2Max;
    multiplier += delta * 0.002;
  }
  if (conditions.packaging < 85) {
    multiplier += (85 - conditions.packaging) * 0.03;
  }

  return multiplier;
}

// ─── Per-zone loss calculation ──────────────────────────────────────────────

/**
 * Calculate the projected financial loss for a single zone.
 *
 * @param {object} zone              – zone definition (from ZONES)
 * @param {Array}  batches           – batches in this zone (filtered by caller or not)
 * @param {object} currentConditions – latest sensor readings for this zone
 * @returns {{ zoneId: string, product: string, atRiskBatches: number,
 *             totalUnits: number, projectedLossNaira: number,
 *             spoilageProbabilityAvg: number }}
 */
export function calculateZoneLoss(zone, batches, currentConditions) {
  const zoneBatches = batches.filter(
    (b) => b.zoneId === zone.id && !b.dispatched
  );

  if (zoneBatches.length === 0) {
    return {
      zoneId: zone.id,
      product: zone.product,
      atRiskBatches: 0,
      totalUnits: 0,
      projectedLossNaira: 0,
      spoilageProbabilityAvg: 0,
    };
  }

  const price = PRICES[zone.product] || 1000;
  const envMult = conditionMultiplier(currentConditions, zone.safeEnvelopes);

  let totalLoss = 0;
  let totalProb = 0;
  let atRisk = 0;
  let totalUnits = 0;

  for (const batch of zoneBatches) {
    const prob = Math.min(1, spoilageProbability(batch.shelfLifeScore) * envMult);
    const batchValue = batch.quantity * price;
    totalLoss += batchValue * prob;
    totalProb += prob;
    totalUnits += batch.quantity;
    if (prob > 0.2) atRisk += 1;
  }

  return {
    zoneId: zone.id,
    product: zone.product,
    atRiskBatches: atRisk,
    totalUnits,
    projectedLossNaira: Math.round(totalLoss),
    spoilageProbabilityAvg: parseFloat(
      (totalProb / zoneBatches.length).toFixed(3)
    ),
  };
}

// ─── Total warehouse loss ───────────────────────────────────────────────────

/**
 * Calculate total projected loss across the entire warehouse.
 *
 * @param {Array} zones   – all ZONES with `.readings` attached
 * @param {Array} batches – all batches
 * @returns {{ totalLossNaira: number, zoneLosses: Array, highestRiskZone: string }}
 */
export function calculateTotalLoss(zones, batches) {
  const zoneLosses = [];
  let totalLoss = 0;
  let worstZone = null;
  let worstLoss = 0;

  for (const zone of zones) {
    const conditions = zone.readings || zone.baseValues || {};
    const zl = calculateZoneLoss(zone, batches, conditions);
    zoneLosses.push(zl);
    totalLoss += zl.projectedLossNaira;

    if (zl.projectedLossNaira > worstLoss) {
      worstLoss = zl.projectedLossNaira;
      worstZone = zone.id;
    }
  }

  return {
    totalLossNaira: Math.round(totalLoss),
    zoneLosses,
    highestRiskZone: worstZone,
  };
}

// ─── Time-forward projection ────────────────────────────────────────────────

/**
 * Project loss over a number of future hours, assuming current conditions
 * persist unchanged.  Useful for generating a chart series.
 *
 * For each future hour, the shelfLifeScore is artificially decremented to
 * simulate continued exposure, and the loss is recalculated.
 *
 * @param {object} zone    – zone definition
 * @param {Array}  batches – batches in this zone
 * @param {number} hours   – how many hours to project (default 24)
 * @returns {Array<{ hour: number, projectedLossNaira: number }>}
 */
export function projectLossOverTime(zone, batches, hours = 24) {
  const zoneBatches = batches
    .filter((b) => b.zoneId === zone.id && !b.dispatched)
    .map((b) => ({ ...b })); // shallow clone so we don't mutate originals

  const price = PRICES[zone.product] || 1000;
  const conditions = zone.readings || zone.baseValues || {};
  const envMult = conditionMultiplier(conditions, zone.safeEnvelopes);

  const projection = [];

  // Degradation rate: how much shelfLifeScore drops per projected hour
  // Under breach conditions this is higher
  const baseDegrade = 0.5;    // per hour in normal conditions
  const breachDegrade = envMult > 1.2 ? 1.5 : baseDegrade;

  for (let h = 0; h <= hours; h++) {
    let hourLoss = 0;

    for (const batch of zoneBatches) {
      const prob = Math.min(
        1,
        spoilageProbability(batch.shelfLifeScore) * envMult
      );
      hourLoss += batch.quantity * price * prob;

      // Degrade score for next iteration
      batch.shelfLifeScore = Math.max(0, batch.shelfLifeScore - breachDegrade);
    }

    projection.push({
      hour: h,
      projectedLossNaira: Math.round(hourLoss),
    });
  }

  return projection;
}
