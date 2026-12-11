const { dispatchActions } = require("../utils/action-dispatcher");

const testAction = async (req, res) => {
    try {
        const { actionType, config = {}, telemetry = {} } = req.body || {};
        if (!["webhook", "sms", "notification"].includes(actionType)) {
            return res.status(400).json({
                success: false,
                message: "actionType must be webhook, sms, or notification"
            });
        }

        const evaluation = {
            passed: true,
            actionResults: [{
                nodeId: "test-action",
                actionType,
                config,
                status: "ready"
            }]
        };
        const actionResults = await dispatchActions({
            rule: { _id: null, name: "Action test" },
            telemetry: {
                id: null,
                deviceId: telemetry.deviceId || "TEST-DEVICE",
                temperature: telemetry.temperature,
                vibration: telemetry.vibration,
                pressure: telemetry.pressure
            },
            evaluation,
            io: req.app.locals.io,
            skipCooldown: true
        });

        return res.status(200).json({
            success: true,
            data: actionResults[0]
        });
    } catch (error) {
        console.error("Action Test Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to test action"
        });
    }
};

module.exports = { testAction };
