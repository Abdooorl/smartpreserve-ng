/**
 * solutionEngine.js — Layer 5: Prescriptive Solutions
 *
 * SmartPreserve-NG Digital Twin Simulation
 * Given a detected problem, returns an array of ranked solution options.
 * Each solution includes cost in ₦, effectiveness, and implementation time.
 *
 * Problem types:
 *   TEMPERATURE_HIGH | TEMPERATURE_LOW | HUMIDITY_HIGH |
 *   POWER_FAILURE    | PACKAGING_BREACH | CO2_HIGH
 */

let solutionCounter = 0;

/** Generate a unique solution ID. */
function nextId() {
  solutionCounter += 1;
  return `SOL-${String(solutionCounter).padStart(5, '0')}`;
}

// ─── Solution catalogue ─────────────────────────────────────────────────────

const SOLUTION_CATALOGUE = {
  TEMPERATURE_HIGH: [
    {
      name: 'Activate Backup Cooling',
      description:
        'Switch on the standby compressor / AC unit to bring temperature back within safe range. Effective for all zone types.',
      effectiveness: 90,
      costNaira: 15000,
      costBasis: 'per hour',
      implementationMinutes: 5,
      recommended: true,
    },
    {
      name: 'Ice Pack Deployment',
      description:
        'Deploy pre-frozen gel packs around affected pallets. Quick short-term fix while root cause is addressed.',
      effectiveness: 55,
      costNaira: 5000,
      costBasis: 'one-time',
      implementationMinutes: 15,
      recommended: false,
    },
    {
      name: 'Emergency Batch Relocation',
      description:
        'Move at-risk batches to a cooler zone or external cold-chain truck. Highest cost but guarantees product safety.',
      effectiveness: 95,
      costNaira: 25000,
      costBasis: 'one-time',
      implementationMinutes: 30,
      recommended: false,
    },
  ],

  TEMPERATURE_LOW: [
    {
      name: 'Activate Zone Heater',
      description:
        'Turn on radiant or convection heater in the affected zone to raise temperature.',
      effectiveness: 85,
      costNaira: 8000,
      costBasis: 'per hour',
      implementationMinutes: 10,
      recommended: true,
    },
    {
      name: 'Insulation Blanket Deployment',
      description:
        'Wrap pallets with insulated blankets to prevent further heat loss.',
      effectiveness: 50,
      costNaira: 4000,
      costBasis: 'one-time',
      implementationMinutes: 20,
      recommended: false,
    },
  ],

  HUMIDITY_HIGH: [
    {
      name: 'Industrial Dehumidifier',
      description:
        'Activate industrial-grade dehumidifier to extract excess moisture. Most effective for enclosed zones.',
      effectiveness: 85,
      costNaira: 8000,
      costBasis: 'per hour',
      implementationMinutes: 10,
      recommended: true,
    },
    {
      name: 'Ventilation Override',
      description:
        'Open roof vents and activate exhaust fans to exchange humid air. Low cost but depends on outdoor RH.',
      effectiveness: 60,
      costNaira: 2000,
      costBasis: 'one-time',
      implementationMinutes: 5,
      recommended: false,
    },
    {
      name: 'Desiccant Deployment',
      description:
        'Place industrial desiccant bags (silica gel / calcium chloride) around affected pallets.',
      effectiveness: 45,
      costNaira: 3500,
      costBasis: 'one-time',
      implementationMinutes: 15,
      recommended: false,
    },
  ],

  POWER_FAILURE: [
    {
      name: 'Auto-Switch to Solar/Battery',
      description:
        'Engage the solar inverter and battery bank. Zero additional cost — uses pre-charged reserves.',
      effectiveness: 95,
      costNaira: 0,
      costBasis: 'free',
      implementationMinutes: 0,
      recommended: true,
    },
    {
      name: 'Start Diesel Generator',
      description:
        'Fire up the backup diesel genset. Powers critical zones (Z5 Powdered Milk, Z8 Frozen Fish).',
      effectiveness: 80,
      costNaira: 12000,
      costBasis: 'per hour',
      implementationMinutes: 3,
      recommended: false,
    },
    {
      name: 'Deploy PCM Panels',
      description:
        'Activate phase-change material panels around the frozen zone (Z8). Passive thermal buffer — no fuel needed.',
      effectiveness: 50,
      costNaira: 0,
      costBasis: 'free',
      implementationMinutes: 5,
      recommended: false,
    },
  ],

  PACKAGING_BREACH: [
    {
      name: 'Emergency Repackaging',
      description:
        'Re-seal or re-wrap compromised packaging on site. Requires packaging materials and labour.',
      effectiveness: 80,
      costNaira: 10000,
      costBasis: 'one-time',
      implementationMinutes: 45,
      recommended: true,
    },
    {
      name: 'Batch Quarantine',
      description:
        'Isolate affected batches in a separate holding area to prevent cross-contamination.',
      effectiveness: 70,
      costNaira: 2000,
      costBasis: 'one-time',
      implementationMinutes: 10,
      recommended: false,
    },
    {
      name: 'Accelerated Dispatch',
      description:
        'Fast-track the affected batches for immediate distribution before quality degrades further.',
      effectiveness: 65,
      costNaira: 5000,
      costBasis: 'one-time',
      implementationMinutes: 20,
      recommended: false,
    },
  ],

  CO2_HIGH: [
    {
      name: 'Ventilation Boost',
      description:
        'Increase air exchange rate by running all exhaust fans at maximum speed.',
      effectiveness: 75,
      costNaira: 3000,
      costBasis: 'per hour',
      implementationMinutes: 5,
      recommended: true,
    },
    {
      name: 'CO₂ Scrubber Activation',
      description:
        'Activate the chemical CO₂ scrubber system to actively remove excess carbon dioxide.',
      effectiveness: 90,
      costNaira: 7000,
      costBasis: 'per hour',
      implementationMinutes: 10,
      recommended: false,
    },
  ],
};

// ─── Main export ────────────────────────────────────────────────────────────

/**
 * Given a problem description, return an array of applicable solution options.
 *
 * @param {object} problem
 *   @param {string} problem.type      – one of the keys in SOLUTION_CATALOGUE
 *   @param {string} problem.zone      – zone ID (e.g. 'Z1')
 *   @param {string} problem.severity  – 'warning' | 'critical'
 *   @param {object} [problem.details] – optional extra data (metric value, etc.)
 * @returns {Array<{ id, name, description, effectiveness, costNaira,
 *                    costBasis, implementationMinutes, recommended }>}
 */
export function getSolutions(problem) {
  const { type, zone, severity, details } = problem;
  const templates = SOLUTION_CATALOGUE[type];

  if (!templates) {
    return [
      {
        id: nextId(),
        name: 'Manual Inspection Required',
        description: `No automated solution available for problem type "${type}". Dispatch a warehouse technician to zone ${zone} for manual assessment.`,
        effectiveness: 30,
        costNaira: 5000,
        costBasis: 'one-time',
        implementationMinutes: 60,
        recommended: true,
      },
    ];
  }

  return templates.map((tmpl) => {
    // Adjust effectiveness downward for critical severity
    let eff = tmpl.effectiveness;
    if (severity === 'critical' && !tmpl.recommended) {
      eff = Math.max(10, eff - 15);
    }

    // Adjust cost upward for critical severity (urgency premium)
    let cost = tmpl.costNaira;
    if (severity === 'critical') {
      cost = Math.round(cost * 1.25);
    }

    return {
      id: nextId(),
      name: tmpl.name,
      description: tmpl.description,
      effectiveness: eff,
      costNaira: cost,
      costBasis: tmpl.costBasis,
      implementationMinutes: tmpl.implementationMinutes,
      recommended: tmpl.recommended,
      forZone: zone,
      forProblem: type,
    };
  });
}

/**
 * Map a sensor breach metric to a problem type string.
 * Convenience helper for the simulation engine.
 *
 * @param {string} metric – breach metric from checkBreaches()
 * @returns {string} problem type key
 */
export function breachToProblemType(metric) {
  const map = {
    temperature: 'TEMPERATURE_HIGH',
    temperature_low: 'TEMPERATURE_LOW',
    humidity: 'HUMIDITY_HIGH',
    co2: 'CO2_HIGH',
    packaging: 'PACKAGING_BREACH',
    light: 'TEMPERATURE_HIGH', // light breaches grouped with temp for solutions
  };
  return map[metric] || 'TEMPERATURE_HIGH';
}
