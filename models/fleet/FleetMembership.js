
const mongoose = require("mongoose");

const fleetMembershipSchema = new mongoose.Schema(
  {
    identityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FleetIdentity",
      required: true,
      index: true
    },

    organisationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organisation",
      required: true,
      index: true
    },

    role: {
      type: String,
      enum: ["owner", "admin", "manager", "analyst"],
      default: "manager"
    },

    status: {
      type: String,
      enum: ["active", "invited", "suspended"],
      default: "invited"
    }
  },
  {
    timestamps: true
  }
);

fleetMembershipSchema.index(
  { identityId: 1, organisationId: 1 },
  { unique: true }
);

fleetMembershipSchema.index(
  { organisationId: 1, status: 1 }
);

module.exports = function getFleetMembershipModel(connection) {
  return connection.models.FleetMembership ||
    connection.model("FleetMembership", fleetMembershipSchema);
};
