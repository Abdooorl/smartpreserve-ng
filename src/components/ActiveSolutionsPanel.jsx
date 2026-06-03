import { useSimulation } from '../context/SimulationContext.jsx';

function formatNaira(amount) {
  if (amount == null) return '₦0';
  if (amount >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `₦${(amount / 1_000).toFixed(0)}K`;
  return `₦${Number(amount).toLocaleString()}`;
}

export default function ActiveSolutionsPanel() {
  const { state } = useSimulation();
  
  const activeSolutions = state.activeSolutions || [];
  const totalSpent = state.totalMoneySpent || 0;

  return (
    <div className="panel" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="panel-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>🛠️ Active Fixes</span>
        <span className="badge badge-info" style={{ fontFamily: 'JetBrains Mono' }}>
          TOTAL SPENT: {formatNaira(totalSpent)}
        </span>
      </div>
      
      <div className="panel-body" style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        {activeSolutions.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', paddingTop: 40 }}>
            No active fixes.<br/>
            <span style={{ fontSize: '0.8rem' }}>When a solution is applied, it will track progress here.</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {activeSolutions.map((sol) => {
              const progressPct = Math.min(100, Math.max(0, 100 - (sol.ticksRemaining / sol.totalTicks) * 100));
              
              return (
                <div key={`${sol.id}-${sol.appliedAtTick}`} className="card" style={{ padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{sol.name}</span>
                    <span className="badge badge-safe">ACTIVE</span>
                  </div>
                  
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                    Applying to: {sol.forZone === 'ALL' ? 'All Zones' : `Zone ${sol.forZone}`}
                  </div>
                  
                  <div style={{ marginBottom: 4, display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    <span>Resolution Progress</span>
                    <span className="mono">{Math.round(progressPct)}%</span>
                  </div>
                  
                  <div className="progress-bar">
                    <div 
                      className="progress-bar-fill" 
                      style={{ 
                        width: `${progressPct}%`, 
                        background: 'var(--accent-blue)',
                        boxShadow: '0 0 6px rgba(59, 130, 246, 0.4)'
                      }} 
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
