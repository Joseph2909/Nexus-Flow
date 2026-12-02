const RuleExecution = require("../models/execution.model");
const mongoose = require("mongoose");

const getExecutions = async (req, res) => {
    try {
        const requestedLimit = req.query.limit === undefined
            ? 50
            : Number(req.query.limit);

        if (!Number.isInteger(requestedLimit) ||
            requestedLimit < 1 ||
            requestedLimit > 100) {
            return res.status(400).json({
                success: false,
                message: "Limit must be an integer between 1 and 100"
            });
        }

        const filter = {};
        if (req.query.ruleId !== undefined) {
            if (!mongoose.isValidObjectId(req.query.ruleId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid ruleId"
                });
            }
            filter.ruleId = req.query.ruleId;
        }

        if (req.query.deviceId !== undefined) {
            if (typeof req.query.deviceId !== "string" || !req.query.deviceId.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "deviceId must be a non-empty string"
                });
            }
            filter.deviceId = req.query.deviceId.trim();
        }

        const executions = await RuleExecution.find(filter)
            .sort({ createdAt: -1 })
            .limit(requestedLimit)
            .lean();

        return res.status(200).json({
            success: true,
            count: executions.length,
            data: executions
        });
    } catch (error) {
        console.error("Execution Retrieval Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve rule executions"
        });
    }
};

module.exports = { getExecutions };
