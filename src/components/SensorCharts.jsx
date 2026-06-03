import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import { useSimulation } from '../context/SimulationContext.jsx';

const CHART_COLORS = {
  temp: '#ff6b6b',
  humidity: '#4ecdc4',
  light: '#ffd93d',
  co2: '#a78bfa',
};

function getThresholds(zone) {
  const env = zone?.safeEnvelopes || {};
  return {
    temp: { min: env.tempMin ?? 2, max: env.tempMax ?? 25 },
    humidity: { max: env.humidityMax ?? 70 },
    light: { max: env.lightMax ?? 500 },
    co2: { max: env.co2Max ?? 1000 },
  };
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div style={{
      background: '#1a1f2e',
      border: '1px solid #2a3040',
      borderRadius: 6,
      padding: '10px 14px',
      boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
      fontSize: '0.78rem',
    }}>
      <div style={{ color: '#64748b', marginBottom: 6, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.7rem' }}>
        Tick #{label}
      </div>
      {payload.map((entry) => (
        <div key={entry.name} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: entry.color, display: 'inline-block' }} />
          <span style={{ color: '#94a3b8' }}>{entry.name}:</span>
          <span style={{ color: '#e2e8f0', fontFamily: 'JetBrains Mono, monospace', fontWeight: 500 }}>
            {typeof entry.value === 'number' ? entry.value.toFixed(1) : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function SensorChart({ data, lines, title, thresholds }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{
        fontSize: '0.75rem',
        color: '#94a3b8',
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
        fontWeight: 600,
        marginBottom: 8,
        paddingLeft: 4,
      }}>
        {title}
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#2a3040" strokeOpacity={0.5} />
          <XAxis
            dataKey="tick"
            stroke="#2a3040"
            tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
            tickLine={false}
          />
          <YAxis
            stroke="#2a3040"
            tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono' }}
            tickLine={false}
            width={40}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: '0.72rem', color: '#94a3b8' }}
          />
          {thresholds.map((th, i) => (
            <ReferenceLine
              key={i}
              y={th.value}
              stroke={th.color || '#ff174480'}
              strokeDasharray="4 4"
              label={{
                value: th.label,
                fill: '#64748b',
                fontSize: 9,
                position: 'right',
              }}
            />
          ))}
          {lines.map((line) => (
            <Line
              key={line.key}
              type="monotone"
              dataKey={line.key}
              name={line.name}
              stroke={line.color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: line.color, stroke: '#0a0e17', strokeWidth: 2 }}
              animationDuration={500}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function SensorCharts() {
  const { selectedZone } = useSimulation();

  if (!selectedZone) {
    return null;
  }

  const history = (selectedZone.history || []).slice(-30);

  if (history.length === 0) {
    return (
      <div className="panel">
        <div className="panel-header">📈 Trend Charts</div>
        <div className="panel-body text-muted" style={{ padding: 30, textAlign: 'center' }}>
          Waiting for data…
        </div>
      </div>
    );
  }

  const th = getThresholds(selectedZone);

  return (
    <div className="panel">
      <div className="panel-header">
        <span>📈 {selectedZone.name || selectedZone.id} — Trend Analysis</span>
        <span className="text-muted" style={{ fontSize: '0.72rem' }}>{history.length} pts</span>
      </div>
      <div className="panel-body">
        <SensorChart
          data={history}
          title="Temperature & Humidity"
          lines={[
            { key: 'temp', name: 'Temp (°C)', color: CHART_COLORS.temp },
            { key: 'humidity', name: 'Humidity (%)', color: CHART_COLORS.humidity },
          ]}
          thresholds={[
            { value: th.temp.max, label: 'Max Temp', color: '#ff174460' },
            { value: th.humidity.max, label: 'Max RH', color: '#4ecdc460' },
          ]}
        />
        <SensorChart
          data={history}
          title="Light & CO₂"
          lines={[
            { key: 'light', name: 'Light (lux)', color: CHART_COLORS.light },
            { key: 'co2', name: 'CO₂ (ppm)', color: CHART_COLORS.co2 },
          ]}
          thresholds={[
            { value: th.light.max, label: 'Max Light', color: '#ffd93d60' },
            { value: th.co2.max, label: 'Max CO₂', color: '#a78bfa60' },
          ]}
        />
      </div>
    </div>
  );
}
