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

const dispatchWebhook = async (payload, action) => {
    const method = String(action.config?.method || "POST").toUpperCase();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
        const response = await fetch(action.config.url, {
            method,
            headers: {
                "Content-Type": "application/json",
                ...(action.config?.headers || {})
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        return {
            status: response.ok ? "delivered" : "failed",
            httpStatus: response.status,
            error: response.ok ? null : `Webhook returned HTTP ${response.status}`
        };
    } catch (error) {
        return {
            status: "failed",
            httpStatus: null,
            error: error.name === "AbortError" ? "Webhook request timed out" : error.message
        };
    } finally {
        clearTimeout(timeout);
    }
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

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(smsWebhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                ...payload,
                phoneNumber: action.config.phoneNumber
            }),
            signal: controller.signal
        });
        return {
            status: response.ok ? "delivered" : "failed",
            httpStatus: response.status,
            error: response.ok ? null : `SMS bridge returned HTTP ${response.status}`
        };
    } catch (error) {
        return {
            status: "failed",
            httpStatus: null,
            error: error.name === "AbortError" ? "SMS request timed out" : error.message
        };
    } finally {
        clearTimeout(timeout);
    }
};

const dispatchActions = async ({ rule, telemetry, evaluation, io }) => {
    if (!evaluation.passed) {
        return evaluation.actionResults.map((action) => ({
            ...action,
            status: "not_matched"
        }));
    }

    const actionResults = [];
    for (const action of evaluation.actionResults) {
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
    }
    return actionResults;
};

module.exports = { dispatchActions };
