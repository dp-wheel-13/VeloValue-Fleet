
const mongoose = require("mongoose");

const vehicleSchema = new mongoose.Schema(
  {
    organisationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organisation",
      required: true,
      index: true
    },

    registrationNumber: {
      type: String,
      trim: true,
      uppercase: true,
      required: true
    },

    vin: {
      type: String,
      trim: true,
      uppercase: true,
      default: ""
    },

    make: {
      type: String,
      required: true,
      trim: true
    },

    model: {
      type: String,
      required: true,
      trim: true
    },

    version: {
      type: String,
      trim: true,
      default: ""
    },

    fuelType: {
      type: String,
      default: ""
    },

    transmission: {
      type: String,
      default: ""
    },

    vehicleType: {
      type: String,
      default: ""
    },

    acquisitionDate: {
      type: Date,
      default: null
    },

    acquisitionCost: {
      type: Number,
      min: 0,
      default: 0
    },

    currentMileage: {
      type: Number,
      min: 0,
      default: 0
    },

    status: {
      type: String,
      enum: [
        "available",
        "in_use",
        "maintenance",
        "sold",
        "inactive"
      ],
      default: "available"
    }
  },
  {
    timestamps: true
  }
);

vehicleSchema.index(
  { organisationId: 1, registrationNumber: 1 },
  { unique: true }
);

vehicleSchema.index(
  { organisationId: 1, vin: 1 },
  {
    unique: true,
    partialFilterExpression: { vin: { $gt: "" } }
  }
);

module.exports = function getVehicleModel(connection) {
  return connection.models.Vehicle ||
    connection.model("Vehicle", vehicleSchema);
};
