const mongoose = require("mongoose");

const executionSchema = new mongoose.Schema(
    {
        ruleId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Rule",
            required: true,
            index: true
        },
        ruleName: {
            type: String,
            required: true,
            trim: true
        },
        telemetryId: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },
        deviceId: {
            type: String,
            trim: true,
            default: null
        },
        status: {
            type: String,
            required: true,
            enum: ["running", "passed", "failed", "skipped"],
            default: "running"
        },
        result: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },
        error: {
            type: String,
            trim: true,
            default: null
        },
        startedAt: {
            type: Date,
            required: true,
            default: Date.now
        },
        completedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        collection: "rule_executions"
    }
);

executionSchema.index({ ruleId: 1, createdAt: -1 });
executionSchema.index({ status: 1, createdAt: -1 });
executionSchema.index({ deviceId: 1, createdAt: -1 });

module.exports = mongoose.model("RuleExecution", executionSchema);
