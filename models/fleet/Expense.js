const mongoose = require("mongoose");

const expenseSchema = new mongoose.Schema(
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
      default: null,
      index: true
    },

    category: {
      type: String,
      enum: [
        "fuel",
        "insurance",
        "maintenance",
        "repairs",
        "tyres",
        "tax",
        "tolls",
        "parking",
        "other"
      ],
      required: true
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01
    },

    expenseDate: {
      type: Date,
      required: true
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

    mileage: {
      type: Number,
      min: 0,
      default: null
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

expenseSchema.index({
  organisationId: 1,
  expenseDate: -1
});

expenseSchema.index({
  organisationId: 1,
  category: 1
});

module.exports = function getExpenseModel(connection) {
  return connection.models.Expense ||
    connection.model("Expense", expenseSchema);
};
