
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");

const connectDB = require("./src/config/db");
const telemetryRoutes = require("./src/routes/telemetry.routes");
const ruleRoutes = require("./src/routes/rule.routes");
const executionRoutes = require("./src/routes/execution.routes");
const actionRoutes = require("./src/routes/action.routes");

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
    cors: { origin: "*" }
});

app.locals.io = io;

// Middleware
app.use(cors());
app.use(express.json());

// Health Check
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "NexusFlow Backend is Running"
    });
});

// Telemetry API
app.use("/api/telemetry", telemetryRoutes);

// Rule API
app.use("/api/rules", ruleRoutes);
app.use("/api/executions", executionRoutes);
app.use("/api/actions", actionRoutes);

io.on("connection", (socket) => {
    socket.on("disconnect", () => {});
});

// Start Server
const PORT = process.env.PORT || 5000;

const startServer = async () => {
    await connectDB();

    httpServer.listen(PORT, () => {
        console.log(`NexusFlow Server running on port ${PORT}`);
    });
};

startServer();
