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

    useEffect(() => {
        const controller = new AbortController();
        const socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000');
        const requestExecutions = () => {
            getRuleExecutions({ limit: 50, signal: controller.signal })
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
    }, []);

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

                            {execution.result && (
                                <details>
                                    <summary>Evaluation details</summary>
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
