/**
 * Smoke test — verifies all 6 engine modules load and integrate.
 * Run with: node --experimental-vm-modules src/engine/_smokeTest.mjs
 */

import { ZONES, generateSensorReading, checkBreaches } from './sensorGrid.js';
import { createPowerState, updatePowerState, triggerGridFailure, restoreGrid, getZonePowerStatus, POWER_TIERS } from './powerSystem.js';
import { createBatches, updateBatches, rankByFEFO, flag72HourRisk, PRODUCT_VALUES } from './distributionOptimizer.js';
import { calculateZoneLoss, calculateTotalLoss, projectLossOverTime } from './spoilageEstimator.js';
import { getSolutions, breachToProblemType } from './solutionEngine.js';
import { createSimulationState, tick, triggerEvent } from './simulationEngine.js';

console.log('=== SmartPreserve-NG Engine Smoke Test ===\n');

// 1. Zones
console.log(`✅ sensorGrid.js: ${ZONES.length} zones loaded`);
ZONES.forEach(z => console.log(`   ${z.icon} ${z.id} — ${z.product}`));

// 2. Sensor reading
const reading = generateSensorReading(ZONES[0], null, true);
console.log(`\n✅ generateSensorReading(Z1):`, JSON.stringify(reading));

// 3. Breach check
const breaches = checkBreaches(ZONES[7], { temp: -5, humidity: 70, light: 150, co2: 600, packaging: 50 });
console.log(`✅ checkBreaches(Z8, bad readings): ${breaches.length} breaches`, breaches.map(b => b.metric));

// 4. Power system
const power = createPowerState();
console.log(`\n✅ powerSystem.js: initial tier = ${power.currentTier}, battery = ${power.batterySOC}%`);
triggerGridFailure(power, 1);
console.log(`   After grid failure: tier = ${power.currentTier}, gridStable = ${power.gridStable}`);
restoreGrid(power, 2);
console.log(`   After restore: tier = ${power.currentTier}, gridStable = ${power.gridStable}`);
console.log(`   Tiers: ${Object.keys(POWER_TIERS).join(', ')}`);

// 5. Batches
const batches = createBatches(ZONES);
console.log(`\n✅ distributionOptimizer.js: ${batches.length} batches created`);
const fefo = rankByFEFO(batches);
console.log(`   FEFO top 3: ${fefo.slice(0, 3).map(b => b.id + ' (' + b.product + ')').join(', ')}`);
const risk = flag72HourRisk(batches);
console.log(`   72hr risk batches: ${risk.length}`);
console.log(`   Products: ${Object.keys(PRODUCT_VALUES).join(', ')}`);

// 6. Spoilage
const zoneLoss = calculateZoneLoss(ZONES[7], batches, { temp: -5, humidity: 70, light: 150, co2: 600, packaging: 50 });
console.log(`\n✅ spoilageEstimator.js: Z8 projected loss = ₦${zoneLoss.projectedLossNaira.toLocaleString()}`);
const totalLoss = calculateTotalLoss(ZONES.map(z => ({ ...z, readings: z.baseValues })), batches);
console.log(`   Total warehouse loss = ₦${totalLoss.totalLossNaira.toLocaleString()}`);
const projection = projectLossOverTime(ZONES[7], batches, 6);
console.log(`   6hr projection (Z8): ${projection.length} data points, final = ₦${projection[projection.length-1].projectedLossNaira.toLocaleString()}`);

// 7. Solutions
const solutions = getSolutions({ type: 'TEMPERATURE_HIGH', zone: 'Z8', severity: 'critical' });
console.log(`\n✅ solutionEngine.js: ${solutions.length} solutions for TEMPERATURE_HIGH`);
solutions.forEach(s => console.log(`   • ${s.name} — ₦${s.costNaira.toLocaleString()} (eff: ${s.effectiveness}%)`));

// 8. Master coordinator
const simState = createSimulationState();
console.log(`\n✅ simulationEngine.js: state created, tick=${simState.tick}, zones=${simState.zones.length}, batches=${simState.batches.length}`);

// Run 10 ticks
let state = simState;
let totalAlerts = 0;
for (let i = 0; i < 10; i++) {
  const result = tick(state);
  state = result.state;
  totalAlerts += result.newAlerts.length;
}
console.log(`   After 10 ticks: tick=${state.tick}, alerts=${state.alerts.length}, new alerts generated=${totalAlerts}`);
console.log(`   Power tier: ${state.power.currentTier}, battery: ${state.power.batterySOC}%`);
console.log(`   Total projected loss: ₦${state.financials.totalLossNaira.toLocaleString()}`);

// Trigger an event
const { newAlerts } = triggerEvent(state, 'POWER_FAILURE');
console.log(`   POWER_FAILURE event: ${newAlerts.length} alerts, tier now = ${state.power.currentTier}`);

console.log('\n🎉 All 6 engine modules loaded and integrated successfully!\n');
