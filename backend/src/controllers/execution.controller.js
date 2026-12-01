const RuleExecution = require("../models/execution.model");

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

        const executions = await RuleExecution.find({})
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
