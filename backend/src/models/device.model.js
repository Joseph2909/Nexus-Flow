const mongoose = require("mongoose");

const deviceSchema = new mongoose.Schema(
    {
        deviceId: {
            type: String,
            required: true,
            trim: true
        },
        deviceName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120
        },
        deviceType: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80
        },
        location: {
            building: { type: String, trim: true, default: "" },
            section: { type: String, trim: true, default: "" }
        },
        sensors: {
            type: [String],
            default: []
        },
        status: {
            type: String,
            enum: ["active", "inactive", "maintenance"],
            default: "active"
        }
    },
    {
        timestamps: true,
        collection: "devices"
    }
);

deviceSchema.index({ deviceId: 1 }, { unique: true });

module.exports = mongoose.model("Device", deviceSchema);
