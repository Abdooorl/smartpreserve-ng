import { useSimulation } from '../context/SimulationContext.jsx';

const TIERS = [
  { key: 'A', label: 'Tier A', name: 'National Grid (PHCN)', desc: 'Primary mains power', color: 'var(--tier-a)', metric: null },
  { key: 'B', label: 'Tier B', name: 'Battery Inverter', desc: 'UPS battery bank', color: 'var(--tier-b)', metric: 'batterySOC' },
  { key: 'C', label: 'Tier C', name: 'Diesel Generator', desc: 'Backup genset', color: 'var(--tier-c)', metric: 'dieselFuel' },
  { key: 'D', label: 'Tier D', name: 'PCM Passive', desc: 'Phase-change cooling', color: 'var(--tier-d)', metric: 'pcmCapacity' },
];

function CapacityBar({ value, color, label }) {
  const pct = Math.max(0, Math.min(100, value || 0));
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between',
        fontSize: '0.65rem', color: 'var(--text-muted)', marginBottom: 3,
      }}>
        <span>{label}</span>
        <span className="mono" style={{ color }}>{pct.toFixed(0)}%</span>
      </div>
      <div className="progress-bar">
        <div
          className="progress-bar-fill"
          style={{
            width: `${pct}%`,
            background: color,
            boxShadow: `0 0 8px ${color}40`,
          }}
        />
      </div>
    </div>
  );
}

export default function PowerTierDisplay() {
  const { state } = useSimulation();
  const power = state.power || {};
  const currentTier = power.currentTier || 'A';

  return (
    <div className="panel" style={{ height: '100%' }}>
      <div className="panel-header">
        <span>⚡ Power Cascade System</span>
        <span className={`badge badge-${currentTier === 'A' ? 'safe' : currentTier === 'B' ? 'safe' : currentTier === 'C' ? 'warning' : 'critical'}`}>
          ACTIVE: TIER {currentTier}
        </span>
      </div>
      <div className="tier-flow">
        {TIERS.map((tier, idx) => {
          const isActive = currentTier === tier.key;
          const isUsed = (power.tiersUsed || []).includes(tier.key);
          const isDepleted = tier.metric && (power[tier.metric] || 0) <= 0 && tier.key !== 'A';
          const statusLabel = isActive ? 'ACTIVE' : isDepleted ? 'DEPLETED' : isUsed ? 'STANDBY' : 'READY';
          const statusColor = isActive ? tier.color : isDepleted ? 'var(--text-muted)' : 'var(--text-secondary)';
          const glowClass = isActive ? `tier-glow-${tier.key.toLowerCase()}` : '';

          return (
            <div key={tier.key} style={{ display: 'flex', alignItems: 'stretch', flex: 1 }}>
              {idx > 0 && (
                <div className="tier-arrow">→</div>
              )}
              <div
                className={`tier-card ${isActive ? 'active' : ''} ${glowClass}`}
                style={{
                  borderColor: isActive ? tier.color : isDepleted ? 'var(--text-muted)' : 'var(--border-color)',
                  opacity: isDepleted ? 0.4 : 1,
                  flex: 1,
                }}
              >
                <div className="tier-label" style={{ color: isActive ? tier.color : 'var(--text-secondary)' }}>
                  {tier.key}
                </div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: isActive ? tier.color : 'var(--text-primary)', marginBottom: 2 }}>
                  {tier.name}
                </div>
                <div className="tier-desc">{tier.desc}</div>
                <div className="tier-status" style={{ color: statusColor }}>
                  {isActive && <span style={{
                    display: 'inline-block', width: 6, height: 6, borderRadius: '50%',
                    background: tier.color, marginRight: 4, animation: 'pulse 1.5s infinite',
                    boxShadow: `0 0 6px ${tier.color}`,
                  }} />}
                  {statusLabel}
                </div>

                {tier.key === 'A' && (
                  <CapacityBar
                    value={power.gridStable ? 100 : 0}
                    color={tier.color}
                    label="Grid Status"
                  />
                )}
                {tier.key === 'B' && (
                  <CapacityBar value={power.batterySOC} color={tier.color} label="Battery SOC" />
                )}
                {tier.key === 'C' && (
                  <CapacityBar value={power.dieselFuel} color={tier.color} label="Diesel Fuel" />
                )}
                {tier.key === 'D' && (
                  <CapacityBar value={power.pcmCapacity} color={tier.color} label="PCM Capacity" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
