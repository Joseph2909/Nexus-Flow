const crypto = require("node:crypto");
const { promisify } = require("node:util");

const scrypt = promisify(crypto.scrypt);
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

const hashPassword = async (password, salt = crypto.randomBytes(16).toString("hex")) => {
    const derivedKey = await scrypt(password, salt, 64);
    return { salt, hash: derivedKey.toString("hex") };
};

const verifyPassword = async (password, salt, expectedHash) => {
    const { hash } = await hashPassword(password, salt);
    const expected = Buffer.from(expectedHash, "hex");
    const actual = Buffer.from(hash, "hex");
    return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
};

const createSessionToken = () => crypto.randomBytes(32).toString("base64url");
const hashSessionToken = (token) =>
    crypto.createHash("sha256").update(token).digest("hex");

module.exports = {
    SESSION_DURATION_MS,
    hashPassword,
    verifyPassword,
    createSessionToken,
    hashSessionToken
};
