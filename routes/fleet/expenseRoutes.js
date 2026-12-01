const express = require("express");

const {
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole
} = require("../../middleware/fleet/authorisation");

const { connectFleetDatabase } = require("../../services/fleet/database");
const getExpenseModel = require("../../models/fleet/Expense");
const getVehicleModel = require("../../models/fleet/Vehicle");

const router = express.Router();

const CATEGORIES = [
  "fuel",
  "insurance",
  "maintenance",
  "repairs",
  "tyres",
  "tax",
  "tolls",
  "parking",
  "other"
];

const isValidId = id => /^[a-fA-F0-9]{24}$/.test(id);

async function validateVehicle(Vehicle, vehicleId, organisationId) {
  if (!vehicleId) return null;

  if (!isValidId(vehicleId)) {
    throw new Error("INVALID_VEHICLE_ID");
  }

  const vehicle = await Vehicle.findOne({
    _id: vehicleId,
    organisationId
  }).select("_id");

  if (!vehicle) {
    throw new Error("VEHICLE_NOT_FOUND");
  }

  return vehicle._id;
}


// GET /fleet/api/expenses
router.get(
  "/",
  requireFleetIdentity,
  requireFleetOrganisation,
  async (req, res) => {
    try {
      const connection = await connectFleetDatabase();
      const Expense = getExpenseModel(connection);

      const expenses = await Expense.find({
        organisationId: req.fleetOrganisation.id
      })
        .sort({ expenseDate: -1, createdAt: -1 })
        .populate("vehicleId", "registrationNumber make model")
        .lean();

      return res.json({
        success: true,
        count: expenses.length,
        expenses
      });
    } catch (error) {
      console.error("[Fleet Expenses] List failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to retrieve Fleet expenses."
      });
    }
  }
);


// POST /fleet/api/expenses
router.post(
  "/",
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole("owner", "admin", "manager"),
  async (req, res) => {
    try {
      const {
        vehicleId,
        category,
        amount,
        expenseDate,
        supplier,
        referenceNumber,
        mileage,
        notes
      } = req.body || {};

      if (!CATEGORIES.includes(category)) {
        return res.status(400).json({
          success: false,
          error: "Select a valid expense category."
        });
      }

      if (
        amount === "" ||
        !Number.isFinite(Number(amount)) ||
        Number(amount) <= 0
      ) {
        return res.status(400).json({
          success: false,
          error: "Amount must be greater than zero."
        });
      }

      if (!expenseDate || !Number.isFinite(Date.parse(expenseDate))) {
        return res.status(400).json({
          success: false,
          error: "A valid expense date is required."
        });
      }

      if (
        mileage !== undefined &&
        mileage !== null &&
        mileage !== "" &&
        (!Number.isFinite(Number(mileage)) || Number(mileage) < 0)
      ) {
        return res.status(400).json({
          success: false,
          error: "Mileage must be a valid non-negative number."
        });
      }

      const connection = await connectFleetDatabase();
      const Expense = getExpenseModel(connection);
      const Vehicle = getVehicleModel(connection);

      const validVehicleId = await validateVehicle(
        Vehicle,
        vehicleId,
        req.fleetOrganisation.id
      );

      const expense = await Expense.create({
        organisationId: req.fleetOrganisation.id,
        vehicleId: validVehicleId,
        category,
        amount: Number(amount),
        expenseDate: new Date(expenseDate),
        supplier,
        referenceNumber,
        mileage: mileage === "" || mileage === undefined || mileage === null
          ? null
          : Number(mileage),
        notes
      });

      return res.status(201).json({
        success: true,
        message: "Expense created successfully.",
        expense
      });
    } catch (error) {
      if (error.message === "INVALID_VEHICLE_ID") {
        return res.status(400).json({
          success: false,
          error: "Invalid vehicle ID."
        });
      }

      if (error.message === "VEHICLE_NOT_FOUND") {
        return res.status(400).json({
          success: false,
          error: "The selected vehicle does not belong to this organisation."
        });
      }

      if (
        error.name === "ValidationError" ||
        error.name === "CastError"
      ) {
        return res.status(400).json({
          success: false,
          error: "Invalid expense information."
        });
      }

      console.error("[Fleet Expenses] Create failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to create Fleet expense."
      });
    }
  }
);


// PUT /fleet/api/expenses/:id
router.put(
  "/:id",
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole("owner", "admin", "manager"),
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        return res.status(400).json({
          success: false,
          error: "Invalid expense ID."
        });
      }

      const allowedFields = [
        "vehicleId",
        "category",
        "amount",
        "expenseDate",
        "supplier",
        "referenceNumber",
        "mileage",
        "notes"
      ];

      const updates = {};

      for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
          updates[field] = req.body[field];
        }
      }

      if (!Object.keys(updates).length) {
        return res.status(400).json({
          success: false,
          error: "No valid expense fields provided for update."
        });
      }

      if (
        updates.category !== undefined &&
        !CATEGORIES.includes(updates.category)
      ) {
        return res.status(400).json({
          success: false,
          error: "Select a valid expense category."
        });
      }

      if (
        updates.amount !== undefined &&
        (
          updates.amount === "" ||
          !Number.isFinite(Number(updates.amount)) ||
          Number(updates.amount) <= 0
        )
      ) {
        return res.status(400).json({
          success: false,
          error: "Amount must be greater than zero."
        });
      }

      if (
        updates.expenseDate !== undefined &&
        (!updates.expenseDate || !Number.isFinite(Date.parse(updates.expenseDate)))
      ) {
        return res.status(400).json({
          success: false,
          error: "A valid expense date is required."
        });
      }

      if (
        updates.mileage !== undefined &&
        updates.mileage !== null &&
        updates.mileage !== "" &&
        (!Number.isFinite(Number(updates.mileage)) || Number(updates.mileage) < 0)
      ) {
        return res.status(400).json({
          success: false,
          error: "Mileage must be a valid non-negative number."
        });
      }

      const connection = await connectFleetDatabase();
      const Expense = getExpenseModel(connection);
      const Vehicle = getVehicleModel(connection);

      if (updates.vehicleId !== undefined) {
        updates.vehicleId = await validateVehicle(
          Vehicle,
          updates.vehicleId,
          req.fleetOrganisation.id
        );
      }

      if (updates.amount !== undefined) {
        updates.amount = Number(updates.amount);
      }

      if (updates.expenseDate !== undefined) {
        updates.expenseDate = new Date(updates.expenseDate);
      }

      if (updates.mileage !== undefined) {
        updates.mileage =
          updates.mileage === "" || updates.mileage === null
            ? null
            : Number(updates.mileage);
      }

      const expense = await Expense.findOneAndUpdate(
        {
          _id: req.params.id,
          organisationId: req.fleetOrganisation.id
        },
        { $set: updates },
        {
          new: true,
          runValidators: true
        }
      );

      if (!expense) {
        return res.status(404).json({
          success: false,
          error: "Expense not found."
        });
      }

      return res.json({
        success: true,
        message: "Expense updated successfully.",
        expense
      });
    } catch (error) {
      if (error.message === "INVALID_VEHICLE_ID") {
        return res.status(400).json({
          success: false,
          error: "Invalid vehicle ID."
        });
      }

      if (error.message === "VEHICLE_NOT_FOUND") {
        return res.status(400).json({
          success: false,
          error: "The selected vehicle does not belong to this organisation."
        });
      }

      if (
        error.name === "ValidationError" ||
        error.name === "CastError"
      ) {
        return res.status(400).json({
          success: false,
          error: "Invalid expense information."
        });
      }

      console.error("[Fleet Expenses] Update failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to update Fleet expense."
      });
    }
  }
);


// DELETE /fleet/api/expenses/:id
router.delete(
  "/:id",
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole("owner", "admin", "manager"),
  async (req, res) => {
    try {
      if (!isValidId(req.params.id)) {
        return res.status(400).json({
          success: false,
          error: "Invalid expense ID."
        });
      }

      const connection = await connectFleetDatabase();
      const Expense = getExpenseModel(connection);

      const expense = await Expense.findOneAndDelete({
        _id: req.params.id,
        organisationId: req.fleetOrganisation.id
      });

      if (!expense) {
        return res.status(404).json({
          success: false,
          error: "Expense not found."
        });
      }

      return res.json({
        success: true,
        message: "Expense deleted successfully."
      });
    } catch (error) {
      console.error("[Fleet Expenses] Delete failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to delete Fleet expense."
      });
    }
  }
);


module.exports = router;
