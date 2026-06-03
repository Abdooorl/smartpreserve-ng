import { useSimulation } from '../context/SimulationContext.jsx';

function getMetrics(zone) {
  const env = zone?.safeEnvelopes || {};
  return [
    { key: 'temp', label: 'Temperature', unit: '°C', icon: '🌡️',
      min: env.tempMin ?? 2, max: env.tempMax ?? 25,
      warnMin: (env.tempMin ?? 2) + 2, warnMax: (env.tempMax ?? 25) - 3 },
    { key: 'humidity', label: 'Humidity', unit: '%', icon: '💧',
      min: 0, max: env.humidityMax ?? 70,
      warnMin: 0, warnMax: (env.humidityMax ?? 70) - 5 },
    { key: 'light', label: 'Light', unit: 'lux', icon: '💡',
      min: 0, max: env.lightMax ?? 500,
      warnMin: 0, warnMax: (env.lightMax ?? 500) - 50 },
    { key: 'co2', label: 'CO₂', unit: 'ppm', icon: '🫧',
      min: 0, max: env.co2Max ?? 1000,
      warnMin: 0, warnMax: (env.co2Max ?? 1000) - 100 },
    { key: 'packaging', label: 'Packaging', unit: '%', icon: '📦',
      min: 85, max: 100, warnMin: 90, warnMax: 100 },
  ];
}

function getStatus(value, metric) {
  if (value == null) return 'safe';
  // Packaging is inverted — low is bad
  if (metric.key === 'packaging') {
    if (value < 60) return 'critical';
    if (value < metric.min) return 'warning';
    return 'safe';
  }
  if (value < metric.min || value > metric.max) return 'critical';
  if (value < metric.warnMin || value > metric.warnMax) return 'warning';
  return 'safe';
}

function getTrend(history, key) {
  if (!history || history.length < 2) return '→';
  const recent = history.slice(-3);
  const first = recent[0]?.[key];
  const last = recent[recent.length - 1]?.[key];
  if (first == null || last == null) return '→';
  const diff = last - first;
  if (Math.abs(diff) < 0.3) return '→';
  return diff > 0 ? '↑' : '↓';
}

function getStatusIcon(status) {
  if (status === 'critical') return '⚠️';
  if (status === 'warning') return '⚡';
  return '✓';
}

export default function SensorPanel() {
  const { selectedZone } = useSimulation();

  if (!selectedZone) {
    return (
      <div className="panel">
        <div className="panel-header">Sensor Readings</div>
        <div className="panel-body text-muted" style={{ padding: 30, textAlign: 'center' }}>
          Select a zone to view sensor data
        </div>
      </div>
    );
  }

  const readings = selectedZone.readings || {};
  const history = selectedZone.history || [];

  return (
    <div className="panel">
      <div className="panel-header">
        <span>📊 {selectedZone.name || selectedZone.id} — Live Readings</span>
        <span className="badge badge-info">TICK #{selectedZone.history?.length || 0}</span>
      </div>
      <div className="panel-body">
        <div className="sensor-grid">
          {getMetrics(selectedZone).map((metric) => {
            const value = readings[metric.key];
            const status = getStatus(value, metric);
            const trend = getTrend(history, metric.key);
            const trendColor = trend === '↑' ? 'var(--risk-warning)'
              : trend === '↓' ? 'var(--accent-cyan)'
              : 'var(--text-muted)';

            return (
              <div key={metric.key} className="sensor-card">
                <div className="sensor-label">
                  {metric.icon} {metric.label}
                </div>
                <div
                  className="sensor-value"
                  style={{
                    color: status === 'critical' ? 'var(--risk-critical)'
                      : status === 'warning' ? 'var(--risk-warning)'
                      : 'var(--risk-safe)',
                  }}
                >
                  {value != null ? (
                    typeof value === 'number' ? value.toFixed(1) : value
                  ) : '—'}
                  <span className="sensor-unit">{metric.unit}</span>
                  <span className="sensor-trend" style={{ color: trendColor }}>{trend}</span>
                </div>
                <div className={`sensor-status risk-${status}`}>
                  {getStatusIcon(status)} {status.toUpperCase()}
                </div>
                <div className="sensor-range">
                  Safe: {metric.min}–{metric.max} {metric.unit}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
