const mongoose = require("mongoose");

const maintenanceSchema = new mongoose.Schema(
  {
    organisationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organisation",
      required: true,
      index: true
    },

    vehicleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vehicle",
      required: true,
      index: true
    },

    type: {
      type: String,
      enum: [
        "routine_service",
        "oil_change",
        "tyres",
        "brakes",
        "repair",
        "inspection",
        "other"
      ],
      required: true
    },

    description: {
      type: String,
      trim: true,
      required: true
    },

    status: {
      type: String,
      enum: ["scheduled", "in_progress", "completed", "cancelled"],
      default: "scheduled",
      index: true
    },

    scheduledDate: {
      type: Date,
      required: true
    },

    completedDate: {
      type: Date,
      default: null
    },

    mileage: {
      type: Number,
      min: 0,
      default: null
    },

    cost: {
      type: Number,
      min: 0,
      default: 0
    },

    supplier: {
      type: String,
      trim: true,
      default: ""
    },

    referenceNumber: {
      type: String,
      trim: true,
      default: ""
    },

    notes: {
      type: String,
      trim: true,
      default: ""
    }
  },
  {
    timestamps: true
  }
);

maintenanceSchema.index({
  organisationId: 1,
  scheduledDate: 1
});

maintenanceSchema.index({
  organisationId: 1,
  vehicleId: 1,
  status: 1
});

module.exports = function getMaintenanceModel(connection) {
  return connection.models.Maintenance ||
    connection.model("Maintenance", maintenanceSchema);
};
