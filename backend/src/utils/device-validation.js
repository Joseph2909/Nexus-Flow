const DEVICE_STATUSES = new Set(["active", "inactive", "maintenance"]);
const SENSOR_FIELDS = new Set(["temperature", "vibration", "pressure"]);

const isObject = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

const validateDevice = (payload) => {
    if (!isObject(payload)) {
        return "Device payload must be a JSON object";
    }
    if (typeof payload.deviceId !== "string" || !payload.deviceId.trim()) {
        return "deviceId is required";
    }
    if (typeof payload.deviceName !== "string" || !payload.deviceName.trim()) {
        return "deviceName is required";
    }
    if (payload.deviceName.trim().length > 120) {
        return "deviceName must be 120 characters or fewer";
    }
    if (typeof payload.deviceType !== "string" || !payload.deviceType.trim()) {
        return "deviceType is required";
    }
    if (payload.deviceType.trim().length > 80) {
        return "deviceType must be 80 characters or fewer";
    }
    if (payload.status !== undefined && !DEVICE_STATUSES.has(payload.status)) {
        return "status must be active, inactive, or maintenance";
    }
    if (payload.sensors !== undefined &&
        (!Array.isArray(payload.sensors) ||
            payload.sensors.some((sensor) => !SENSOR_FIELDS.has(sensor)))) {
        return "sensors must contain supported sensor names";
    }
    if (payload.location !== undefined && !isObject(payload.location)) {
        return "location must be an object";
    }
    if (payload.location) {
        for (const key of ["building", "section"]) {
            if (payload.location[key] !== undefined &&
                typeof payload.location[key] !== "string") {
                return `location.${key} must be a string`;
            }
        }
    }
    return null;
};

module.exports = { validateDevice };
