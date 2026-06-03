import { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import { useSimulation } from '../context/SimulationContext.jsx';

// Try importing engine modules with fallback
let calculateZoneLoss, calculateTotalLoss;
try {
  const mod = await import('../engine/spoilageEstimator.js');
  calculateZoneLoss = mod.calculateZoneLoss;
  calculateTotalLoss = mod.calculateTotalLoss;
} catch {
  // Fallback: estimate based on batch shelf life scores
  calculateZoneLoss = () => null;
  calculateTotalLoss = () => null;
}

function formatNaira(amount) {
  if (amount == null || isNaN(amount)) return '₦0';
  if (amount >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `₦${(amount / 1_000).toFixed(0)}K`;
  return `₦${Number(amount).toLocaleString()}`;
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const data = payload[0]?.payload;
  return (
    <div style={{
      background: '#1a1f2e', border: '1px solid #2a3040', borderRadius: 6,
      padding: '10px 14px', boxShadow: '0 4px 16px rgba(0,0,0,0.5)', fontSize: '0.78rem',
    }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{data.zone}</div>
      <div style={{ fontFamily: 'JetBrains Mono, monospace', color: data.color }}>
        {formatNaira(data.loss)}
      </div>
    </div>
  );
}

export default function SpoilageCostPanel() {
  const { state } = useSimulation();

  // Use pre-computed financials from engine if available
  const financials = state.financials;

  // Calculate costs per zone
  const zoneData = useMemo(() => {
    const zones = state.zones || [];
    const batches = state.batches || [];

    // If engine provides zoneLosses, use them
    if (financials?.zoneLosses) {
      return financials.zoneLosses.map((zl) => {
        const zone = zones.find((z) => z.id === zl.zoneId);
        const loss = zl.projectedLossNaira || 0;
        const riskLevel = loss > 100000 ? 'critical' : loss > 30000 ? 'warning' : 'safe';
        const color = riskLevel === 'critical' ? '#ff1744'
          : riskLevel === 'warning' ? '#ffab00'
          : '#00e676';
        return {
          zone: zone?.name || zl.zoneId,
          zoneId: zl.zoneId,
          loss: Math.round(loss),
          color,
          riskLevel,
        };
      }).sort((a, b) => b.loss - a.loss);
    }

    // Fallback: calculate manually
    return zones.map((zone) => {
      let loss = null;
      if (calculateZoneLoss) {
        try {
          const result = calculateZoneLoss(zone, batches, zone.readings || {});
          loss = result?.projectedLossNaira ?? null;
        } catch { /* fallback below */ }
      }

      if (loss == null) {
        const zoneBatches = batches.filter((b) => b.zoneId === zone.id && !b.dispatched);
        const avgScore = zoneBatches.length > 0
          ? zoneBatches.reduce((sum, b) => sum + (b.shelfLifeScore || 100), 0) / zoneBatches.length
          : 100;
        const riskFactor = Math.max(0, (100 - avgScore) / 100);
        const baseValue = zoneBatches.reduce((sum, b) => sum + (b.quantity || 0) * 500, 0);
        loss = baseValue * riskFactor;
      }

      const riskLevel = loss > 100000 ? 'critical' : loss > 30000 ? 'warning' : 'safe';
      const color = riskLevel === 'critical' ? '#ff1744'
        : riskLevel === 'warning' ? '#ffab00'
        : '#00e676';

      return {
        zone: zone.name || zone.id,
        zoneId: zone.id,
        loss: Math.round(loss),
        color,
        riskLevel,
      };
    }).sort((a, b) => b.loss - a.loss);
  }, [state.zones, state.batches, financials]);

  const totalLoss = useMemo(() => {
    if (financials?.totalLossNaira != null) return financials.totalLossNaira;
    return zoneData.reduce((sum, z) => sum + z.loss, 0);
  }, [financials, zoneData]);

  // Estimate solution cost as ~30% of total loss
  const solutionCost = Math.round(totalLoss * 0.3);

  return (
    <div style={{ display: 'flex', gap: 16, height: '100%', padding: 16, alignItems: 'stretch' }}>
      {/* Left: Total + comparison */}
      <div style={{ width: 220, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="cost-hero">
          <div className="cost-label">Total Projected Loss</div>
          <div className="cost-value">{formatNaira(totalLoss)}</div>
        </div>

        <div className="card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
            Cost Comparison
          </div>
          <div style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: 3 }}>
              <span style={{ color: 'var(--risk-critical)' }}>Inaction</span>
              <span className="mono" style={{ color: 'var(--risk-critical)' }}>{formatNaira(totalLoss)}</span>
            </div>
            <div className="progress-bar progress-critical">
              <div className="progress-bar-fill" style={{ width: '100%' }} />
            </div>
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: 3 }}>
              <span style={{ color: 'var(--risk-safe)' }}>Solution Cost</span>
              <span className="mono" style={{ color: 'var(--risk-safe)' }}>{formatNaira(solutionCost)}</span>
            </div>
            <div className="progress-bar progress-safe">
              <div className="progress-bar-fill" style={{ width: `${totalLoss > 0 ? Math.round((solutionCost / totalLoss) * 100) : 0}%` }} />
            </div>
          </div>
          <div style={{
            marginTop: 10, fontSize: '0.72rem', color: 'var(--risk-safe)',
            textAlign: 'center', fontWeight: 600,
          }}>
            Potential Savings: {formatNaira(totalLoss - solutionCost)}
          </div>
        </div>
      </div>

      {/* Right: Zone bar chart */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase',
          letterSpacing: '0.05em', marginBottom: 8, fontWeight: 600,
        }}>
          Loss by Zone
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={zoneData} layout="vertical" margin={{ top: 0, right: 20, bottom: 0, left: 60 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a3040" strokeOpacity={0.5} horizontal={false} />
            <XAxis
              type="number"
              stroke="#2a3040"
              tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
              tickLine={false}
              tickFormatter={(v) => formatNaira(v)}
            />
            <YAxis
              dataKey="zone"
              type="category"
              stroke="#2a3040"
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              tickLine={false}
              width={55}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(59,130,246,0.05)' }} />
            <Bar dataKey="loss" radius={[0, 4, 4, 0]} barSize={18}>
              {zoneData.map((entry, idx) => (
                <Cell key={idx} fill={entry.color} fillOpacity={0.8} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
