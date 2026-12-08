const express = require("express");
const { testAction } = require("../controllers/action.controller");

const router = express.Router();

router.post("/test", testAction);

module.exports = router;
