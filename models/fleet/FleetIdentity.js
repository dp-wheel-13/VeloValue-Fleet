
const mongoose = require("mongoose");

const fleetIdentitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      unique: true
    },

    password: {
      type: String,
      default: null
    },

    status: {
      type: String,
      enum: ["active", "suspended"],
      default: "active"
    }
  },
  {
    timestamps: true
  }
);

module.exports = function getFleetIdentityModel(connection) {
  return connection.models.FleetIdentity ||
    connection.model("FleetIdentity", fleetIdentitySchema);
};
