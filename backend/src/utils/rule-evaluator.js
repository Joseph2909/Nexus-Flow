const Rule = require("../models/rule.model");
const RuleExecution = require("../models/execution.model");

const compare = (actual, operator, expected) => {
    switch (operator) {
        case ">": return actual > expected;
        case "<": return actual < expected;
        case ">=": return actual >= expected;
        case "<=": return actual <= expected;
        case "==": return actual == expected;
        case "!=": return actual != expected;
        default: return false;
    }
};

const evaluateEnabledRules = async (telemetry) => {
    const rules = await Rule.find({ enabled: true }).lean();
    const results = [];

    for (const rule of rules) {
        const compiled = rule.compiledDefinition;
        const devices = compiled?.devices || [];

        if (devices.length > 0 && !devices.includes(telemetry.deviceId)) {
            results.push({
                ruleId: rule._id,
                ruleName: rule.name,
                status: "skipped",
                reason: "Telemetry device is not assigned to this rule"
            });
            continue;
        }

        const sensorFields = compiled?.sensors?.length
            ? compiled.sensors
            : ["temperature", "vibration", "pressure"];

        const conditions = compiled?.conditions || [];
        let passed = conditions.length > 0;

        for (const condition of conditions) {
            let conditionPassed = false;

            for (const field of sensorFields) {
                const actual = telemetry[field];
                if (typeof actual === "number" &&
                    compare(actual, condition.operator, condition.value)) {
                    conditionPassed = true;
                    break;
                }
            }

            passed = passed && conditionPassed;
        }

        const execution = await RuleExecution.create({
            ruleId: rule._id,
            ruleName: rule.name,
            telemetryId: telemetry.id,
            deviceId: telemetry.deviceId,
            status: passed ? "passed" : "failed",
            result: passed ? "Rule conditions matched" : "Rule conditions did not match",
            startedAt: new Date(),
            completedAt: new Date()
        });

        results.push({
            ruleId: rule._id,
            ruleName: rule.name,
            status: execution.status,
            result: execution.result,
            executionId: execution._id
        });
    }

    return results;
};

module.exports = { evaluateEnabledRules };
