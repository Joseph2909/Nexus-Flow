const Rule = require("../models/rule.model");
const RuleExecution = require("../models/execution.model");
const { evaluateCompiledRule } = require("./rule-condition-evaluator");
const { dispatchActions } = require("./action-dispatcher");

const evaluateEnabledRules = async (telemetry, io) => {
    const rules = await Rule.find({ enabled: true }).lean();
    const results = [];

    for (const rule of rules) {
        const compiled = rule.compiledDefinition;
        const devices = compiled?.devices || [];

        if (devices.length > 0 && !devices.includes(telemetry.deviceId)) {
            const execution = await RuleExecution.create({
                ruleId: rule._id,
                ruleName: rule.name,
                telemetryId: telemetry.id,
                deviceId: telemetry.deviceId,
                status: "skipped",
                result: {
                    reason: "Telemetry device is not assigned to this rule"
                },
                startedAt: new Date(),
                completedAt: new Date()
            });
            const result = {
                ruleId: rule._id,
                ruleName: rule.name,
                status: "skipped",
                reason: "Telemetry device is not assigned to this rule",
                executionId: execution._id,
                telemetryId: telemetry.id,
                deviceId: telemetry.deviceId
            };
            io?.emit("rule:execution", result);
            results.push(result);
            continue;
        }

        const evaluation = evaluateCompiledRule(compiled || {}, telemetry);
        const actionResults = await dispatchActions({
            rule,
            telemetry,
            evaluation,
            io
        });
        evaluation.actionResults = actionResults;
        const status = evaluation.passed ? "passed" : "failed";

        const execution = await RuleExecution.create({
            ruleId: rule._id,
            ruleName: rule.name,
            telemetryId: telemetry.id,
            deviceId: telemetry.deviceId,
            status,
            result: evaluation,
            startedAt: new Date(),
            completedAt: new Date()
        });

        const result = {
            ruleId: rule._id,
            ruleName: rule.name,
            status: execution.status,
            result: evaluation,
            executionId: execution._id,
            telemetryId: telemetry.id,
            deviceId: telemetry.deviceId,
            timestamp: execution.completedAt
        };
        io?.emit("rule:execution", result);
        results.push(result);
    }

    return results;
};

module.exports = { evaluateEnabledRules };
