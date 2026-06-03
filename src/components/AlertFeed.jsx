import { useRef, useEffect } from 'react';
import { useSimulation } from '../context/SimulationContext.jsx';

function formatTime(timestamp) {
  if (!timestamp) return '—';
  const d = new Date(timestamp);
  const h = d.getHours().toString().padStart(2, '0');
  const m = d.getMinutes().toString().padStart(2, '0');
  const s = d.getSeconds().toString().padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export default function AlertFeed() {
  const { alerts, dispatch, ACTIONS, selectedAlert } = useSimulation();
  const scrollRef = useRef(null);

  const displayAlerts = (alerts || []).slice(0, 50);

  // Auto-scroll to top (newest) when new alerts arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [displayAlerts.length]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
      <div className="panel-header" style={{ background: 'var(--bg-secondary)', flexShrink: 0 }}>
        <span>🔔 Alert Feed</span>
        <span style={{
          fontSize: '0.7rem', background: alerts.length > 0 ? 'var(--risk-critical)' : 'var(--border-color)',
          color: '#fff', padding: '1px 7px', borderRadius: 8, fontWeight: 600,
          fontFamily: 'JetBrains Mono, monospace',
        }}>
          {alerts.length}
        </span>
      </div>
      <div className="alert-feed" ref={scrollRef}>
        {displayAlerts.length === 0 && (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20, fontSize: '0.82rem' }}>
            No alerts yet. Start the simulation →
          </div>
        )}
        {displayAlerts.map((alert, i) => {
          const severity = alert.severity || 'info';
          const isSelected = selectedAlert === alert.id;

          return (
            <div
              key={alert.id || i}
              className={`alert-item alert-item-${severity} ${i < 3 ? 'fade-in' : ''}`}
              style={{
                background: isSelected ? 'var(--bg-hover)' : undefined,
                borderRight: isSelected ? '2px solid var(--accent-blue)' : undefined,
              }}
              onClick={() => {
                dispatch({ type: ACTIONS.SELECT_ALERT, payload: alert.id });
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="alert-timestamp mono">
                  {formatTime(alert.timestamp)} · T{alert.tick}
                </span>
                {alert.zone && (
                  <span className={`badge badge-${severity === 'critical' ? 'critical' : severity === 'warning' ? 'warning' : 'info'}`}>
                    {alert.zone}
                  </span>
                )}
              </div>
              <div className="alert-message">{alert.message}</div>
              {alert.solutions && alert.solutions.length > 0 && (
                <div style={{ fontSize: '0.68rem', color: 'var(--accent-cyan)', marginTop: 4 }}>
                  {alert.solutions.length} solution{alert.solutions.length !== 1 ? 's' : ''} available
                </div>
              )}
              {i === 0 && <div className="alert-unread" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
