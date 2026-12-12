const express = require("express");
const { register, login, logout } = require("../controllers/auth.controller");
const requireAuth = require("../middleware/require-auth");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/logout", requireAuth, logout);

module.exports = router;
