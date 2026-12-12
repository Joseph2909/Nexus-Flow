import { Routes, Route, Navigate } from 'react-router-dom';

import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import RuleBuilder from './pages/RuleBuilder';
import Analytics from './pages/Analytics';
import ExecutionHistory from './pages/ExecutionHistory';
import Devices from './pages/Devices';
import WorkspaceLayout from './layouts/WorkspaceLayout';

function RequireAuth() {
    return localStorage.getItem('nexusflow-token')
        ? <WorkspaceLayout />
        : <Navigate to="/login" replace />;
}

function App() {
    return (
        <Routes>

            {/* Default Route */}
            <Route
                path="/"
                element={<Navigate to="/login" replace />}
            />

            {/* Authentication Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route element={<RequireAuth />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/rule-builder" element={<RuleBuilder />} />
                <Route path="/analytics" element={<Analytics />} />
                <Route path="/executions" element={<ExecutionHistory />} />
                <Route path="/devices" element={<Devices />} />
            </Route>

            {/* Unknown Routes */}
            <Route
                path="*"
                element={<Navigate to="/login" replace />}
            />

        </Routes>
    );
}

export default App;
