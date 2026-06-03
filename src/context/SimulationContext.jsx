import { createContext, useContext, useReducer, useEffect, useCallback, useRef, useState } from 'react';
import { createSimulationState, tick, triggerEvent as engineTriggerEvent } from '../engine/simulationEngine.js';

// ── Context ──────────────────────────────────────────────────
const SimulationContext = createContext(null);

// ── Action Types ─────────────────────────────────────────────
const ACTIONS = {
  TICK: 'TICK',
  TRIGGER_EVENT: 'TRIGGER_EVENT',
  TOGGLE_SIM: 'TOGGLE_SIM',
  RESET: 'RESET',
  SELECT_ZONE: 'SELECT_ZONE',
  DISMISS_ALERT: 'DISMISS_ALERT',
  SELECT_ALERT: 'SELECT_ALERT',
};

// ── Reducer ──────────────────────────────────────────────────
function simulationReducer(state, action) {
  switch (action.type) {
    case ACTIONS.TICK: {
      const result = tick(state.simulation);
      const newAlerts = result.newAlerts || [];
      return {
        ...state,
        simulation: result.state,
        alerts: [...newAlerts, ...state.alerts].slice(0, 200),
        unreadAlerts: state.unreadAlerts + newAlerts.length,
      };
    }

    case ACTIONS.TRIGGER_EVENT: {
      const { eventType, params } = action.payload;
      const result = engineTriggerEvent(state.simulation, eventType, params);
      const newAlerts = result.newAlerts || [];
      return {
        ...state,
        simulation: result.state,
        alerts: [...newAlerts, ...state.alerts].slice(0, 200),
        unreadAlerts: state.unreadAlerts + newAlerts.length,
      };
    }

    case ACTIONS.TOGGLE_SIM:
      return {
        ...state,
        simulation: {
          ...state.simulation,
          isRunning: !state.simulation.isRunning,
        },
      };

    case ACTIONS.RESET: {
      const freshState = createSimulationState();
      return {
        ...state,
        simulation: freshState,
        alerts: [],
        unreadAlerts: 0,
        selectedZone: freshState.zones[0]?.id || null,
        selectedAlert: null,
      };
    }

    case ACTIONS.SELECT_ZONE:
      return {
        ...state,
        selectedZone: action.payload,
      };

    case ACTIONS.DISMISS_ALERT:
      return {
        ...state,
        alerts: state.alerts.filter((a) => a.id !== action.payload),
      };

    case ACTIONS.SELECT_ALERT:
      return {
        ...state,
        selectedAlert: action.payload,
        unreadAlerts: Math.max(0, state.unreadAlerts - 1),
      };

    default:
      return state;
  }
}

// ── Initial State ────────────────────────────────────────────
function createInitialState() {
  const simulation = createSimulationState();
  return {
    simulation,
    alerts: simulation.alerts || [],
    unreadAlerts: 0,
    selectedZone: simulation.zones[0]?.id || null,
    selectedAlert: null,
  };
}

// ── Provider ─────────────────────────────────────────────────
export function SimulationProvider({ children }) {
  const [state, dispatch] = useReducer(simulationReducer, null, createInitialState);
  const intervalRef = useRef(null);

  // Simulation tick loop
  useEffect(() => {
    if (state.simulation.isRunning) {
      intervalRef.current = setInterval(() => {
        dispatch({ type: ACTIONS.TICK });
      }, 3000);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [state.simulation.isRunning]);

  // Convenience trigger function
  const handleTriggerEvent = useCallback((eventType, params = {}) => {
    dispatch({
      type: ACTIONS.TRIGGER_EVENT,
      payload: { eventType, params },
    });
  }, []);

  // Get the currently selected zone object
  const selectedZone = state.simulation.zones.find((z) => z.id === state.selectedZone) || state.simulation.zones[0] || null;

  const value = {
    state: state.simulation,
    alerts: state.alerts,
    unreadAlerts: state.unreadAlerts,
    selectedZone,
    selectedAlert: state.selectedAlert,
    dispatch,
    triggerEvent: handleTriggerEvent,
    ACTIONS,
  };

  return (
    <SimulationContext.Provider value={value}>
      {children}
    </SimulationContext.Provider>
  );
}

// ── Custom Hook ──────────────────────────────────────────────
export function useSimulation() {
  const context = useContext(SimulationContext);
  if (!context) {
    throw new Error('useSimulation must be used within a SimulationProvider');
  }
  return context;
}

export default SimulationContext;
