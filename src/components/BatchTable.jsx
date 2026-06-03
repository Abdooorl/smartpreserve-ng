import { useMemo } from 'react';
import { useSimulation } from '../context/SimulationContext.jsx';

// Try to import from engine — fallback to inline implementations
let rankByFEFO, flag72HourRisk;
try {
  const mod = await import('../engine/distributionOptimizer.js');
  rankByFEFO = mod.rankByFEFO;
  flag72HourRisk = mod.flag72HourRisk;
} catch {
  // Fallback: rank by shelf life score ascending (worst first), flag if score < 15
  rankByFEFO = (batches) => [...batches].sort((a, b) => (a.shelfLifeScore || 0) - (b.shelfLifeScore || 0));
  flag72HourRisk = (batches) => batches.filter((b) => (b.shelfLifeScore || 100) < 15);
}

function ShelfLifeBar({ score }) {
  const pct = Math.max(0, Math.min(100, score || 0));
  const color = pct > 70 ? 'var(--risk-safe)' : pct > 40 ? 'var(--risk-warning)' : 'var(--risk-critical)';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div className="progress-bar" style={{ width: 80, height: 5 }}>
        <div
          className="progress-bar-fill"
          style={{ width: `${pct}%`, background: color, boxShadow: `0 0 4px ${color}40` }}
        />
      </div>
      <span className="mono" style={{ fontSize: '0.72rem', color, width: 30, textAlign: 'right' }}>
        {pct}
      </span>
    </div>
  );
}

export default function BatchTable() {
  const { state } = useSimulation();
  const batches = state.batches || [];

  // Use engine pre-computed ranking if available
  const ranked = useMemo(() => {
    if (state.fefoRanking && state.fefoRanking.length > 0) return state.fefoRanking;
    return rankByFEFO(batches.filter((b) => !b.dispatched));
  }, [batches, state.fefoRanking]);

  const riskyIds = useMemo(() => {
    const risky = state.riskBatches || flag72HourRisk(batches);
    return new Set(risky.map((b) => b.id));
  }, [batches, state.riskBatches]);

  const zoneLookup = useMemo(() => {
    const map = {};
    (state.zones || []).forEach((z) => { map[z.id] = z.name || z.id; });
    return map;
  }, [state.zones]);

  return (
    <div className="table-container" style={{ height: '100%', overflow: 'auto' }}>
      <table>
        <thead>
          <tr>
            <th style={{ width: 50 }}>#</th>
            <th>Batch ID</th>
            <th>Zone</th>
            <th>Product</th>
            <th style={{ textAlign: 'right' }}>Qty</th>
            <th style={{ textAlign: 'right' }}>Days Left</th>
            <th>Shelf-Life</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {ranked.length === 0 && (
            <tr>
              <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20 }}>
                No active batches
              </td>
            </tr>
          )}
          {ranked.map((batch, idx) => {
            const isRisky = riskyIds.has(batch.id);
            const score = batch.shelfLifeScore || 0;

            return (
              <tr key={batch.id} className={isRisky ? 'row-critical' : ''}>
                <td>
                  <span className="mono" style={{
                    fontSize: '0.8rem', fontWeight: 600,
                    color: idx === 0 ? 'var(--risk-critical)' : 'var(--text-secondary)',
                  }}>
                    {idx + 1}
                  </span>
                </td>
                <td>
                  <span className="mono" style={{ fontSize: '0.78rem' }}>{batch.id}</span>
                </td>
                <td>{zoneLookup[batch.zoneId] || batch.zoneId}</td>
                <td>{batch.product}</td>
                <td style={{ textAlign: 'right' }}>
                  <span className="mono">{batch.quantity}</span>
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginLeft: 3 }}>
                    {batch.unit}
                  </span>
                </td>
                <td style={{ textAlign: 'right' }}>
                  <span className="mono" style={{
                    color: (batch.remainingDays ?? 999) <= 3 ? 'var(--risk-critical)'
                      : (batch.remainingDays ?? 999) <= 10 ? 'var(--risk-warning)'
                      : 'var(--text-primary)',
                  }}>{batch.remainingDays ?? '—'}</span>
                </td>
                <td>
                  <ShelfLifeBar score={score} />
                </td>
                <td>
                  {isRisky ? (
                    <span className="badge badge-critical">⚠ 72H RISK</span>
                  ) : score < 40 ? (
                    <span className="badge badge-warning">AT RISK</span>
                  ) : (
                    <span className="badge badge-safe">OK</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
