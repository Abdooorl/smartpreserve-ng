import './index.css';
import { SimulationProvider } from './context/SimulationContext.jsx';
import Dashboard from './components/Dashboard.jsx';

export default function App() {
  return (
    <SimulationProvider>
      <Dashboard />
    </SimulationProvider>
  );
}
