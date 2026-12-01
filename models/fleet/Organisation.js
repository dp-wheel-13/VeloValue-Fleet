
const mongoose = require("mongoose");

const organisationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    legalName: {
      type: String,
      trim: true,
      default: ""
    },

    vatNumber: {
      type: String,
      trim: true,
      default: ""
    },

    country: {
      type: String,
      default: "IT"
    },

    organisationType: {
      type: String,
      enum: [
        "rental",
        "corporate",
        "leasing",
        "logistics"
      ],
      required: true
    },

    status: {
      type: String,
      enum: ["active", "suspended", "pending"],
      default: "pending"
    }
  },
  {
    timestamps: true
  }
);

module.exports = function getOrganisationModel(connection) {
  return connection.models.Organisation ||
    connection.model("Organisation", organisationSchema);
};
