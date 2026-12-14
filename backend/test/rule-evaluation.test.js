const test = require("node:test");
const assert = require("node:assert/strict");
const Rule = require("../src/models/rule.model");
const RuleExecution = require("../src/models/execution.model");
const { compileRule } = require("../src/utils/rule-compiler");
const { evaluateCompiledRule } = require("../src/utils/rule-condition-evaluator");
const { validateRule } = require("../src/utils/rule-validation");
const { getExecutions } = require("../src/controllers/execution.controller");
const Device = require("../src/models/device.model");
const User = require("../src/models/user.model");
const UserSession = require("../src/models/user-session.model");
const { validateDevice } = require("../src/utils/device-validation");
const { validateRegistration, validateLogin } = require("../src/utils/auth-validation");
const { hashPassword, verifyPassword } = require("../src/utils/auth");
const requireSocketAuth = require("../src/middleware/require-socket-auth");
const {
    dispatchActions,
    requestWithRetry,
    reserveActionCooldown,
    isActionSuppressed,
    clearActionCooldowns
} = require("../src/utils/action-dispatcher");
const { testAction } = require("../src/controllers/action.controller");
const {
    validateTelemetry,
    registerTelemetrySocketHandler
} = require("../src/controllers/telemetry.controller");

const workflow = (logicOperator) => ({
    nodes: [
        {
            id: "start",
            type: "start",
            position: { x: 0, y: 0 },
            data: { label: "Start", config: {} }
        },
        {
            id: "temperature",
            type: "sensor",
            position: { x: 100, y: 0 },
            data: { label: "Temperature", config: { field: "temperature" } }
        },
        {
            id: "vibration",
            type: "sensor",
            position: { x: 100, y: 100 },
            data: { label: "Vibration", config: { field: "vibration" } }
        },
        {
            id: "hot",
            type: "condition",
            position: { x: 200, y: 0 },
            data: { label: "Hot", config: { operator: ">", value: 80 } }
        },
        {
            id: "shaking",
            type: "condition",
            position: { x: 200, y: 100 },
            data: { label: "Shaking", config: { operator: ">", value: 4 } }
        },
        {
            id: "combine",
            type: "logic",
            position: { x: 300, y: 50 },
            data: { label: logicOperator, config: { operator: logicOperator } }
        },
        {
            id: "notify",
            type: "action",
            position: { x: 400, y: 50 },
            data: { label: "Notify", config: { actionType: "notification" } }
        }
    ],
    edges: [
        { id: "e1", source: "start", target: "temperature" },
        { id: "e2", source: "start", target: "vibration" },
        { id: "e3", source: "temperature", target: "hot" },
        { id: "e4", source: "vibration", target: "shaking" },
        { id: "e5", source: "hot", target: "combine" },
        { id: "e6", source: "shaking", target: "combine" },
        { id: "e7", source: "combine", target: "notify" }
    ]
});

test("compiler binds conditions to their upstream sensor and captures logic inputs", () => {
    const compiled = compileRule(workflow("OR"));

    assert.deepEqual(
        compiled.conditions.map(({ nodeId, field }) => ({ nodeId, field })),
        [
            { nodeId: "hot", field: "temperature" },
            { nodeId: "shaking", field: "vibration" }
        ]
    );
    assert.deepEqual(compiled.logic, [{
        nodeId: "combine",
        operator: "OR",
        conditionIds: ["hot", "shaking"]
    }]);
});

test("AND and OR combine condition results correctly", () => {
    const telemetry = { temperature: 90, vibration: 2 };
    const andResult = evaluateCompiledRule(compileRule(workflow("AND")), telemetry);
    const orResult = evaluateCompiledRule(compileRule(workflow("OR")), telemetry);

    assert.equal(andResult.passed, false);
    assert.equal(orResult.passed, true);
    assert.equal(orResult.conditionResults[1].field, "vibration");
    assert.equal(andResult.actionResults[0].status, "not_matched");
    assert.equal(orResult.actionResults[0].status, "ready");
});

test("compiler and evaluator apply upstream math operations before conditions", () => {
    const mathWorkflow = workflow("AND");
    mathWorkflow.nodes.splice(3, 0, {
        id: "scale-temperature",
        type: "math",
        position: { x: 150, y: 0 },
        data: {
            label: "Double temperature",
            config: { operator: "multiply", value: 2 }
        }
    });
    mathWorkflow.edges = mathWorkflow.edges.map((edge) =>
        edge.id === "e3"
            ? { ...edge, target: "scale-temperature" }
            : edge
    );
    mathWorkflow.edges.push({
        id: "e3b",
        source: "scale-temperature",
        target: "hot"
    });

    const compiled = compileRule(mathWorkflow);
    const result = evaluateCompiledRule(compiled, {
        temperature: 45,
        vibration: 5
    });

    assert.deepEqual(compiled.conditions[0].mathOperations, [{
        operator: "multiply",
        value: 2
    }]);
    assert.equal(result.conditionResults[0].actual, 90);
    assert.equal(result.passed, true);
});

test("rule validation rejects invalid math operations and operands", () => {
    const rule = {
        name: "Math validation",
        workflow: {
            nodes: [{
                id: "math",
                type: "math",
                position: { x: 0, y: 0 },
                data: {
                    label: "Scale value",
                    config: { operator: "power", value: 2 }
                }
            }],
            edges: []
        }
    };

    assert.match(validateRule(rule), /Math node operator/);
    rule.workflow.nodes[0].data.config = {
        operator: "multiply",
        value: Infinity
    };
    assert.match(validateRule(rule), /Math node value/);
});

test("telemetry socket handler acknowledges invalid payloads without persisting", async () => {
    let handler;
    const socket = {
        on(event, callback) {
            assert.equal(event, "telemetry:ingest");
            handler = callback;
        }
    };
    registerTelemetrySocketHandler(socket, {});
    assert.match(validateTelemetry({ deviceId: " " }), /deviceId/);

    let acknowledgement;
    await handler({ deviceId: " " }, (response) => {
        acknowledgement = response;
    });
    assert.deepEqual(acknowledgement, {
        success: false,
        message: "Valid deviceId is required"
    });
});

test("execution records reference rules and telemetry documents by ObjectId", () => {
    assert.equal(RuleExecution.schema.path("ruleId").options.ref, Rule.modelName);
    assert.equal(RuleExecution.schema.path("ruleId").instance, "ObjectId");
    assert.equal(RuleExecution.schema.path("telemetryId").instance, "ObjectId");
    assert.equal(RuleExecution.schema.options.collection, "rule_executions");
    assert.deepEqual(RuleExecution.schema.indexes().map(([fields]) => fields), [
        { ruleId: 1, createdAt: -1 },
        { deviceId: 1, createdAt: -1 },
        { createdAt: -1 }
    ]);
});

test("rule validation rejects unsupported condition sensor fields", () => {
    const rule = {
        name: "Invalid field",
        workflow: {
            nodes: [{
                id: "condition",
                type: "condition",
                position: { x: 0, y: 0 },
                data: {
                    label: "Invalid",
                    config: { field: "humidity", operator: ">", value: 20 }
                }
            }],
            edges: []
        }
    };

    assert.match(validateRule(rule), /Condition node field/);
});

test("execution history rejects invalid limits and filters", async () => {
    const createResponse = () => {
        const response = {
            statusCode: null,
            body: null,
            status(code) {
                this.statusCode = code;
                return this;
            },
            json(body) {
                this.body = body;
                return this;
            }
        };
        return response;
    };

    const invalidLimitResponse = createResponse();
    await getExecutions(
        { query: { limit: "many" } },
        invalidLimitResponse
    );
    assert.equal(invalidLimitResponse.statusCode, 400);
    assert.match(invalidLimitResponse.body.message, /Limit/);

    const invalidRuleResponse = createResponse();
    await getExecutions(
        { query: { ruleId: "not-an-object-id" } },
        invalidRuleResponse
    );
    assert.equal(invalidRuleResponse.statusCode, 400);
    assert.equal(invalidRuleResponse.body.message, "Invalid ruleId");

    const invalidDeviceResponse = createResponse();
    await getExecutions(
        { query: { deviceId: "   " } },
        invalidDeviceResponse
    );
    assert.equal(invalidDeviceResponse.statusCode, 400);
    assert.match(invalidDeviceResponse.body.message, /deviceId/);
});

test("action dispatcher emits notification actions and reports SMS configuration", async () => {
    const originalSmsWebhookUrl = process.env.SMS_WEBHOOK_URL;
    delete process.env.SMS_WEBHOOK_URL;
    const notifications = [];
    const io = {
        emit(event, payload) {
            notifications.push({ event, payload });
        }
    };
    const rule = { _id: "507f1f77bcf86cd799439011", name: "High temperature" };
    const telemetry = {
        id: "507f1f77bcf86cd799439012",
        deviceId: "TURBINE-001",
        temperature: 90
    };

    const results = await dispatchActions({
        rule,
        telemetry,
        io,
        evaluation: {
            passed: true,
            actionResults: [
                {
                    nodeId: "notify",
                    actionType: "notification",
                    config: { message: "Temperature exceeded 80" },
                    status: "ready"
                },
                {
                    nodeId: "sms",
                    actionType: "sms",
                    config: { phoneNumber: "+15551234567" },
                    status: "ready"
                }
            ]
        }
    });

    assert.equal(notifications[0].event, "rule:notification");
    assert.equal(notifications[0].payload.message, "Temperature exceeded 80");
    assert.equal(results[0].status, "delivered");
    assert.equal(results[1].status, "not_configured");

    if (originalSmsWebhookUrl === undefined) {
        delete process.env.SMS_WEBHOOK_URL;
    } else {
        process.env.SMS_WEBHOOK_URL = originalSmsWebhookUrl;
    }
});

test("rule validation requires webhook URLs and SMS recipients", () => {
    const webhookRule = {
        name: "Webhook",
        workflow: {
            nodes: [{
                id: "action",
                type: "action",
                position: { x: 0, y: 0 },
                data: {
                    label: "Notify",
                    config: { actionType: "webhook", url: "not-a-url" }
                }
            }],
            edges: []
        }
    };
    assert.match(validateRule(webhookRule), /Webhook action url/);

    const smsRule = {
        name: "SMS",
        workflow: {
            nodes: [{
                id: "action",
                type: "action",
                position: { x: 0, y: 0 },
                data: {
                    label: "Text",
                    config: { actionType: "sms", phoneNumber: "" }
                }
            }],
            edges: []
        }
    };
    assert.match(validateRule(smsRule), /phoneNumber/);
});

test("action delivery retries transient HTTP 5xx responses", async () => {
    const originalFetch = global.fetch;
    let attempts = 0;
    global.fetch = async () => {
        attempts += 1;
        return attempts < 3
            ? { ok: false, status: 503 }
            : { ok: true, status: 200 };
    };

    try {
        const result = await requestWithRetry({
            url: "https://example.com/hook",
            action: {
                config: { retryCount: 2, retryDelayMs: 0 }
            },
            label: "Webhook",
            options: { method: "POST", body: "{}" }
        });
        assert.equal(result.status, "delivered");
        assert.equal(result.attempts, 3);
    } finally {
        global.fetch = originalFetch;
    }
});

test("action validation bounds retry settings", () => {
    const rule = {
        name: "Retry",
        workflow: {
            nodes: [{
                id: "action",
                type: "action",
                position: { x: 0, y: 0 },
                data: {
                    label: "Notify",
                    config: {
                        actionType: "notification",
                        retryCount: 4,
                        retryDelayMs: 100
                    }
                }
            }],
            edges: []
        }
    };
    assert.match(validateRule(rule), /retryCount/);
});

test("matching actions can be suppressed by cooldown", async () => {
    clearActionCooldowns();
    const notifications = [];
    const io = {
        emit(event, payload) {
            notifications.push({ event, payload });
        }
    };
    const rule = { _id: "507f1f77bcf86cd799439011", name: "Cooldown rule" };
    const telemetry = { id: "507f1f77bcf86cd799439012", deviceId: "TEST-DEVICE" };
    const evaluation = {
        passed: true,
        actionResults: [{
            nodeId: "notify",
            actionType: "notification",
            config: { message: "Matched", cooldownSeconds: 60 },
            status: "ready"
        }]
    };

    const first = await dispatchActions({ rule, telemetry, evaluation, io });
    const second = await dispatchActions({ rule, telemetry, evaluation, io });

    assert.equal(first[0].status, "delivered");
    assert.equal(second[0].status, "suppressed");
    assert.equal(notifications.length, 1);
});

test("failed action delivery does not start a cooldown", async () => {
    clearActionCooldowns();
    const originalFetch = global.fetch;
    let attempts = 0;
    global.fetch = async () => {
        attempts += 1;
        return attempts === 1
            ? { ok: false, status: 503 }
            : { ok: true, status: 200 };
    };

    try {
        const input = {
            rule: { _id: "507f1f77bcf86cd799439013", name: "Retry cooldown" },
            telemetry: {
                id: "507f1f77bcf86cd799439014",
                deviceId: "TEST-DEVICE"
            },
            evaluation: {
                passed: true,
                actionResults: [{
                    nodeId: "webhook",
                    actionType: "webhook",
                    config: {
                        url: "https://example.com/hook",
                        retryCount: 0,
                        cooldownSeconds: 60
                    },
                    status: "ready"
                }]
            }
        };

        const failed = await dispatchActions(input);
        const delivered = await dispatchActions(input);
        assert.equal(failed[0].status, "failed");
        assert.equal(delivered[0].status, "delivered");
        assert.equal(attempts, 2);
    } finally {
        global.fetch = originalFetch;
    }
});

test("in-flight action delivery reserves cooldown against concurrent matches", async () => {
    clearActionCooldowns();
    const originalFetch = global.fetch;
    let resolveFetch;
    global.fetch = () => new Promise((resolve) => {
        resolveFetch = resolve;
    });

    try {
        const input = {
            rule: { _id: "507f1f77bcf86cd799439015", name: "Concurrent cooldown" },
            telemetry: {
                id: "507f1f77bcf86cd799439016",
                deviceId: "TEST-DEVICE"
            },
            evaluation: {
                passed: true,
                actionResults: [{
                    nodeId: "webhook",
                    actionType: "webhook",
                    config: {
                        url: "https://example.com/hook",
                        cooldownSeconds: 60
                    },
                    status: "ready"
                }]
            }
        };

        const firstPromise = dispatchActions(input);
        await new Promise((resolve) => setImmediate(resolve));
        const second = await dispatchActions(input);
        resolveFetch({ ok: true, status: 200 });
        const first = await firstPromise;

        assert.equal(first[0].status, "delivered");
        assert.equal(second[0].status, "suppressed");
    } finally {
        global.fetch = originalFetch;
        clearActionCooldowns();
    }
});

test("action test dispatch bypasses configured cooldown", async () => {
    clearActionCooldowns();
    const notifications = [];
    const io = {
        emit(event) {
            notifications.push(event);
        }
    };
    const input = {
        rule: { _id: "507f1f77bcf86cd799439017", name: "Test cooldown" },
        telemetry: { id: null, deviceId: "TEST-DEVICE" },
        io,
        evaluation: {
            passed: true,
            actionResults: [{
                nodeId: "notify",
                actionType: "notification",
                config: { cooldownSeconds: 60 },
                status: "ready"
            }]
        }
    };

    const regular = await dispatchActions(input);
    const firstTest = await dispatchActions({ ...input, skipCooldown: true });
    const secondTest = await dispatchActions({ ...input, skipCooldown: true });

    assert.equal(regular[0].status, "delivered");
    assert.equal(firstTest[0].status, "delivered");
    assert.equal(secondTest[0].status, "delivered");
    assert.equal(notifications.length, 3);
    clearActionCooldowns();
});

test("cooldown reservations expire at the configured boundary", () => {
    clearActionCooldowns();
    const rule = { _id: "507f1f77bcf86cd799439018", name: "Expiry" };
    const telemetry = { deviceId: "TEST-DEVICE" };
    const action = {
        nodeId: "notify",
        actionType: "notification",
        config: { cooldownSeconds: 1 }
    };

    assert.equal(reserveActionCooldown(rule, telemetry, action, 1000).suppressed, false);
    assert.equal(isActionSuppressed(rule, telemetry, action, 1999), true);
    assert.equal(reserveActionCooldown(rule, telemetry, action, 2000).suppressed, false);
    clearActionCooldowns();
});

test("action test endpoint returns delivery result without persistence", async () => {
    const response = {
        statusCode: null,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
    const events = [];
    await testAction({
        body: {
            actionType: "notification",
            config: { message: "Configuration smoke test" },
            telemetry: { deviceId: "TEST-DEVICE" }
        },
        app: {
            locals: {
                io: { emit: (event) => events.push(event) }
            }
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.status, "delivered");
    assert.equal(events[0], "rule:notification");
});

test("action validation bounds cooldown settings", () => {
    const rule = {
        name: "Cooldown",
        workflow: {
            nodes: [{
                id: "action",
                type: "action",
                position: { x: 0, y: 0 },
                data: {
                    label: "Notify",
                    config: {
                        actionType: "notification",
                        cooldownSeconds: 86401
                    }
                }
            }],
            edges: []
        }
    };
    assert.match(validateRule(rule), /cooldownSeconds/);
});

test("device validation accepts valid metadata and rejects invalid sensors/status", () => {
    const device = {
        deviceId: "TURBINE-001",
        deviceName: "Turbine 001",
        deviceType: "Turbine",
        location: { building: "Factory A", section: "Production" },
        sensors: ["temperature", "vibration"],
        status: "active"
    };
    assert.equal(validateDevice(device), null);
    assert.match(validateDevice({ ...device, sensors: ["humidity"] }), /sensors/);
    assert.match(validateDevice({ ...device, status: "unknown" }), /status/);
    assert.equal(Device.schema.options.collection, "devices");
    assert.ok(Device.schema.indexes().some(([fields, options]) =>
        fields.deviceId === 1 && options.unique === true
    ));
});

test("registration and login payload validation enforce credential requirements", () => {
    assert.equal(validateRegistration({
        name: "Nexus User",
        email: "user@example.com",
        password: "correct horse battery"
    }), null);
    assert.match(validateRegistration({
        name: "Ab",
        email: "invalid",
        password: "short"
    }), /Name/);
    assert.match(validateLogin({ email: "invalid", password: "" }), /Valid email/);
    assert.equal(User.schema.path("passwordHash").options.select, false);
    assert.equal(User.schema.path("email").options.unique, true);
    assert.equal(UserSession.schema.path("tokenHash").options.unique, true);
    assert.equal(UserSession.schema.path("expiresAt").options.type, Date);
    assert.ok(UserSession.schema.indexes().some(([fields, options]) =>
        fields.expiresAt === 1 && options.expireAfterSeconds === 0
    ));
});

test("password hashing verifies only the matching secret", async () => {
    const credentials = await hashPassword("test password 123");
    assert.equal(
        await verifyPassword("test password 123", credentials.salt, credentials.hash),
        true
    );
    assert.equal(
        await verifyPassword("wrong password 123", credentials.salt, credentials.hash),
        false
    );
});

test("socket authentication rejects connections without a bearer token", async () => {
    let middlewareError;
    await requireSocketAuth(
        { handshake: { auth: {} }, data: {} },
        (error) => { middlewareError = error; }
    );
    assert.equal(middlewareError.message, "Authentication required");
});
