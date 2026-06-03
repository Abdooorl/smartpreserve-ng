import { useState, useMemo } from 'react';
import { useSimulation } from '../context/SimulationContext.jsx';
import ZoneMap from './ZoneMap.jsx';
import SensorPanel from './SensorPanel.jsx';
import SensorCharts from './SensorCharts.jsx';
import PowerTierDisplay from './PowerTierDisplay.jsx';
import AlertFeed from './AlertFeed.jsx';
import EventTriggerPanel from './EventTriggerPanel.jsx';
import SolutionPanel from './SolutionPanel.jsx';
import ActiveSolutionsPanel from './ActiveSolutionsPanel.jsx';
import SystemLogPanel from './SystemLogPanel.jsx';
import BatchTable from './BatchTable.jsx';
import SpoilageCostPanel from './SpoilageCostPanel.jsx';

function formatClock(elapsed) {
  if (!elapsed && elapsed !== 0) return '00:00';
  const totalSeconds = Math.floor(elapsed / 1000);
  const mm = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const ss = (totalSeconds % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

function getZoneRiskLevel(zone) {
  if (!zone) return 'safe';
  if (zone.breaches?.length > 0) {
    return zone.breaches.some((b) => b.severity === 'critical') ? 'critical' : 'warning';
  }
  const t = zone.readings?.temp;
  if (t != null && (t < 2 || t > 25)) return 'critical';
  if (t != null && (t < 4 || t > 22)) return 'warning';
  return 'safe';
}

// ── Zone Sidebar Item ───────────────────────────────────────
function ZoneSidebarItem({ zone, isSelected, onSelect }) {
  const risk = getZoneRiskLevel(zone);
  const temp = zone.readings?.temp;

  return (
    <div
      className={`card ${isSelected ? 'card-active' : ''}`}
      style={{
        padding: '10px 14px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        marginBottom: 2,
        borderRadius: 0,
        borderLeft: isSelected ? '3px solid var(--accent-blue)' : '3px solid transparent',
        background: isSelected ? 'var(--bg-hover)' : 'transparent',
        borderTop: 'none',
        borderRight: 'none',
        borderBottom: 'none',
      }}
      onClick={() => onSelect(zone.id)}
    >
      <span style={{ fontSize: '1.3rem' }}>{zone.icon || '📦'}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontSize: '0.78rem', fontWeight: 600,
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <span className="truncate">{zone.name || zone.id}</span>
          <span className={`risk-dot risk-${risk}`} />
        </div>
        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }} className="truncate">
          {zone.product}
        </div>
      </div>
      <div
        className="mono"
        style={{
          fontSize: '0.85rem',
          fontWeight: 500,
          color: risk === 'critical' ? 'var(--risk-critical)'
            : risk === 'warning' ? 'var(--risk-warning)'
            : 'var(--risk-safe)',
        }}
      >
        {temp != null ? `${temp.toFixed(1)}°` : '—'}
      </div>
    </div>
  );
}

// ── Bottom Tab Panels ────────────────────────────────────────
const TABS = [
  { id: 'dashboard', label: 'Map & Sensors', icon: '🗺️' },
  { id: 'batches', label: 'Batch FEFO', icon: '📦' },
  { id: 'spoilage', label: 'Spoilage Cost', icon: '💰' },
  { id: 'power', label: 'Power Tiers', icon: '⚡' },
  { id: 'solutions', label: 'Solutions', icon: '💡' },
  { id: 'active_fixes', label: 'Active Fixes', icon: '🛠️' },
];

export default function Dashboard() {
  const { state, dispatch, ACTIONS, selectedZone, alerts, triggerEvent } = useSimulation();
  const [activeTab, setActiveTab] = useState('dashboard');
  const zones = state.zones || [];
  const power = state.power || {};
  const clock = state.clock || {};
  const isRunning = state.isRunning;

  const tierBadgeClass = useMemo(() => {
    switch (power.currentTier) {
      case 'A': return 'badge-safe';
      case 'B': return 'badge-safe';
      case 'C': return 'badge-warning';
      case 'D': return 'badge-critical';
      default: return 'badge-info';
    }
  }, [power.currentTier]);

  const criticalCount = useMemo(
    () => alerts.filter((a) => a.severity === 'critical').length,
    [alerts]
  );

  return (
    <div className="dashboard">
      {/* ── Header ─────────────────────────────────────────── */}
      <header className="dashboard-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: '1.2rem' }}>🏭</span>
          <h1 style={{ fontSize: '1rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
            SmartPreserve<span style={{ color: 'var(--accent-cyan)' }}>-NG</span>
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
          {criticalCount > 0 && (
            <span className="badge badge-critical" style={{ animation: 'pulse 1.5s infinite' }}>
              {criticalCount} CRITICAL
            </span>
          )}
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 4,
          background: 'var(--bg-card)', padding: '4px 12px',
          borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)',
        }}>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            SIM
          </span>
          <span className="mono" style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--accent-cyan)', letterSpacing: '0.05em' }}>
            {formatClock(clock.elapsed)}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`btn btn-icon ${state.isAutoPilot ? 'btn-primary' : 'btn'}`}
            onClick={() => triggerEvent('TOGGLE_AUTO_PILOT')}
            title="Toggle Auto-Pilot (Auto-apply solutions)"
          >
            🤖 {state.isAutoPilot ? 'ON' : 'OFF'}
          </button>
          <button
            className={`btn btn-icon ${isRunning ? 'btn-danger' : 'btn-success'}`}
            onClick={() => dispatch({ type: ACTIONS.TOGGLE_SIM })}
            title={isRunning ? 'Pause Simulation' : 'Start Simulation'}
          >
            {isRunning ? '⏸' : '▶'}
          </button>
          <button
            className="btn btn-icon"
            onClick={() => dispatch({ type: ACTIONS.RESET })}
            title="Reset Simulation"
          >
            ↻
          </button>
        </div>

        <span className={`badge ${tierBadgeClass}`} style={{ fontSize: '0.72rem' }}>
          ⚡ TIER {power.currentTier || 'A'}
        </span>
      </header>

      {/* ── Left Sidebar: Navigation & Zones ───────────────── */}
      <nav className="dashboard-sidebar" style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '12px 14px 4px', fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>
          Navigation
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '0 8px' }}>
          {TABS.map((tab) => (
            <div
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '8px 12px',
                cursor: 'pointer',
                borderRadius: 'var(--radius-sm)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: activeTab === tab.id ? 'var(--bg-hover)' : 'transparent',
                color: activeTab === tab.id ? 'var(--accent-blue)' : 'var(--text-primary)',
                fontWeight: activeTab === tab.id ? 600 : 400,
                borderLeft: activeTab === tab.id ? '3px solid var(--accent-blue)' : '3px solid transparent',
              }}
            >
              <span>{tab.icon}</span>
              <span style={{ fontSize: '0.85rem' }}>{tab.label}</span>
            </div>
          ))}
        </div>

        <div style={{
          marginTop: 16,
          padding: '12px 14px 8px',
          fontSize: '0.7rem',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          fontWeight: 600,
          borderTop: '1px solid var(--border-color)',
        }}>
          Warehouse Zones ({zones.length})
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {zones.map((zone) => (
            <ZoneSidebarItem
              key={zone.id}
              zone={zone}
              isSelected={selectedZone?.id === zone.id}
              onSelect={(id) => {
                dispatch({ type: ACTIONS.SELECT_ZONE, payload: id });
                if (activeTab !== 'dashboard') setActiveTab('dashboard');
              }}
            />
          ))}
        </div>
      </nav>

      {/* ── Main Content ───────────────────────────────────── */}
      <main className="dashboard-main" style={{ gridRow: '2 / span 2', height: '100%' }}>
        {activeTab === 'dashboard' && (
          <>
            <ZoneMap />
            <SensorPanel />
            <SensorCharts />
          </>
        )}
        {activeTab === 'batches' && <BatchTable />}
        {activeTab === 'spoilage' && <SpoilageCostPanel />}
        {activeTab === 'power' && <PowerTierDisplay />}
        {activeTab === 'solutions' && <SolutionPanel />}
        {activeTab === 'active_fixes' && <ActiveSolutionsPanel />}
      </main>

      {/* ── Right Sidebar: Alerts + Triggers + System Log ─────────────────── */}
      <aside className="dashboard-right" style={{ gridRow: '2 / span 2', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1, overflow: 'hidden', borderBottom: '1px solid var(--border-color)' }}>
          <AlertFeed />
        </div>
        <div style={{ flexShrink: 0, borderBottom: '1px solid var(--border-color)' }}>
          <EventTriggerPanel />
        </div>
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <SystemLogPanel />
        </div>
      </aside>
    </div>
  );
}
