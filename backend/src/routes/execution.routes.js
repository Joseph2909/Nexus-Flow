const express = require("express");
const { getExecutions } = require("../controllers/execution.controller");

const router = express.Router();

router.get("/", getExecutions);

module.exports = router;
