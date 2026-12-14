
const mongoose = require("mongoose");
const { evaluateEnabledRules } = require("../utils/rule-evaluator");

const validateTelemetry = (payload) => {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return "Telemetry payload must be an object";
    }
    if (typeof payload.deviceId !== "string" || !payload.deviceId.trim()) {
        return "Valid deviceId is required";
    }

    const measurements = [
        payload.temperature,
        payload.vibration,
        payload.pressure
    ];
    if (measurements.some(
        (value) => typeof value !== "number" || !Number.isFinite(value)
    )) {
        return "Temperature, vibration and pressure must be numbers";
    }
    return null;
};

const persistTelemetry = async (payload, io) => {
    const validationError = validateTelemetry(payload);
    if (validationError) {
        const error = new Error(validationError);
        error.statusCode = 400;
        throw error;
    }

    const { temperature, vibration, pressure } = payload;
    const deviceId = payload.deviceId.trim();
    const db = mongoose.connection.db;
    const timestamp = new Date();
    const result = await db.collection("telemetry").insertOne({
        metadata: { deviceId },
        temperature,
        vibration,
        pressure,
        timestamp
    });

    const reading = {
        id: result.insertedId,
        deviceId,
        temperature,
        vibration,
        pressure,
        timestamp
    };

    const ruleResults = await evaluateEnabledRules(reading, io);
    io?.emit("telemetry:new", reading);
    return { ...reading, ruleResults };
};

const getTelemetry = async (req, res) => {
    try {
        const requestedLimit = req.query.limit === undefined
            ? 50
            : Number(req.query.limit);

        if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 100) {
            return res.status(400).json({
                success: false,
                message: "Limit must be an integer between 1 and 100"
            });
        }

        const { deviceId } = req.query;

        if (deviceId !== undefined && (typeof deviceId !== "string" || !deviceId.trim())) {
            return res.status(400).json({
                success: false,
                message: "deviceId must be a non-empty string"
            });
        }

        const filter = deviceId
            ? { "metadata.deviceId": deviceId.trim() }
            : {};

        const telemetry = await mongoose.connection.db
            .collection("telemetry")
            .find(filter, {
                projection: {
                    metadata: 1,
                    temperature: 1,
                    vibration: 1,
                    pressure: 1,
                    timestamp: 1
                }
            })
            .sort({ timestamp: -1 })
            .limit(requestedLimit)
            .toArray();

        return res.status(200).json({
            success: true,
            count: telemetry.length,
            data: telemetry.map((reading) => ({
                id: reading._id,
                deviceId: reading.metadata?.deviceId,
                temperature: reading.temperature,
                vibration: reading.vibration,
                pressure: reading.pressure,
                timestamp: reading.timestamp
            }))
        });
    } catch (error) {
        console.error("Telemetry Retrieval Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve telemetry data"
        });
    }
};

const ingestTelemetry = async (req, res) => {
    try {
        const data = await persistTelemetry(req.body, req.app.locals.io);

        return res.status(201).json({
            success: true,
            message: "Telemetry data saved successfully",
            data,
        });
    } catch (error) {
        if (!error.statusCode) {
            console.error("Telemetry Error:", error);
        }

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Failed to save telemetry data"
        });
    }
};

const registerTelemetrySocketHandler = (socket, io) => {
    socket.on("telemetry:ingest", async (payload, acknowledge) => {
        const reply = typeof acknowledge === "function" ? acknowledge : () => {};
        try {
            const data = await persistTelemetry(payload, io);
            reply({
                success: true,
                message: "Telemetry data saved successfully",
                data
            });
        } catch (error) {
            if (!error.statusCode) {
                console.error("Socket Telemetry Error:", error);
            }
            reply({
                success: false,
                message: error.statusCode
                    ? error.message
                    : "Failed to save telemetry data"
            });
        }
    });
};

module.exports = {
    getTelemetry,
    ingestTelemetry,
    validateTelemetry,
    registerTelemetrySocketHandler
};
