import { useState, useCallback } from 'react';
import { useSimulation } from '../context/SimulationContext.jsx';

const EVENTS = [
  {
    type: 'POWER_FAILURE',
    icon: '⚡',
    label: 'Power Failure',
    desc: 'Trigger national grid outage',
    btnClass: 'btn-danger',
    disabledWhen: (state) => !state.power?.gridStable,
  },
  {
    type: 'POWER_RESTORE',
    icon: '🔌',
    label: 'Restore Power',
    desc: 'Restore national grid supply',
    btnClass: 'btn-success',
    disabledWhen: (state) => state.power?.gridStable,
  },
  {
    type: 'HUMIDITY_SPIKE',
    icon: '💧',
    label: 'Humidity Spike',
    desc: 'Inject humidity surge in selected zone',
    btnClass: 'btn-warning',
    needsZone: true,
  },
  {
    type: 'TEMPERATURE_RISE',
    icon: '🌡️',
    label: 'Temperature Rise',
    desc: 'Force temperature increase in selected zone',
    btnClass: 'btn-warning',
    needsZone: true,
  },
  {
    type: 'PACKAGING_BREACH',
    icon: '📦',
    label: 'Packaging Breach',
    desc: 'Simulate packaging failure in selected zone',
    btnClass: 'btn-danger',
    needsZone: true,
  },
];

export default function EventTriggerPanel() {
  const { state, selectedZone, triggerEvent } = useSimulation();
  const [flashId, setFlashId] = useState(null);

  const handleTrigger = useCallback((event) => {
    const params = event.needsZone && selectedZone ? { zoneId: selectedZone.id } : {};
    triggerEvent(event.type, params);
    setFlashId(event.type);
    setTimeout(() => setFlashId(null), 400);
  }, [triggerEvent, selectedZone]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div className="panel-header" style={{ background: 'var(--bg-secondary)', flexShrink: 0 }}>
        <span>🎮 Event Injection</span>
        {selectedZone && (
          <span className="badge badge-info">{selectedZone.id}</span>
        )}
      </div>
      <div className="event-panel" style={{ overflowY: 'auto', flex: 1 }}>
        {EVENTS.map((event) => {
          const isDisabled = event.disabledWhen ? event.disabledWhen(state) : (event.needsZone && !selectedZone);
          const isFlashing = flashId === event.type;

          return (
            <button
              key={event.type}
              className={`event-btn ${event.btnClass} ${isFlashing ? 'btn-flash' : ''}`}
              disabled={isDisabled}
              onClick={() => handleTrigger(event)}
            >
              <span className="event-icon">{event.icon}</span>
              <div>
                <span className="event-label">{event.label}</span>
                <span className="event-desc">{event.desc}</span>
              </div>
            </button>
          );
        })}

        {!selectedZone && (
          <div style={{
            fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center',
            padding: '8px 0', borderTop: '1px solid var(--border-color)', marginTop: 4,
          }}>
            Select a zone to enable zone-specific events
          </div>
        )}
      </div>
    </div>
  );
}
