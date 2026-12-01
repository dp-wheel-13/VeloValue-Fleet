
const express = require("express");

const {
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole
} = require("../../middleware/fleet/authorisation");

const { connectFleetDatabase } = require("../../services/fleet/database");
const getVehicleModel = require("../../models/fleet/Vehicle");

const router = express.Router();


// GET /fleet/api/vehicles
// List vehicles belonging to the selected organisation.
router.get(
  "/",
  requireFleetIdentity,
  requireFleetOrganisation,
  async (req, res) => {
    try {
      const connection = await connectFleetDatabase();
      const Vehicle = getVehicleModel(connection);

      const vehicles = await Vehicle.find({
        organisationId: req.fleetOrganisation.id
      })
        .sort({ createdAt: -1 })
        .lean();

      return res.json({
        success: true,
        organisation: req.fleetOrganisation,
        count: vehicles.length,
        vehicles
      });
    } catch (error) {
      console.error("[Fleet Vehicles] List failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to retrieve Fleet vehicles."
      });
    }
  }
);


// POST /fleet/api/vehicles
// Add a vehicle to the selected organisation.
router.post(
  "/",
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole("owner", "admin", "manager"),
  async (req, res) => {
    try {
      const {
        registrationNumber,
        vin,
        make,
        model,
        version,
        fuelType,
        transmission,
        vehicleType,
        acquisitionDate,
        acquisitionCost,
        currentMileage,
        status
      } = req.body || {};

      // Required fields
      if (
        typeof registrationNumber !== "string" ||
        !registrationNumber.trim() ||
        typeof make !== "string" ||
        !make.trim() ||
        typeof model !== "string" ||
        !model.trim()
      ) {
        return res.status(400).json({
          success: false,
          error: "Registration number, make and model are required."
        });
      }

      // Acquisition cost validation
      if (
        acquisitionCost !== undefined &&
        (
          acquisitionCost === "" ||
          !Number.isFinite(Number(acquisitionCost)) ||
          Number(acquisitionCost) < 0
        )
      ) {
        return res.status(400).json({
          success: false,
          error: "Acquisition cost must be a valid non-negative number."
        });
      }

      // Mileage validation
      if (
        currentMileage !== undefined &&
        (
          currentMileage === "" ||
          !Number.isFinite(Number(currentMileage)) ||
          Number(currentMileage) < 0
        )
      ) {
        return res.status(400).json({
          success: false,
          error: "Current mileage must be a valid non-negative number."
        });
      }

      const connection = await connectFleetDatabase();
      const Vehicle = getVehicleModel(connection);

      const vehicle = await Vehicle.create({
        organisationId: req.fleetOrganisation.id,
        registrationNumber,
        vin,
        make,
        model,
        version,
        fuelType,
        transmission,
        vehicleType,
        acquisitionDate,
        acquisitionCost,
        currentMileage,
        status
      });

      return res.status(201).json({
        success: true,
        message: "Vehicle added successfully.",
        vehicle
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          error: "A vehicle with this registration number or VIN already exists in this organisation."
        });
      }

      if (
        error.name === "ValidationError" ||
        error.name === "CastError"
      ) {
        return res.status(400).json({
          success: false,
          error: "Invalid vehicle information."
        });
      }

      console.error("[Fleet Vehicles] Create failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to add Fleet vehicle."
      });
    }
  }
);


// GET /fleet/api/vehicles/:id
// Retrieve one vehicle belonging to the selected organisation.
router.get(
  "/:id",
  requireFleetIdentity,
  requireFleetOrganisation,
  async (req, res) => {
    try {
      if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
        return res.status(400).json({
          success: false,
          error: "Invalid vehicle ID."
        });
      }

      const connection = await connectFleetDatabase();
      const Vehicle = getVehicleModel(connection);

      const vehicle = await Vehicle.findOne({
        _id: req.params.id,
        organisationId: req.fleetOrganisation.id
      }).lean();

      if (!vehicle) {
        return res.status(404).json({
          success: false,
          error: "Vehicle not found."
        });
      }

      return res.json({
        success: true,
        vehicle
      });
    } catch (error) {
      console.error("[Fleet Vehicles] Retrieve failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to retrieve Fleet vehicle."
      });
    }
  }
);


// PUT /fleet/api/vehicles/:id
// Update a vehicle belonging to the selected organisation.
router.put(
  "/:id",
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole("owner", "admin", "manager"),
  async (req, res) => {
    try {
      if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
        return res.status(400).json({
          success: false,
          error: "Invalid vehicle ID."
        });
      }

      const allowedFields = [
        "registrationNumber",
        "vin",
        "make",
        "model",
        "version",
        "fuelType",
        "transmission",
        "vehicleType",
        "acquisitionDate",
        "acquisitionCost",
        "currentMileage",
        "status"
      ];

      const updates = {};

      for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
          updates[field] = req.body[field];
        }
      }

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({
          success: false,
          error: "No valid vehicle fields provided for update."
        });
      }

      // Registration number validation
      if (
        updates.registrationNumber !== undefined &&
        (
          typeof updates.registrationNumber !== "string" ||
          !updates.registrationNumber.trim()
        )
      ) {
        return res.status(400).json({
          success: false,
          error: "Registration number cannot be empty."
        });
      }

      // Make validation
      if (
        updates.make !== undefined &&
        (
          typeof updates.make !== "string" ||
          !updates.make.trim()
        )
      ) {
        return res.status(400).json({
          success: false,
          error: "Make cannot be empty."
        });
      }

      // Model validation
      if (
        updates.model !== undefined &&
        (
          typeof updates.model !== "string" ||
          !updates.model.trim()
        )
      ) {
        return res.status(400).json({
          success: false,
          error: "Model cannot be empty."
        });
      }

      // Numeric field validation
      for (const field of ["acquisitionCost", "currentMileage"]) {
        if (
          updates[field] !== undefined &&
          (
            updates[field] === "" ||
            !Number.isFinite(Number(updates[field])) ||
            Number(updates[field]) < 0
          )
        ) {
          return res.status(400).json({
            success: false,
            error: `${field} must be a valid non-negative number.`
          });
        }
      }

      const connection = await connectFleetDatabase();
      const Vehicle = getVehicleModel(connection);

      const vehicle = await Vehicle.findOneAndUpdate(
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

      if (!vehicle) {
        return res.status(404).json({
          success: false,
          error: "Vehicle not found."
        });
      }

      return res.json({
        success: true,
        message: "Vehicle updated successfully.",
        vehicle
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          error: "A vehicle with this registration number or VIN already exists in this organisation."
        });
      }

      if (
        error.name === "ValidationError" ||
        error.name === "CastError"
      ) {
        return res.status(400).json({
          success: false,
          error: "Invalid vehicle information."
        });
      }

      console.error("[Fleet Vehicles] Update failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to update Fleet vehicle."
      });
    }
  }
);


// DELETE /fleet/api/vehicles/:id
// Delete a vehicle belonging to the selected organisation.
router.delete(
  "/:id",
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole("owner", "admin", "manager"),
  async (req, res) => {
    try {
      if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
        return res.status(400).json({
          success: false,
          error: "Invalid vehicle ID."
        });
      }

      const connection = await connectFleetDatabase();
      const Vehicle = getVehicleModel(connection);

      const vehicle = await Vehicle.findOneAndDelete({
        _id: req.params.id,
        organisationId: req.fleetOrganisation.id
      });

      if (!vehicle) {
        return res.status(404).json({
          success: false,
          error: "Vehicle not found."
        });
      }

      return res.json({
        success: true,
        message: "Vehicle deleted successfully."
      });
    } catch (error) {
      console.error("[Fleet Vehicles] Delete failed:", error.message);

      return res.status(500).json({
        success: false,
        error: "Unable to delete Fleet vehicle."
      });
    }
  }
);


module.exports = router;
