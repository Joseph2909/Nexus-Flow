import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { getRuleExecutions } from '../services/api';

import './ExecutionHistory.css';

const formatTimestamp = (value) => {
    if (!value) {
        return 'Pending';
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Unknown time' : date.toLocaleString();
};

function ExecutionHistory() {
    const [executions, setExecutions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [socketConnected, setSocketConnected] = useState(false);
    const [ruleId, setRuleId] = useState('');
    const [deviceId, setDeviceId] = useState('');
    const [appliedFilters, setAppliedFilters] = useState({
        ruleId: '',
        deviceId: '',
    });

    useEffect(() => {
        const controller = new AbortController();
        const socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000', {
            auth: { token: localStorage.getItem('nexusflow-token') },
        });
        const requestExecutions = () => {
            getRuleExecutions({
                limit: 50,
                ruleId: appliedFilters.ruleId || undefined,
                deviceId: appliedFilters.deviceId || undefined,
                signal: controller.signal,
            })
                .then((response) => {
                    if (!controller.signal.aborted) {
                        setExecutions(response.data.data);
                        setError('');
                    }
                })
                .catch((requestError) => {
                    if (!controller.signal.aborted) {
                        setError(
                            requestError.response?.data?.message
                            || 'Unable to load rule execution history.'
                        );
                    }
                })
                .finally(() => {
                    if (!controller.signal.aborted) {
                        setLoading(false);
                    }
                });
        };

        Promise.resolve().then(requestExecutions);
        socket.on('connect', () => setSocketConnected(true));
        socket.on('disconnect', () => setSocketConnected(false));
        socket.on('connect_error', () => setSocketConnected(false));
        socket.on('rule:execution', requestExecutions);
        const refreshTimer = window.setInterval(requestExecutions, 15000);

        return () => {
            controller.abort();
            window.clearInterval(refreshTimer);
            socket.disconnect();
        };
    }, [appliedFilters]);

    const applyFilters = (event) => {
        event.preventDefault();
        setAppliedFilters({
            ruleId: ruleId.trim(),
            deviceId: deviceId.trim(),
        });
    };

    const clearFilters = () => {
        setRuleId('');
        setDeviceId('');
        setAppliedFilters({ ruleId: '', deviceId: '' });
    };

    return (
        <main className="execution-history-page">
            <header className="execution-history-header">
                <div>
                    <h1>Execution History</h1>
                    <p>Recent rule evaluations and their telemetry results.</p>
                </div>
                <span className={`execution-history-live ${socketConnected ? 'connected' : ''}`}>
                    {socketConnected ? 'Live updates connected' : 'Connecting to live updates'}
                </span>
            </header>

            <form className="execution-history-filters" onSubmit={applyFilters}>
                <label>
                    <span>Rule ID</span>
                    <input
                        type="text"
                        value={ruleId}
                        onChange={(event) => setRuleId(event.target.value)}
                        placeholder="24-character MongoDB ID"
                    />
                </label>
                <label>
                    <span>Device ID</span>
                    <input
                        type="text"
                        value={deviceId}
                        onChange={(event) => setDeviceId(event.target.value)}
                        placeholder="TURBINE-001"
                    />
                </label>
                <button type="submit">Apply filters</button>
                {(appliedFilters.ruleId || appliedFilters.deviceId) && (
                    <button type="button" className="execution-history-clear" onClick={clearFilters}>
                        Clear
                    </button>
                )}
            </form>

            {loading && (
                <p className="execution-history-message" role="status">
                    Loading execution history…
                </p>
            )}
            {!loading && error && (
                <p className="execution-history-message error" role="alert">
                    {error}
                </p>
            )}
            {!loading && !error && executions.length === 0 && (
                <p className="execution-history-message" role="status">
                    No rule executions have been recorded yet.
                </p>
            )}
            {!loading && !error && executions.length > 0 && (
                <div className="execution-history-list">
                    {executions.map((execution) => (
                        <article
                            className="execution-history-card"
                            key={execution._id}
                        >
                            <div className="execution-history-card-heading">
                                <div>
                                    <h2>{execution.ruleName}</h2>
                                    <p>
                                        Device: {execution.deviceId || 'Not specified'}
                                    </p>
                                </div>
                                <span className={`execution-status ${execution.status}`}>
                                    {execution.status}
                                </span>
                            </div>

                            <div className="execution-history-meta">
                                <span>Started: {formatTimestamp(execution.startedAt)}</span>
                                <span>Completed: {formatTimestamp(execution.completedAt)}</span>
                                <span>Telemetry: {execution.telemetryId || 'Not linked'}</span>
                            </div>

                            {execution.result?.actionResults?.length > 0 && (
                                <section className="execution-action-results" aria-label="Action delivery results">
                                    <h3>Action delivery</h3>
                                    {execution.result.actionResults.map((action) => (
                                        <div className="execution-action-result" key={action.nodeId}>
                                            <div>
                                                <strong>{action.actionType || 'Action'}</strong>
                                                <span>Node: {action.nodeId}</span>
                                            </div>
                                            <span className={`action-delivery-status ${action.status}`}>
                                                {action.status.replaceAll('_', ' ')}
                                            </span>
                                            {action.attempts > 0 && (
                                                <span>{action.attempts} attempt{action.attempts === 1 ? '' : 's'}</span>
                                            )}
                                            {action.httpStatus && <span>HTTP {action.httpStatus}</span>}
                                            {action.error && (
                                                <p className="execution-history-error">{action.error}</p>
                                            )}
                                        </div>
                                    ))}
                                </section>
                            )}

                            {execution.result && (
                                <details>
                                    <summary>Full evaluation details</summary>
                                    <pre>{JSON.stringify(execution.result, null, 2)}</pre>
                                </details>
                            )}
                            {execution.error && (
                                <p className="execution-history-error">
                                    {execution.error}
                                </p>
                            )}
                        </article>
                    ))}
                </div>
            )}
        </main>
    );
}

export default ExecutionHistory;
