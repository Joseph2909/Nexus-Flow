import axios from 'axios';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
    headers: {
        'Content-Type': 'application/json',
    },
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('nexusflow-token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const requestUrl = error.config?.url || '';
        if (
            error.response?.status === 401 &&
            !requestUrl.includes('/auth/login') &&
            !requestUrl.includes('/auth/register')
        ) {
            localStorage.removeItem('nexusflow-token');
            localStorage.removeItem('nexusflow-user');
            window.location.assign('/login');
        }
        return Promise.reject(error);
    }
);

export const getHealth = () => api.get('/health');
export const registerAccount = (account) => api.post('/auth/register', account);
export const loginAccount = (credentials) => api.post('/auth/login', credentials);
export const logoutAccount = () => api.post('/auth/logout');
export const getDevices = () => api.get('/devices');
export const createDevice = (device) => api.post('/devices', device);
export const updateDevice = (id, device) => api.put(`/devices/${id}`, device);
export const deleteDevice = (id) => api.delete(`/devices/${id}`);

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