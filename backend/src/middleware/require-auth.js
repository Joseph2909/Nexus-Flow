const UserSession = require("../models/user-session.model");
const { hashSessionToken } = require("../utils/auth");

const requireAuth = async (req, res, next) => {
    const authorization = req.get("authorization") || "";
    const match = authorization.match(/^Bearer\s+([A-Za-z0-9_-]+)$/);
    if (!match) {
        return res.status(401).json({
            success: false,
            message: "Authentication required"
        });
    }

    try {
        const session = await UserSession.findOne({
            tokenHash: hashSessionToken(match[1]),
            expiresAt: { $gt: new Date() }
        }).select("+tokenHash");

        if (!session) {
            return res.status(401).json({
                success: false,
                message: "Session is invalid or expired"
            });
        }
        req.userId = session.userId;
        req.sessionId = session._id;
        return next();
    } catch (error) {
        console.error("Authentication Error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to verify authentication"
        });
    }
};

module.exports = requireAuth;
