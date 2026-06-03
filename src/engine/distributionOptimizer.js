/**
 * distributionOptimizer.js — Layer 3: Batch Management & FEFO
 *
 * SmartPreserve-NG Digital Twin Simulation
 * Manages product batches across all 8 zones.  Each batch tracks:
 *   - arrival date, base shelf life, remaining shelf life
 *   - a composite shelfLifeScore (0–100) that degrades with exposure
 *   - FEFO (First Expired, First Out) dispatch ranking
 */

// ─── Product value table (Nigerian Naira) ───────────────────────────────────

export const PRODUCT_VALUES = {
  'Kilishi/Suya':         { unit: 'kg',     priceNaira: 8000 },
  'Canned Tomato Paste':  { unit: 'can',    priceNaira: 500 },
  'Bottled Palm Oil':     { unit: 'bottle', priceNaira: 2500 },
  'Garri':                { unit: 'bag',    priceNaira: 1200 },
  'Powdered Milk':        { unit: 'tin',    priceNaira: 4500 },
  'Bottled Groundnut Oil':{ unit: 'bottle', priceNaira: 3000 },
  'Chin-Chin/Biscuits':   { unit: 'pack',   priceNaira: 1500 },
  'Frozen Catfish/Fish':  { unit: 'kg',     priceNaira: 6000 },
};

/** Base shelf life in days, per product. */
const BASE_SHELF_LIFE = {
  'Kilishi/Suya':         120,
  'Canned Tomato Paste':  365,
  'Bottled Palm Oil':     270,
  'Garri':                180,
  'Powdered Milk':        240,
  'Bottled Groundnut Oil':300,
  'Chin-Chin/Biscuits':   90,
  'Frozen Catfish/Fish':  90,
};

/** Typical batch sizes per product. */
const BATCH_QUANTITIES = {
  'Kilishi/Suya':         { min: 20, max: 80 },
  'Canned Tomato Paste':  { min: 100, max: 500 },
  'Bottled Palm Oil':     { min: 50, max: 200 },
  'Garri':                { min: 30, max: 150 },
  'Powdered Milk':        { min: 40, max: 120 },
  'Bottled Groundnut Oil':{ min: 50, max: 200 },
  'Chin-Chin/Biscuits':   { min: 60, max: 300 },
  'Frozen Catfish/Fish':  { min: 30, max: 100 },
};

/** Exposure penalty per breach per tick (percentage points of shelfLifeScore). */
const EXPOSURE_PENALTY = {
  warning:  0.15,
  critical: 0.45,
};

// ─── Batch creation ─────────────────────────────────────────────────────────

let batchCounter = 0;

/**
 * Generate initial batches for all zones.
 *
 * @param {Array} zones – ZONES array from sensorGrid.js
 * @returns {Array} flat array of batch objects
 */
export function createBatches(zones) {
  const batches = [];
  const now = new Date();

  for (const zone of zones) {
    const numBatches = randomBetween(3, 5);

    for (let i = 0; i < numBatches; i++) {
      batchCounter += 1;
      const product = zone.product;
      const baseShelfLife = BASE_SHELF_LIFE[product] || 90;
      const qtyRange = BATCH_QUANTITIES[product] || { min: 20, max: 100 };

      // Arrival date: 1–30 days ago
      const daysAgo = randomBetween(1, 30);
      const arrivalDate = new Date(now);
      arrivalDate.setDate(arrivalDate.getDate() - daysAgo);

      // Expiry = arrival + baseShelfLife
      const expiryDate = new Date(arrivalDate);
      expiryDate.setDate(expiryDate.getDate() + baseShelfLife);

      // Remaining shelf life in days
      const remainingDays = Math.max(
        0,
        Math.ceil((expiryDate - now) / (1000 * 60 * 60 * 24))
      );

      const quantity = randomBetween(qtyRange.min, qtyRange.max);
      const pv = PRODUCT_VALUES[product] || { unit: 'unit', priceNaira: 1000 };

      batches.push({
        id: `B${String(batchCounter).padStart(4, '0')}`,
        zoneId: zone.id,
        product,
        quantity,
        unit: pv.unit,
        arrivalDate: arrivalDate.toISOString(),
        expiryDate: expiryDate.toISOString(),
        baseShelfLife,
        remainingDays,
        shelfLifeScore: parseFloat(
          ((remainingDays / baseShelfLife) * 100).toFixed(1)
        ),
        cumulativeExposure: 0,
        dispatched: false,
        flagged: false,
      });
    }
  }

  return batches;
}

// ─── Batch update (called every tick) ───────────────────────────────────────

/**
 * Update all batches:
 *  1. Recalculate remaining shelf life.
 *  2. Apply cumulative exposure penalty based on current breaches.
 *  3. Flag batches predicted to spoil within 72 hours.
 *
 * @param {Array}  batches – current batch array
 * @param {Array}  zones   – ZONES with current breaches attached
 *                           (each zone should have a `breaches` array)
 * @param {number} tick    – current simulation tick
 * @returns {Array} updated batches (same references mutated)
 */
export function updateBatches(batches, zones, tick) {
  const now = new Date();

  // Build a lookup: zoneId → breaches[]
  const breachMap = {};
  for (const z of zones) {
    breachMap[z.id] = z.breaches || [];
  }

  for (const batch of batches) {
    if (batch.dispatched) continue;

    // Recalculate remaining days
    const expiry = new Date(batch.expiryDate);
    batch.remainingDays = Math.max(
      0,
      Math.ceil((expiry - now) / (1000 * 60 * 60 * 24))
    );

    // Apply exposure penalty for any active breaches in this zone
    const breaches = breachMap[batch.zoneId] || [];
    for (const breach of breaches) {
      const penalty = EXPOSURE_PENALTY[breach.severity] || 0.1;
      batch.cumulativeExposure += penalty;
    }

    // Composite score
    const rawScore = (batch.remainingDays / batch.baseShelfLife) * 100;
    batch.shelfLifeScore = parseFloat(
      Math.max(0, rawScore - batch.cumulativeExposure).toFixed(1)
    );

    // Flag if predicted to spoil within 72 hours
    batch.flagged = batch.remainingDays <= 3 || batch.shelfLifeScore < 15;
  }

  return batches;
}

// ─── FEFO ranking ───────────────────────────────────────────────────────────

/**
 * Return batches sorted by First Expired First Out priority.
 * Non-dispatched batches only, sorted ascending by expiry date.
 *
 * @param {Array} batches
 * @returns {Array} sorted copy (does not mutate original)
 */
export function rankByFEFO(batches) {
  return batches
    .filter((b) => !b.dispatched)
    .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate));
}

// ─── 72-hour risk flagging ──────────────────────────────────────────────────

/**
 * Return batches predicted to spoil within 72 hours (3 days)
 * based on remaining shelf life and cumulative exposure.
 *
 * @param {Array} batches
 * @returns {Array} at-risk batches
 */
export function flag72HourRisk(batches) {
  return batches.filter((b) => {
    if (b.dispatched) return false;
    // Direct expiry check
    if (b.remainingDays <= 3) return true;
    // Exposure-degraded score suggests imminent spoilage
    if (b.shelfLifeScore < 15) return true;
    // Rapid exposure accumulation — project forward
    if (b.cumulativeExposure > 20 && b.shelfLifeScore < 30) return true;
    return false;
  });
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
