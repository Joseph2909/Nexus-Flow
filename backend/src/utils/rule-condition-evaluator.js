const compare = (actual, operator, expected) => {
    switch (operator) {
        case ">": return actual > expected;
        case "<": return actual < expected;
        case ">=": return actual >= expected;
        case "<=": return actual <= expected;
        case "==": return actual === expected;
        case "!=": return actual !== expected;
        default: return false;
    }
};

const evaluateCompiledRule = (compiled, telemetry) => {
    const conditionResults = (compiled.conditions || []).map((condition) => {
        const field = condition.field || "temperature";
        let actual = telemetry[field];
        for (const operation of condition.mathOperations || []) {
            if (!Number.isFinite(actual) || !Number.isFinite(operation.value)) {
                actual = NaN;
                break;
            }
            switch (operation.operator) {
                case "add": actual += operation.value; break;
                case "subtract": actual -= operation.value; break;
                case "multiply": actual *= operation.value; break;
                case "divide": actual /= operation.value; break;
                default: actual = NaN;
            }
        }
        const passed = Number.isFinite(actual) &&
            Number.isFinite(condition.value) &&
            compare(actual, condition.operator, condition.value);

        return {
            nodeId: condition.nodeId,
            field,
            actual: Number.isFinite(actual) ? actual : null,
            operator: condition.operator,
            expected: condition.value,
            passed
        };
    });

    if (conditionResults.length === 0) {
        return { passed: false, conditionResults, logicResults: [] };
    }

    const conditionResultsById = new Map(
        conditionResults.map((result) => [result.nodeId, result.passed])
    );
    const groupedConditionIds = new Set();
    const logicResults = (compiled.logic || [])
        .filter((logic) => logic.conditionIds?.length > 0)
        .map((logic) => {
            const values = logic.conditionIds.map((id) =>
                conditionResultsById.get(id) === true
            );
            for (const id of logic.conditionIds) {
                groupedConditionIds.add(id);
            }

            const passed = logic.operator === "OR"
                ? values.some(Boolean)
                : values.every(Boolean);

            return {
                nodeId: logic.nodeId,
                operator: logic.operator,
                passed
            };
        });

    const ungroupedResults = conditionResults
        .filter((result) => !groupedConditionIds.has(result.nodeId))
        .map((result) => result.passed);
    const groupsPassed = logicResults.map((result) => result.passed);
    const passed = [...groupsPassed, ...ungroupedResults].every(Boolean);
    const actionResults = (compiled.actions || []).map((action) => ({
        nodeId: action.nodeId,
        actionType: action.actionType,
        config: action.config || {},
        status: passed ? "ready" : "not_matched"
    }));

    return { passed, conditionResults, logicResults, actionResults };
};

module.exports = { evaluateCompiledRule };
