const mongoose = require("mongoose");
const Device = require("../models/device.model");
const { validateDevice } = require("../utils/device-validation");

const getDevices = async (req, res) => {
    try {
        const devices = await Device.find({})
            .sort({ deviceName: 1 })
            .lean();
        return res.status(200).json({
            success: true,
            count: devices.length,
            data: devices
        });
    } catch (error) {
        console.error("Device Retrieval Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve devices"
        });
    }
};

const createDevice = async (req, res) => {
    const validationError = validateDevice(req.body);
    if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
    }

    try {
        const device = await Device.create({
            ...req.body,
            deviceId: req.body.deviceId.trim(),
            deviceName: req.body.deviceName.trim(),
            deviceType: req.body.deviceType.trim()
        });
        req.app.locals.io?.emit("device:changed", { type: "created", deviceId: device.deviceId });
        return res.status(201).json({ success: true, data: device });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A device with this deviceId already exists"
            });
        }
        console.error("Device Creation Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to create device"
        });
    }
};

const updateDevice = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid device id" });
    }
    const validationError = validateDevice(req.body);
    if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
    }

    try {
        const device = await Device.findByIdAndUpdate(
            req.params.id,
            {
                ...req.body,
                deviceId: req.body.deviceId.trim(),
                deviceName: req.body.deviceName.trim(),
                deviceType: req.body.deviceType.trim()
            },
            { new: true, runValidators: true }
        );
        if (!device) {
            return res.status(404).json({ success: false, message: "Device not found" });
        }
        req.app.locals.io?.emit("device:changed", { type: "updated", deviceId: device.deviceId });
        return res.status(200).json({ success: true, data: device });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A device with this deviceId already exists"
            });
        }
        console.error("Device Update Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update device"
        });
    }
};

const deleteDevice = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid device id" });
    }
    try {
        const device = await Device.findByIdAndDelete(req.params.id);
        if (!device) {
            return res.status(404).json({ success: false, message: "Device not found" });
        }
        req.app.locals.io?.emit("device:changed", { type: "deleted", deviceId: device.deviceId });
        return res.status(200).json({ success: true, message: "Device deleted" });
    } catch (error) {
        console.error("Device Deletion Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete device"
        });
    }
};

module.exports = { getDevices, createDevice, updateDevice, deleteDevice };
