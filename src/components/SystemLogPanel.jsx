import { useSimulation } from '../context/SimulationContext.jsx';
import { useRef, useEffect } from 'react';

export default function SystemLogPanel() {
  const { state } = useSimulation();
  const logs = state.systemLogs || [];
  const bottomRef = useRef(null);

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs.length]);

  return (
    <div className="panel" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="panel-header">
        <span>📜 System Log</span>
        <span className="badge badge-info">{logs.length} Events</span>
      </div>
      <div className="panel-body mono" style={{ flex: 1, overflowY: 'auto', padding: 12, fontSize: '0.75rem', backgroundColor: '#0a0e17' }}>
        {logs.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>Waiting for system events...</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {logs.map((log, idx) => {
              let color = 'var(--text-primary)';
              if (log.type === 'ALERT') color = 'var(--risk-warning)';
              if (log.type === 'CRITICAL') color = 'var(--risk-critical)';
              if (log.type === 'SOLUTION') color = 'var(--risk-safe)';
              if (log.type === 'SYSTEM') color = 'var(--accent-blue)';
              if (log.type === 'POWER') color = 'var(--tier-c)';

              return (
                <div key={idx} style={{ display: 'flex', gap: 12, borderBottom: '1px solid #1a1f2e', paddingBottom: 4 }}>
                  <span style={{ color: 'var(--text-muted)', width: 65, flexShrink: 0 }}>
                    [{log.time}]
                  </span>
                  <span style={{ color }}>
                    {log.message}
                  </span>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>
    </div>
  );
}
