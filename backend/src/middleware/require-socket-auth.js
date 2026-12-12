const UserSession = require("../models/user-session.model");
const { hashSessionToken } = require("../utils/auth");

const requireSocketAuth = async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]+$/.test(token)) {
        return next(new Error("Authentication required"));
    }

    try {
        const session = await UserSession.findOne({
            tokenHash: hashSessionToken(token),
            expiresAt: { $gt: new Date() }
        });
        if (!session) {
            return next(new Error("Session is invalid or expired"));
        }
        socket.data.userId = session.userId.toString();
        return next();
    } catch (error) {
        console.error("Socket Authentication Error:", error);
        return next(new Error("Unable to verify authentication"));
    }
};

module.exports = requireSocketAuth;
