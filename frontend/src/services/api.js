import axios from 'axios';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
    headers: {
        'Content-Type': 'application/json',
    },
});

export const getHealth = () => api.get('/health');

export const ingestTelemetry = (telemetry) =>
    api.post('/telemetry', telemetry);

export const getTelemetry = ({ deviceId, limit = 50, signal } = {}) =>
    api.get('/telemetry', {
        params: { deviceId, limit },
        signal,
    });

export const createRule = (rule) => api.post('/rules', rule);
export const getRules = () => api.get('/rules');
export const getRuleById = (id) => api.get(`/rules/${id}`);
export const updateRule = (id, rule) => api.put(`/rules/${id}`, rule);
export const deleteRule = (id) => api.delete(`/rules/${id}`);

export const getRuleExecutions = ({ limit = 50, ruleId, deviceId, signal } = {}) =>
    api.get('/executions', {
        params: { limit, ruleId, deviceId },
        signal,
    });

export const testAction = (payload) => api.post('/actions/test', payload);

export default api;