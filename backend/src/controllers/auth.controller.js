const User = require("../models/user.model");
const UserSession = require("../models/user-session.model");
const {
    SESSION_DURATION_MS,
    hashPassword,
    verifyPassword,
    createSessionToken,
    hashSessionToken
} = require("../utils/auth");
const { validateRegistration, validateLogin } = require("../utils/auth-validation");

const issueSession = async (user) => {
    const token = createSessionToken();
    await UserSession.create({
        userId: user._id,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(Date.now() + SESSION_DURATION_MS)
    });
    return token;
};

const publicUser = (user) => ({
    id: user._id,
    name: user.name,
    email: user.email
});

const register = async (req, res) => {
    const validationError = validateRegistration(req.body);
    if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
    }

    try {
        const email = req.body.email.trim().toLowerCase();
        const existingUser = await User.exists({ email });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists"
            });
        }

        const credentials = await hashPassword(req.body.password);
        const user = await User.create({
            name: req.body.name.trim(),
            email,
            passwordSalt: credentials.salt,
            passwordHash: credentials.hash
        });
        const token = await issueSession(user);
        return res.status(201).json({
            success: true,
            data: { token, user: publicUser(user) }
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists"
            });
        }
        console.error("Registration Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to create account"
        });
    }
};

const login = async (req, res) => {
    const validationError = validateLogin(req.body);
    if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
    }

    try {
        const user = await User.findOne({
            email: req.body.email.trim().toLowerCase()
        }).select("+passwordSalt +passwordHash");
        const dummySalt = "00000000000000000000000000000000";
        const dummyHash = "0".repeat(128);
        const validPassword = await verifyPassword(
            req.body.password,
            user?.passwordSalt || dummySalt,
            user?.passwordHash || dummyHash
        );
        if (!user || !validPassword) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const token = await issueSession(user);
        return res.status(200).json({
            success: true,
            data: { token, user: publicUser(user) }
        });
    } catch (error) {
        console.error("Login Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to sign in"
        });
    }
};

const logout = async (req, res) => {
    try {
        await UserSession.deleteOne({ _id: req.sessionId, userId: req.userId });
        return res.status(200).json({ success: true, message: "Signed out" });
    } catch (error) {
        console.error("Logout Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to sign out"
        });
    }
};

module.exports = { register, login, logout };
