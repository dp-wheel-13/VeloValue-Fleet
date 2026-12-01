const express = require("express");

const {
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole
} = require("../../middleware/fleet/authorisation");

const { connectFleetDatabase } = require("../../services/fleet/database");
const getMaintenanceModel = require("../../models/fleet/Maintenance");
const getVehicleModel = require("../../models/fleet/Vehicle");

const router = express.Router();

const TYPES = [
  "routine_service",
  "oil_change",
  "tyres",
  "brakes",
  "repair",
  "inspection",
  "other"
];

const STATUSES = [
  "scheduled",
  "in_progress",
  "completed",
  "cancelled"
];

const isValidId = id => /^[a-fA-F0-9]{24}$/.test(id);

async function validateVehicle(Vehicle, vehicleId, organisationId) {
  if (!vehicleId || !isValidId(vehicleId)) {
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

function validOptionalNumber(value) {
  return value === undefined ||
    value === null ||
    value === "" ||
    (Number.isFinite(Number(value)) && Number(value) >= 0);
}

function validDate(value) {
  return Boolean(value) && Number.isFinite(Date.parse(value));
}

// GET /fleet/api/maintenance
router.get(
  "/",
  requireFleetIdentity,
  requireFleetOrganisation,
  async (req, res) => {
    try {
      const connection = await connectFleetDatabase();
      const Maintenance = getMaintenanceModel(connection);

      const records = await Maintenance.find({
        organisationId: req.fleetOrganisation.id
      })
        .sort({ scheduledDate: -1, createdAt: -1 })
        .populate("vehicleId", "registrationNumber make model")
        .lean();

      return res.json({
        success: true,
        count: records.length,
        maintenance: records
      });
    } catch (error) {
      console.error("[Fleet Maintenance] List failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to retrieve Fleet maintenance records."
      });
    }
  }
);

// POST /fleet/api/maintenance
router.post(
  "/",
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole("owner", "admin", "manager"),
  async (req, res) => {
    try {
      const {
        vehicleId,
        type,
        description,
        status,
        scheduledDate,
        completedDate,
        mileage,
        cost,
        supplier,
        referenceNumber,
        notes
      } = req.body || {};

      if (!TYPES.includes(type)) {
        return res.status(400).json({
          success: false,
          error: "Select a valid maintenance type."
        });
      }

      if (!description || !String(description).trim()) {
        return res.status(400).json({
          success: false,
          error: "A maintenance description is required."
        });
      }

      if (status !== undefined && !STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          error: "Select a valid maintenance status."
        });
      }

      if (!validDate(scheduledDate)) {
        return res.status(400).json({
          success: false,
          error: "A valid scheduled date is required."
        });
      }

      if (
        completedDate !== undefined &&
        completedDate !== null &&
        completedDate !== "" &&
        !validDate(completedDate)
      ) {
        return res.status(400).json({
          success: false,
          error: "Enter a valid completion date."
        });
      }

      if (!validOptionalNumber(mileage) || !validOptionalNumber(cost)) {
        return res.status(400).json({
          success: false,
          error: "Mileage and cost must be non-negative numbers."
        });
      }

      const connection = await connectFleetDatabase();
      const Maintenance = getMaintenanceModel(connection);
      const Vehicle = getVehicleModel(connection);

      const validVehicleId = await validateVehicle(
        Vehicle,
        vehicleId,
        req.fleetOrganisation.id
      );

      const record = await Maintenance.create({
        organisationId: req.fleetOrganisation.id,
        vehicleId: validVehicleId,
        type,
        description: String(description).trim(),
        status: status || "scheduled",
        scheduledDate: new Date(scheduledDate),
        completedDate: completedDate ? new Date(completedDate) : null,
        mileage: mileage === "" || mileage === undefined || mileage === null
          ? null
          : Number(mileage),
        cost: cost === "" || cost === undefined || cost === null
          ? 0
          : Number(cost),
        supplier,
        referenceNumber,
        notes
      });

      return res.status(201).json({
        success: true,
        message: "Maintenance record created successfully.",
        maintenance: record
      });
    } catch (error) {
      if (error.message === "INVALID_VEHICLE_ID") {
        return res.status(400).json({
          success: false,
          error: "Select a valid vehicle."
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
          error: "Invalid maintenance information."
        });
      }

      console.error("[Fleet Maintenance] Create failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to create Fleet maintenance record."
      });
    }
  }
);

// PUT /fleet/api/maintenance/:id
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
          error: "Invalid maintenance record ID."
        });
      }

      const allowedFields = [
        "vehicleId",
        "type",
        "description",
        "status",
        "scheduledDate",
        "completedDate",
        "mileage",
        "cost",
        "supplier",
        "referenceNumber",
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
          error: "No valid maintenance fields provided for update."
        });
      }

      if (
        updates.type !== undefined &&
        !TYPES.includes(updates.type)
      ) {
        return res.status(400).json({
          success: false,
          error: "Select a valid maintenance type."
        });
      }

      if (
        updates.status !== undefined &&
        !STATUSES.includes(updates.status)
      ) {
        return res.status(400).json({
          success: false,
          error: "Select a valid maintenance status."
        });
      }

      if (
        updates.description !== undefined &&
        !String(updates.description).trim()
      ) {
        return res.status(400).json({
          success: false,
          error: "A maintenance description is required."
        });
      }

      if (
        updates.scheduledDate !== undefined &&
        !validDate(updates.scheduledDate)
      ) {
        return res.status(400).json({
          success: false,
          error: "A valid scheduled date is required."
        });
      }

      if (
        updates.completedDate !== undefined &&
        updates.completedDate !== null &&
        updates.completedDate !== "" &&
        !validDate(updates.completedDate)
      ) {
        return res.status(400).json({
          success: false,
          error: "Enter a valid completion date."
        });
      }

      if (
        (updates.mileage !== undefined && !validOptionalNumber(updates.mileage)) ||
        (updates.cost !== undefined && !validOptionalNumber(updates.cost))
      ) {
        return res.status(400).json({
          success: false,
          error: "Mileage and cost must be non-negative numbers."
        });
      }

      const connection = await connectFleetDatabase();
      const Maintenance = getMaintenanceModel(connection);
      const Vehicle = getVehicleModel(connection);

      if (updates.vehicleId !== undefined) {
        updates.vehicleId = await validateVehicle(
          Vehicle,
          updates.vehicleId,
          req.fleetOrganisation.id
        );
      }

      if (updates.description !== undefined) {
        updates.description = String(updates.description).trim();
      }

      if (updates.scheduledDate !== undefined) {
        updates.scheduledDate = new Date(updates.scheduledDate);
      }

      if (updates.completedDate !== undefined) {
        updates.completedDate = updates.completedDate
          ? new Date(updates.completedDate)
          : null;
      }

      for (const field of ["mileage", "cost"]) {
        if (updates[field] !== undefined) {
          updates[field] =
            updates[field] === "" || updates[field] === null
              ? (field === "mileage" ? null : 0)
              : Number(updates[field]);
        }
      }

      const record = await Maintenance.findOneAndUpdate(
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

      if (!record) {
        return res.status(404).json({
          success: false,
          error: "Maintenance record not found."
        });
      }

      return res.json({
        success: true,
        message: "Maintenance record updated successfully.",
        maintenance: record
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
          error: "Invalid maintenance information."
        });
      }

      console.error("[Fleet Maintenance] Update failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to update Fleet maintenance record."
      });
    }
  }
);

// DELETE /fleet/api/maintenance/:id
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
          error: "Invalid maintenance record ID."
        });
      }

      const connection = await connectFleetDatabase();
      const Maintenance = getMaintenanceModel(connection);

      const record = await Maintenance.findOneAndDelete({
        _id: req.params.id,
        organisationId: req.fleetOrganisation.id
      });

      if (!record) {
        return res.status(404).json({
          success: false,
          error: "Maintenance record not found."
        });
      }

      return res.json({
        success: true,
        message: "Maintenance record deleted successfully."
      });
    } catch (error) {
      console.error("[Fleet Maintenance] Delete failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to delete Fleet maintenance record."
      });
    }
  }
);

module.exports = router;
