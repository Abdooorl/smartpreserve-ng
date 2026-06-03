/**
 * sensorGrid.js — Layer 1: Sensing Grid
 * 
 * SmartPreserve-NG Digital Twin Simulation
 * Generates realistic sensor data for 8 Nigerian processed-food warehouse zones.
 * Each tick produces temperature, humidity, light, CO₂, and packaging-integrity
 * readings with configurable Gaussian noise and power-dependent drift.
 */

// ─── Utility: Box-Muller Gaussian random ────────────────────────────────────
function gaussianRandom(mean = 0, stdDev = 1) {
  const u1 = Math.random();
  const u2 = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z * stdDev + mean;
}

/** Clamp a value to [min, max]. */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// ─── Zone definitions ───────────────────────────────────────────────────────
/**
 * Each zone describes a distinct product area in the warehouse.
 *   safeEnvelopes — the thresholds that must NOT be exceeded.
 *   baseValues    — nominal midpoint of the safe range (steady-state target).
 *   noise         — standard deviations for the Gaussian jitter per metric.
 */
export const ZONES = [
  {
    id: 'Z1',
    name: 'Kilishi / Suya Zone',
    product: 'Kilishi/Suya',
    icon: '🥩',
    safeEnvelopes: { tempMin: 20, tempMax: 30, humidityMax: 50, lightMax: 500, co2Max: 1000 },
    baseValues:    { temp: 25, humidity: 35, light: 250, co2: 600, packaging: 100 },
    noise:         { temp: 1.2, humidity: 2.0, light: 30, co2: 40 },
  },
  {
    id: 'Z2',
    name: 'Canned Tomato Paste Zone',
    product: 'Canned Tomato Paste',
    icon: '🥫',
    safeEnvelopes: { tempMin: 18, tempMax: 28, humidityMax: 65, lightMax: 300, co2Max: 800 },
    baseValues:    { temp: 23, humidity: 45, light: 150, co2: 450, packaging: 100 },
    noise:         { temp: 1.0, humidity: 2.5, light: 20, co2: 35 },
  },
  {
    id: 'Z3',
    name: 'Bottled Palm Oil Zone',
    product: 'Bottled Palm Oil',
    icon: '🫒',
    safeEnvelopes: { tempMin: 22, tempMax: 35, humidityMax: 60, lightMax: 200, co2Max: 600 },
    baseValues:    { temp: 28, humidity: 40, light: 100, co2: 350, packaging: 100 },
    noise:         { temp: 1.5, humidity: 2.0, light: 15, co2: 30 },
  },
  {
    id: 'Z4',
    name: 'Garri Zone',
    product: 'Garri',
    icon: '🌾',
    safeEnvelopes: { tempMin: 20, tempMax: 28, humidityMax: 55, lightMax: 400, co2Max: 700 },
    baseValues:    { temp: 24, humidity: 38, light: 200, co2: 400, packaging: 100 },
    noise:         { temp: 1.0, humidity: 2.2, light: 25, co2: 30 },
  },
  {
    id: 'Z5',
    name: 'Powdered Milk Zone',
    product: 'Powdered Milk',
    icon: '🥛',
    safeEnvelopes: { tempMin: 15, tempMax: 25, humidityMax: 45, lightMax: 100, co2Max: 500 },
    baseValues:    { temp: 20, humidity: 30, light: 50, co2: 300, packaging: 100 },
    noise:         { temp: 0.8, humidity: 1.5, light: 8, co2: 25 },
  },
  {
    id: 'Z6',
    name: 'Bottled Groundnut Oil Zone',
    product: 'Bottled Groundnut Oil',
    icon: '🥜',
    safeEnvelopes: { tempMin: 20, tempMax: 32, humidityMax: 60, lightMax: 200, co2Max: 600 },
    baseValues:    { temp: 26, humidity: 40, light: 100, co2: 350, packaging: 100 },
    noise:         { temp: 1.2, humidity: 2.0, light: 15, co2: 30 },
  },
  {
    id: 'Z7',
    name: 'Chin-Chin / Biscuits Zone',
    product: 'Chin-Chin/Biscuits',
    icon: '🍪',
    safeEnvelopes: { tempMin: 20, tempMax: 28, humidityMax: 50, lightMax: 300, co2Max: 800 },
    baseValues:    { temp: 24, humidity: 35, light: 150, co2: 450, packaging: 100 },
    noise:         { temp: 1.0, humidity: 2.0, light: 20, co2: 35 },
  },
  {
    id: 'Z8',
    name: 'Frozen Catfish / Fish Zone',
    product: 'Frozen Catfish/Fish',
    icon: '🐟',
    safeEnvelopes: { tempMin: -18, tempMax: -12, humidityMax: 60, lightMax: 100, co2Max: 500 },
    baseValues:    { temp: -15, humidity: 40, light: 30, co2: 250, packaging: 100 },
    noise:         { temp: 0.6, humidity: 1.5, light: 5, co2: 20 },
  },
];

// ─── Sensor reading generation ──────────────────────────────────────────────

/**
 * Probability (per tick) that a reading will spike beyond the safe envelope
 * even under normal conditions — creates realistic alarms for the UI.
 */
const BREACH_CHANCE = 0.08;

/**
 * How fast temperature drifts toward ambient when a zone loses active cooling.
 * Expressed in °C per tick.  Frozen zones drift faster because the delta to
 * ambient (~32 °C in Lagos) is larger.
 */
const DRIFT_RATE_NORMAL = 0.15;   // °C / tick for non-frozen zones
const DRIFT_RATE_FROZEN = 0.35;   // °C / tick for frozen zone (Z8)
const AMBIENT_TEMP = 32;          // typical Lagos warehouse ambient

/**
 * Generate a new sensor reading for a zone.
 *
 * @param {object}  zone            – one of the ZONES entries
 * @param {object}  currentReadings – previous tick's readings for this zone
 *                                    (null on first tick)
 * @param {boolean} hasPower        – whether the zone currently has active
 *                                    climate control
 * @returns {{ temp: number, humidity: number, light: number, co2: number, packaging: number, timestamp: string }}
 */
export function generateSensorReading(zone, currentReadings, hasPower = true) {
  const { baseValues, noise, safeEnvelopes } = zone;
  const prev = currentReadings || { ...baseValues };

  // Decide whether this tick should include a random spike (~8% chance)
  const spikeThisTick = Math.random() < BREACH_CHANCE;

  // ── Temperature ─────────────────────────────────────────────────────────
  let temp;
  if (!hasPower) {
    // No climate control → drift toward ambient
    const rate = zone.id === 'Z8' ? DRIFT_RATE_FROZEN : DRIFT_RATE_NORMAL;
    const direction = prev.temp < AMBIENT_TEMP ? 1 : -1;
    temp = prev.temp + direction * rate + gaussianRandom(0, noise.temp * 0.3);
  } else if (spikeThisTick && Math.random() < 0.5) {
    // Random spike above safe max
    temp = safeEnvelopes.tempMax + gaussianRandom(2, 1.5);
  } else {
    // Normal operation — mean-revert toward baseValue with noise
    const revert = (baseValues.temp - prev.temp) * 0.15;
    temp = prev.temp + revert + gaussianRandom(0, noise.temp);
  }
  // Hard-clamp frozen zone so it cannot go above ambient
  if (zone.id === 'Z8') {
    temp = clamp(temp, -25, AMBIENT_TEMP + 5);
  }
  temp = parseFloat(temp.toFixed(1));

  // ── Humidity ────────────────────────────────────────────────────────────
  let humidity;
  if (!hasPower) {
    // Humidity creeps upward without dehumidification
    humidity = prev.humidity + gaussianRandom(0.3, 0.5);
  } else if (spikeThisTick && Math.random() < 0.4) {
    humidity = safeEnvelopes.humidityMax + gaussianRandom(5, 3);
  } else {
    const revert = (baseValues.humidity - prev.humidity) * 0.12;
    humidity = prev.humidity + revert + gaussianRandom(0, noise.humidity);
  }
  humidity = parseFloat(clamp(humidity, 5, 99).toFixed(1));

  // ── Light ───────────────────────────────────────────────────────────────
  let light;
  if (spikeThisTick && Math.random() < 0.3) {
    light = safeEnvelopes.lightMax + gaussianRandom(50, 30);
  } else {
    const revert = (baseValues.light - prev.light) * 0.2;
    light = prev.light + revert + gaussianRandom(0, noise.light);
  }
  light = Math.max(0, Math.round(light));

  // ── CO₂ ─────────────────────────────────────────────────────────────────
  let co2;
  if (!hasPower) {
    // Ventilation fans off → CO₂ accumulates
    co2 = prev.co2 + gaussianRandom(5, 3);
  } else if (spikeThisTick && Math.random() < 0.3) {
    co2 = safeEnvelopes.co2Max + gaussianRandom(80, 40);
  } else {
    const revert = (baseValues.co2 - prev.co2) * 0.1;
    co2 = prev.co2 + revert + gaussianRandom(0, noise.co2);
  }
  co2 = Math.max(100, Math.round(co2));

  // ── Packaging integrity (%) ─────────────────────────────────────────────
  // Slow random degradation; never increases on its own.
  let packaging = prev.packaging - Math.abs(gaussianRandom(0, 0.05));
  if (spikeThisTick && Math.random() < 0.15) {
    packaging -= gaussianRandom(3, 1.5);
  }
  packaging = parseFloat(clamp(packaging, 0, 100).toFixed(1));

  return {
    temp,
    humidity,
    light,
    co2,
    packaging,
    timestamp: new Date().toISOString(),
  };
}

// ─── Breach detection ───────────────────────────────────────────────────────

/**
 * Compare current readings against a zone's safe envelopes.
 *
 * @param {object} zone     – ZONES entry
 * @param {object} readings – { temp, humidity, light, co2, packaging }
 * @returns {Array<{ metric: string, value: number, threshold: number, severity: 'warning'|'critical' }>}
 */
export function checkBreaches(zone, readings) {
  const { safeEnvelopes } = zone;
  const breaches = [];

  // Temperature too high
  if (readings.temp > safeEnvelopes.tempMax) {
    const over = readings.temp - safeEnvelopes.tempMax;
    breaches.push({
      metric: 'temperature',
      value: readings.temp,
      threshold: safeEnvelopes.tempMax,
      severity: over > 5 ? 'critical' : 'warning',
    });
  }

  // Temperature too low (mainly relevant for non-frozen zones)
  if (readings.temp < safeEnvelopes.tempMin) {
    const under = safeEnvelopes.tempMin - readings.temp;
    breaches.push({
      metric: 'temperature_low',
      value: readings.temp,
      threshold: safeEnvelopes.tempMin,
      severity: under > 5 ? 'critical' : 'warning',
    });
  }

  // Humidity too high
  if (readings.humidity > safeEnvelopes.humidityMax) {
    const over = readings.humidity - safeEnvelopes.humidityMax;
    breaches.push({
      metric: 'humidity',
      value: readings.humidity,
      threshold: safeEnvelopes.humidityMax,
      severity: over > 10 ? 'critical' : 'warning',
    });
  }

  // Light too high
  if (readings.light > safeEnvelopes.lightMax) {
    breaches.push({
      metric: 'light',
      value: readings.light,
      threshold: safeEnvelopes.lightMax,
      severity: 'warning',
    });
  }

  // CO₂ too high
  if (readings.co2 > safeEnvelopes.co2Max) {
    const over = readings.co2 - safeEnvelopes.co2Max;
    breaches.push({
      metric: 'co2',
      value: readings.co2,
      threshold: safeEnvelopes.co2Max,
      severity: over > 150 ? 'critical' : 'warning',
    });
  }

  // Packaging integrity compromised
  if (readings.packaging < 85) {
    breaches.push({
      metric: 'packaging',
      value: readings.packaging,
      threshold: 85,
      severity: readings.packaging < 60 ? 'critical' : 'warning',
    });
  }

  return breaches;
}
