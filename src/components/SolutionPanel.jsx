import { useSimulation } from '../context/SimulationContext.jsx';

function EffectivenessBar({ value, color }) {
  return (
    <div style={{ flex: 1 }}>
      <div className="progress-bar" style={{ height: 5 }}>
        <div
          className="progress-bar-fill"
          style={{
            width: `${Math.min(100, value)}%`,
            background: color,
            boxShadow: `0 0 6px ${color}40`,
          }}
        />
      </div>
    </div>
  );
}

function formatNaira(amount) {
  if (amount == null) return '₦0';
  return `₦${Number(amount).toLocaleString()}`;
}

function getBadge(solution, isTop) {
  if (solution.recommended || isTop) return { label: 'BEST', cls: 'badge-best' };
  if (solution.effectiveness >= 70) return { label: 'GOOD', cls: 'badge-safe' };
  return { label: 'FALLBACK', cls: 'badge-warning' };
}

export default function SolutionPanel() {
  const { alerts, selectedAlert, state, triggerEvent } = useSimulation();

  const alert = alerts.find((a) => a.id === selectedAlert);
  const solutions = alert?.solutions || [];
  const activeSolutions = state.activeSolutions || [];

  const handleApply = (sol) => {
    triggerEvent('APPLY_SOLUTION', { solution: sol });
  };

  if (!alert || solutions.length === 0) {
    return (
      <div className="panel" style={{ height: '100%' }}>
        <div className="panel-header">
          <span>💡 Solutions</span>
        </div>
        <div className="panel-body" style={{ textAlign: 'center', padding: 30 }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
            {!alert
              ? 'Click an alert to see recommended solutions'
              : 'No solutions available for this alert'
            }
          </div>
        </div>
      </div>
    );
  }

  // Sort by effectiveness descending
  const sorted = [...solutions].sort((a, b) => (b.effectiveness || 0) - (a.effectiveness || 0));

  return (
    <div className="panel" style={{ height: '100%' }}>
      <div className="panel-header">
        <span>💡 Solutions for Alert</span>
        <span className={`badge badge-${alert.severity === 'critical' ? 'critical' : alert.severity === 'warning' ? 'warning' : 'info'}`}>
          {alert.severity?.toUpperCase()}
        </span>
      </div>
      <div className="panel-body" style={{ overflowY: 'auto', maxHeight: 400 }}>
        <div style={{
          fontSize: '0.78rem', color: 'var(--text-secondary)',
          marginBottom: 12, lineHeight: 1.4,
        }}>
          {alert.message}
        </div>

        {sorted.map((sol, idx) => {
          const badge = getBadge(sol, idx === 0);
          const effectColor = sol.effectiveness >= 80 ? 'var(--risk-safe)'
            : sol.effectiveness >= 50 ? 'var(--risk-warning)'
            : 'var(--risk-critical)';
          const isActive = activeSolutions.some(s => s.id === sol.id);

          return (
            <div
              key={sol.id || idx}
              className={`solution-card ${idx === 0 || sol.recommended ? 'recommended' : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                <span className="solution-name">{sol.name}</span>
                <span className={`badge ${badge.cls}`}>{badge.label}</span>
              </div>

              <div className="solution-desc">{sol.description}</div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', width: 70, flexShrink: 0 }}>
                  Effectiveness
                </span>
                <EffectivenessBar value={sol.effectiveness || 0} color={effectColor} />
                <span className="mono" style={{ fontSize: '0.75rem', color: effectColor, width: 35, textAlign: 'right' }}>
                  {sol.effectiveness || 0}%
                </span>
              </div>

              <div className="solution-meta" style={{ marginBottom: 12 }}>
                <span>
                  💰 {formatNaira(sol.costNaira)}
                </span>
                <span>
                  ⏱️ {sol.implementationMinutes || '?'} min
                </span>
              </div>

              <button 
                className={`btn ${sol.recommended ? 'btn-primary' : ''}`} 
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => handleApply(sol)}
                disabled={isActive}
              >
                {isActive ? '✓ Applied & Active' : 'Apply Solution'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
