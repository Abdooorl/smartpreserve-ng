import { useSimulation } from '../context/SimulationContext.jsx';

function getZoneRisk(zone) {
  if (!zone || !zone.readings) return 'safe';
  if (zone.breaches && zone.breaches.length > 0) {
    const hasCritical = zone.breaches.some((b) => b.severity === 'critical');
    return hasCritical ? 'critical' : 'warning';
  }
  const env = zone.safeEnvelopes || {};
  const t = zone.readings.temp;
  const h = zone.readings.humidity;
  if (t != null && (t < (env.tempMin ?? -999) || t > (env.tempMax ?? 999))) return 'critical';
  if (h != null && h > (env.humidityMax ?? 999)) return 'critical';
  return 'safe';
}

export default function ZoneMap() {
  const { state, selectedZone, dispatch, ACTIONS } = useSimulation();
  const zones = state.zones || [];

  return (
    <div className="panel">
      <div className="panel-header">
        <span>🏭 Warehouse Floor Plan</span>
        <span className="text-muted">{zones.length} zones</span>
      </div>
      <div className="panel-body">
        <div className="zone-map">
          {zones.map((zone) => {
            const risk = getZoneRisk(zone);
            const isSelected = selectedZone?.id === zone.id;
            const hasBreach = zone.breaches && zone.breaches.length > 0;
            const temp = zone.readings?.temp;

            return (
              <div
                key={zone.id}
                className={`zone-card risk-${risk} ${isSelected ? 'selected' : ''} ${hasBreach ? 'breach' : ''}`}
                style={{
                  borderColor: risk === 'critical' ? 'var(--risk-critical)'
                    : risk === 'warning' ? 'var(--risk-warning)'
                    : isSelected ? 'var(--accent-blue)'
                    : undefined,
                }}
                onClick={() => dispatch({ type: ACTIONS.SELECT_ZONE, payload: zone.id })}
              >
                <div className="zone-icon">{zone.icon || '📦'}</div>
                <div className="zone-name">{zone.id}</div>
                <div className="zone-product">{zone.product}</div>
                <div
                  className="zone-temp"
                  style={{
                    color: risk === 'critical' ? 'var(--risk-critical)'
                      : risk === 'warning' ? 'var(--risk-warning)'
                      : 'var(--risk-safe)',
                  }}
                >
                  {temp != null ? `${temp.toFixed(1)}°C` : '—'}
                </div>
                <div style={{ marginTop: 6 }}>
                  <span className={`risk-dot risk-${risk}`} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
