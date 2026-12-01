const { connectFleetDatabase } = require("../../services/fleet/database");

const getFleetIdentityModel = require("../../models/fleet/FleetIdentity");
const getFleetMembershipModel = require("../../models/fleet/FleetMembership");
const getOrganisationModel = require("../../models/fleet/Organisation");


async function requireFleetIdentity(req, res, next) {
  const fleetIdentity = req.session?.fleetIdentity;

  if (!fleetIdentity?.id) {
    return res.status(401).json({
      success: false,
      error: "Fleet authentication required."
    });
  }

  try {
    const connection = await connectFleetDatabase();

    const FleetIdentity = getFleetIdentityModel(connection);

    const identity = await FleetIdentity.findById(
      fleetIdentity.id
    ).select("_id name email status");

    if (!identity || identity.status !== "active") {
      return res.status(401).json({
        success: false,
        error: "Fleet account is unavailable. Please log in again."
      });
    }

    req.fleetIdentity = {
      id: identity._id.toString(),
      name: identity.name,
      email: identity.email
    };

    return next();
  } catch (error) {
    console.error("[Fleet Authorisation] Identity check failed:", error.message);

    return res.status(503).json({
      success: false,
      error: "Fleet authorisation service temporarily unavailable."
    });
  }
}

async function requireFleetOrganisation(req, res, next) {
  const organisationId = req.headers["x-fleet-organisation-id"];

if (!organisationId) {
  return res.status(400).json({
    success: false,
    error: "Fleet organisation selection is required."
  });
}

if (
  typeof organisationId !== "string" ||
  !/^[a-fA-F0-9]{24}$/.test(organisationId)
) {
  return res.status(400).json({
    success: false,
    error: "Invalid Fleet organisation ID."
  });
}

  try {
    const connection = await connectFleetDatabase();

    const FleetMembership = getFleetMembershipModel(connection);
    const Organisation = getOrganisationModel(connection);

    const membership = await FleetMembership.findOne({
      identityId: req.fleetIdentity.id,
      organisationId,
      status: "active"
    }).lean();

    if (!membership) {
      return res.status(403).json({
        success: false,
        error: "You do not have access to this organisation."
      });
    }

    const organisation = await Organisation.findById(
      organisationId
    ).lean();

    if (!organisation || organisation.status !== "active") {
      return res.status(403).json({
        success: false,
        error: "This organisation is not currently active."
      });
    }

    req.fleetOrganisation = {
      id: organisation._id.toString(),
      name: organisation.name,
      type: organisation.organisationType,
      role: membership.role
    };

    return next();
  } catch (error) {
    console.error(
      "[Fleet Authorisation] Organisation check failed:",
      error.message
    );

    return res.status(503).json({
      success: false,
      error: "Fleet organisation authorisation temporarily unavailable."
    });
  }
}
function requireFleetRole(...allowedRoles) {
  return (req, res, next) => {
    const role = req.fleetOrganisation?.role;

    if (!role || !allowedRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        error: "You do not have permission to perform this action."
      });
    }

    return next();
  };
}
module.exports = {
  requireFleetIdentity,
  requireFleetOrganisation,
  requireFleetRole
};