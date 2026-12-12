const isValidEmail = (email) =>
    typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

const validateRegistration = (payload) => {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return "Registration payload must be a JSON object";
    }
    if (typeof payload.name !== "string" || payload.name.trim().length < 3) {
        return "Name must contain at least 3 characters";
    }
    if (payload.name.trim().length > 120) {
        return "Name must be 120 characters or fewer";
    }
    if (!isValidEmail(payload.email)) {
        return "A valid email address is required";
    }
    if (typeof payload.password !== "string" ||
        payload.password.length < 8 ||
        payload.password.length > 128) {
        return "Password must contain between 8 and 128 characters";
    }
    return null;
};

const validateLogin = (payload) => {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return "Login payload must be a JSON object";
    }
    if (!isValidEmail(payload.email) ||
        typeof payload.password !== "string" ||
        payload.password.length < 1 ||
        payload.password.length > 128) {
        return "Valid email and password are required";
    }
    return null;
};

module.exports = { isValidEmail, validateRegistration, validateLogin };
