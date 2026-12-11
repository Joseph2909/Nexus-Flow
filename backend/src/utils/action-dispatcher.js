const buildPayload = (rule, telemetry, action) => ({
    ruleId: rule._id?.toString(),
    ruleName: rule.name,
    telemetryId: telemetry.id?.toString(),
    deviceId: telemetry.deviceId,
    telemetry,
    actionNodeId: action.nodeId,
    actionType: action.actionType,
    message: action.config?.message || `${rule.name} matched telemetry from ${telemetry.deviceId}`
});

const sleep = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds));

const recentDeliveries = new Map();
const MAX_COOLDOWN_ENTRIES = 10000;

const actionCooldownKey = (rule, telemetry, action) =>
    [
        rule._id?.toString() || rule.name,
        telemetry.deviceId,
        action.nodeId,
        action.actionType
    ].join(":");

const isActionSuppressed = (rule, telemetry, action, now = Date.now()) => {
    const cooldownSeconds = Number.isInteger(action.config?.cooldownSeconds)
        ? action.config.cooldownSeconds
        : 0;
    if (cooldownSeconds <= 0) {
        return false;
    }

    const key = actionCooldownKey(rule, telemetry, action);
    return (recentDeliveries.get(key) || 0) > now;
};

const clearActionCooldowns = () => recentDeliveries.clear();

const reserveActionCooldown = (rule, telemetry, action, now = Date.now()) => {
    const cooldownSeconds = Number.isInteger(action.config?.cooldownSeconds)
        ? action.config.cooldownSeconds
        : 0;
    if (cooldownSeconds <= 0) {
        return { suppressed: false, key: null };
    }

    const key = actionCooldownKey(rule, telemetry, action);
    if ((recentDeliveries.get(key) || 0) > now) {
        return { suppressed: true, key };
    }

    recentDeliveries.delete(key);
    if (recentDeliveries.size >= MAX_COOLDOWN_ENTRIES) {
        for (const [entryKey, expiresAt] of recentDeliveries) {
            if (expiresAt <= now) {
                recentDeliveries.delete(entryKey);
            }
        }
        if (recentDeliveries.size >= MAX_COOLDOWN_ENTRIES) {
            const oldestKey = recentDeliveries.keys().next().value;
            if (oldestKey !== undefined) {
                recentDeliveries.delete(oldestKey);
            }
        }
    }

    recentDeliveries.set(key, now + cooldownSeconds * 1000);
    return { suppressed: false, key };
};

const releaseActionCooldown = (rule, telemetry, action) => {
    if (Number.isInteger(action.config?.cooldownSeconds) &&
        action.config.cooldownSeconds > 0) {
        recentDeliveries.delete(actionCooldownKey(rule, telemetry, action));
    }
};

const markActionDelivered = (rule, telemetry, action, now = Date.now()) => {
    const cooldownSeconds = Number.isInteger(action.config?.cooldownSeconds)
        ? action.config.cooldownSeconds
        : 0;
    if (cooldownSeconds > 0) {
        recentDeliveries.set(
            actionCooldownKey(rule, telemetry, action),
            now + cooldownSeconds * 1000
        );
    }
};

const requestWithRetry = async ({ url, options, action, label }) => {
    const retryCount = Number.isInteger(action.config?.retryCount)
        ? action.config.retryCount
        : 0;
    const retryDelayMs = Number.isInteger(action.config?.retryDelayMs)
        ? action.config.retryDelayMs
        : 250;
    let attempt = 0;

    while (attempt <= retryCount) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
            const response = await fetch(url, {
                ...options,
                signal: controller.signal
            });

            const shouldRetry = !response.ok &&
                response.status >= 500 &&
                attempt < retryCount;
            if (shouldRetry) {
                attempt += 1;
                await sleep(retryDelayMs * attempt);
                continue;
            }

            return {
                status: response.ok ? "delivered" : "failed",
                httpStatus: response.status,
                error: response.ok ? null : `${label} returned HTTP ${response.status}`,
                attempts: attempt + 1
            };
        } catch (error) {
            if (attempt < retryCount && error.name !== "AbortError") {
                attempt += 1;
                await sleep(retryDelayMs * attempt);
                continue;
            }

            return {
                status: "failed",
                httpStatus: null,
                error: error.name === "AbortError"
                    ? `${label} request timed out`
                    : error.message,
                attempts: attempt + 1
            };
        } finally {
            clearTimeout(timeout);
        }
    }
};

const dispatchWebhook = async (payload, action) => {
    const method = String(action.config?.method || "POST").toUpperCase();
    return requestWithRetry({
        url: action.config.url,
        action,
        label: "Webhook",
        options: {
            method,
            headers: {
                "Content-Type": "application/json",
                ...(action.config?.headers || {})
            },
            body: JSON.stringify(payload)
        }
    });
};

const dispatchSms = async (payload, action) => {
    const smsWebhookUrl = process.env.SMS_WEBHOOK_URL;
    if (!smsWebhookUrl) {
        return {
            status: "not_configured",
            httpStatus: null,
            error: "SMS delivery requires SMS_WEBHOOK_URL"
        };
    }

    return requestWithRetry({
        url: smsWebhookUrl,
        action,
        label: "SMS bridge",
        options: {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                ...payload,
                phoneNumber: action.config.phoneNumber
            })
        }
    });
};

const dispatchActions = async ({
    rule,
    telemetry,
    evaluation,
    io,
    skipCooldown = false
}) => {
    if (!evaluation.passed) {
        return evaluation.actionResults.map((action) => ({
            ...action,
            status: "not_matched"
        }));
    }

    const actionResults = [];
    for (const action of evaluation.actionResults) {
        const reservation = skipCooldown
            ? { suppressed: false }
            : reserveActionCooldown(rule, telemetry, action);
        if (reservation.suppressed) {
            actionResults.push({
                ...action,
                status: "suppressed",
                httpStatus: null,
                error: "Action delivery suppressed by cooldown"
            });
            continue;
        }

        const payload = buildPayload(rule, telemetry, action);
        let dispatch;

        if (action.actionType === "notification") {
            io?.emit("rule:notification", payload);
            dispatch = { status: "delivered", httpStatus: null, error: null };
        } else if (action.actionType === "webhook") {
            dispatch = await dispatchWebhook(payload, action);
        } else if (action.actionType === "sms") {
            dispatch = await dispatchSms(payload, action);
        } else {
            dispatch = { status: "failed", httpStatus: null, error: "Unsupported action type" };
        }

        actionResults.push({
            ...action,
            ...dispatch
        });
        if (dispatch.status === "delivered") {
            markActionDelivered(rule, telemetry, action);
        } else if (!skipCooldown) {
            releaseActionCooldown(rule, telemetry, action);
        }
    }
    return actionResults;
};

module.exports = {
    dispatchActions,
    requestWithRetry,
    isActionSuppressed,
    reserveActionCooldown,
    releaseActionCooldown,
    markActionDelivered,
    clearActionCooldowns
};
