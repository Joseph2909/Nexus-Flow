import { useCallback, useEffect, useState } from 'react';
import { Activity, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
    createDevice,
    deleteDevice,
    getDevices,
    updateDevice,
} from '../services/api';
import { io } from 'socket.io-client';

import './Devices.css';

const emptyDevice = {
    deviceId: '',
    deviceName: '',
    deviceType: '',
    building: '',
    section: '',
    sensors: [],
    status: 'active',
};
const sensorOptions = ['temperature', 'vibration', 'pressure'];

function Devices() {
    const [devices, setDevices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [formError, setFormError] = useState('');
    const [saving, setSaving] = useState(false);
    const [formOpen, setFormOpen] = useState(false);
    const [editingId, setEditingId] = useState('');
    const [form, setForm] = useState(emptyDevice);

    const loadDevices = useCallback(async () => {
        try {
            const response = await getDevices();
            setDevices(response.data.data);
            setError('');
        } catch (requestError) {
            setError(
                requestError.response?.data?.message
                || 'Unable to load devices.'
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000', {
            auth: { token: localStorage.getItem('nexusflow-token') },
        });
        Promise.resolve().then(loadDevices);
        socket.on('device:changed', loadDevices);
        const refreshTimer = window.setInterval(loadDevices, 30000);
        return () => {
            window.clearInterval(refreshTimer);
            socket.disconnect();
        };
    }, [loadDevices]);

    const openCreateForm = () => {
        setEditingId('');
        setForm(emptyDevice);
        setFormError('');
        setFormOpen(true);
    };

    const openEditForm = (device) => {
        setEditingId(device._id);
        setForm({
            deviceId: device.deviceId,
            deviceName: device.deviceName,
            deviceType: device.deviceType,
            building: device.location?.building || '',
            section: device.location?.section || '',
            sensors: device.sensors || [],
            status: device.status,
        });
        setFormError('');
        setFormOpen(true);
    };

    const updateField = (event) => {
        const { name, value } = event.target;
        setForm((current) => ({ ...current, [name]: value }));
    };

    const toggleSensor = (sensor) => {
        setForm((current) => ({
            ...current,
            sensors: current.sensors.includes(sensor)
                ? current.sensors.filter((item) => item !== sensor)
                : [...current.sensors, sensor],
        }));
    };

    const submitForm = async (event) => {
        event.preventDefault();
        setSaving(true);
        setFormError('');
        const payload = {
            deviceId: form.deviceId.trim(),
            deviceName: form.deviceName.trim(),
            deviceType: form.deviceType.trim(),
            location: {
                building: form.building.trim(),
                section: form.section.trim(),
            },
            sensors: form.sensors,
            status: form.status,
        };
        try {
            if (editingId) {
                await updateDevice(editingId, payload);
            } else {
                await createDevice(payload);
            }
            setFormOpen(false);
            await loadDevices();
        } catch (requestError) {
            setFormError(
                requestError.response?.data?.message
                || 'Unable to save device.'
            );
        } finally {
            setSaving(false);
        }
    };

    const removeDevice = async (device) => {
        if (!window.confirm(`Delete device "${device.deviceName}"? Its telemetry history will be kept.`)) {
            return;
        }
        try {
            await deleteDevice(device._id);
            await loadDevices();
        } catch (requestError) {
            setError(
                requestError.response?.data?.message
                || 'Unable to delete device.'
            );
        }
    };

    return (
        <main className="devices-page">
            <header className="devices-header">
                <div>
                    <h1>Devices</h1>
                    <p>Register and manage the devices that send telemetry.</p>
                </div>
                <button type="button" className="devices-add-button" onClick={openCreateForm}>
                    <Plus size={17} /> Add device
                </button>
            </header>

            {error && <p className="devices-message error" role="alert">{error}</p>}
            {loading && <p className="devices-message" role="status">Loading devices…</p>}
            {!loading && !error && devices.length === 0 && (
                <div className="devices-message">
                    No devices registered yet. Add a device to start organizing telemetry.
                </div>
            )}

            {!loading && devices.length > 0 && (
                <div className="devices-table-wrap">
                    <table className="devices-table">
                        <thead>
                            <tr>
                                <th>Device</th>
                                <th>Type</th>
                                <th>Location</th>
                                <th>Sensors</th>
                                <th>Status</th>
                                <th><span className="visually-hidden">Actions</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {devices.map((device) => (
                                <tr key={device._id}>
                                    <td>
                                        <strong>{device.deviceName}</strong>
                                        <span>{device.deviceId}</span>
                                    </td>
                                    <td>{device.deviceType}</td>
                                    <td>
                                        {[device.location?.building, device.location?.section]
                                            .filter(Boolean).join(' · ') || '—'}
                                    </td>
                                    <td>
                                        <div className="device-sensors">
                                            {(device.sensors || []).length
                                                ? device.sensors.map((sensor) => (
                                                    <span key={sensor}>{sensor}</span>
                                                ))
                                                : '—'}
                                        </div>
                                    </td>
                                    <td>
                                        <span className={`device-status ${device.status}`}>
                                            <Activity size={13} /> {device.status}
                                        </span>
                                    </td>
                                    <td>
                                        <div className="device-row-actions">
                                            <button
                                                type="button"
                                                aria-label={`Edit ${device.deviceName}`}
                                                onClick={() => openEditForm(device)}
                                            >
                                                <Pencil size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={`Delete ${device.deviceName}`}
                                                onClick={() => removeDevice(device)}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {formOpen && (
                <div className="device-dialog-backdrop">
                    <section
                        className="device-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="device-dialog-title"
                    >
                        <header>
                            <h2 id="device-dialog-title">
                                {editingId ? 'Edit device' : 'Add device'}
                            </h2>
                            <button
                                type="button"
                                aria-label="Close dialog"
                                onClick={() => setFormOpen(false)}
                            >
                                <X size={19} />
                            </button>
                        </header>
                        <form onSubmit={submitForm}>
                            <label>
                                Device ID
                                <input name="deviceId" value={form.deviceId} onChange={updateField} required maxLength={120} />
                            </label>
                            <label>
                                Device name
                                <input name="deviceName" value={form.deviceName} onChange={updateField} required maxLength={120} />
                            </label>
                            <label>
                                Device type
                                <input name="deviceType" value={form.deviceType} onChange={updateField} required maxLength={80} />
                            </label>
                            <div className="device-location-fields">
                                <label>
                                    Building
                                    <input name="building" value={form.building} onChange={updateField} />
                                </label>
                                <label>
                                    Section
                                    <input name="section" value={form.section} onChange={updateField} />
                                </label>
                            </div>
                            <fieldset>
                                <legend>Sensors</legend>
                                {sensorOptions.map((sensor) => (
                                    <label key={sensor}>
                                        <input
                                            type="checkbox"
                                            checked={form.sensors.includes(sensor)}
                                            onChange={() => toggleSensor(sensor)}
                                        />
                                        {sensor}
                                    </label>
                                ))}
                            </fieldset>
                            <label>
                                Status
                                <select name="status" value={form.status} onChange={updateField}>
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                    <option value="maintenance">Maintenance</option>
                                </select>
                            </label>
                            {formError && <p className="devices-message error" role="alert">{formError}</p>}
                            <footer>
                                <button type="button" onClick={() => setFormOpen(false)}>Cancel</button>
                                <button type="submit" disabled={saving}>
                                    {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add device'}
                                </button>
                            </footer>
                        </form>
                    </section>
                </div>
            )}
        </main>
    );
}

export default Devices;
