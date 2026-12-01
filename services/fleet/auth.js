const bcrypt = require("bcryptjs");

const { connectFleetDatabase } = require("./database");

const getFleetIdentityModel = require("../../models/fleet/FleetIdentity");
const getFleetMembershipModel = require("../../models/fleet/FleetMembership");
const getOrganisationModel = require("../../models/fleet/Organisation");


async function registerFleetOrganisation({
  name,
  email,
  password,
  organisationName,
  organisationType,
  legalName = "",
  vatNumber = "",
  country = "IT"
}) {
  if (
    !name ||
    !email ||
    typeof password !== "string" ||
    !organisationName
  ) {
    throw new Error("All required registration fields must be provided.");
  }

  const normalisedName = String(name).trim();
  const normalisedEmail = String(email).trim().toLowerCase();
  const normalisedOrganisationName = String(organisationName).trim();

  if (!normalisedName || !normalisedEmail || !normalisedOrganisationName) {
    throw new Error("Name, email and organisation name cannot be empty.");
  }

  if (password.length < 10) {
    throw new Error("Password must contain at least 10 characters.");
  }

  const connection = await connectFleetDatabase();

  const FleetIdentity = getFleetIdentityModel(connection);
  const FleetMembership = getFleetMembershipModel(connection);
  const Organisation = getOrganisationModel(connection);

  const hashedPassword = await bcrypt.hash(password, 12);

  const dbSession = await connection.startSession();

  let registrationResult;

  try {
    await dbSession.withTransaction(async () => {
      const existingIdentity = await FleetIdentity.findOne({
        email: normalisedEmail
      }).session(dbSession);

      if (existingIdentity) {
        throw new Error("An account with this email already exists.");
      }

      const [identity] = await FleetIdentity.create(
        [{
          name: normalisedName,
          email: normalisedEmail,
          password: hashedPassword
        }],
        { session: dbSession }
      );

      const [organisation] = await Organisation.create(
        [{
          name: normalisedOrganisationName,
          legalName,
          vatNumber,
          country,
          organisationType,
          status: "pending"
        }],
        { session: dbSession }
      );

      await FleetMembership.create(
        [{
          identityId: identity._id,
          organisationId: organisation._id,
          role: "owner",
          status: "active"
        }],
        { session: dbSession }
      );

      registrationResult = {
        identityId: identity._id,
        organisationId: organisation._id,
        email: identity.email
      };
    });

    return registrationResult;
  } finally {
    await dbSession.endSession();
  }
}


async function loginFleetIdentity({ email, password }) {
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    throw new Error("Email and password are required.");
  }

  const connection = await connectFleetDatabase();
  const FleetIdentity = getFleetIdentityModel(connection);

  const normalisedEmail = email.trim().toLowerCase();

  const identity = await FleetIdentity.findOne({
    email: normalisedEmail
  });

  if (!identity || !identity.password) {
    throw new Error("Invalid email or password.");
  }

  if (identity.status !== "active") {
    throw new Error("This Fleet account is suspended.");
  }

  const passwordMatches = await bcrypt.compare(
    password,
    identity.password
  );

  if (!passwordMatches) {
    throw new Error("Invalid email or password.");
  }

  return {
    identityId: identity._id,
    name: identity.name,
    email: identity.email
  };
}
async function getFleetAccessContext(identityId) {
  const connection = await connectFleetDatabase();

  const FleetMembership = getFleetMembershipModel(connection);
  const Organisation = getOrganisationModel(connection);

  const memberships = await FleetMembership.find({
    identityId,
    status: "active"
  }).lean();

  const accessContext = [];

  for (const membership of memberships) {
    const organisation = await Organisation.findById(
      membership.organisationId
    ).lean();

    if (!organisation) {
      continue;
    }

    accessContext.push({
      organisationId: organisation._id.toString(),
      organisationName: organisation.name,
      organisationType: organisation.organisationType,
      organisationStatus: organisation.status,
      role: membership.role,
      membershipStatus: membership.status,
      canAccessDashboard: organisation.status === "active"
    });
  }

  return accessContext;
}

module.exports = {
  registerFleetOrganisation,
  loginFleetIdentity,
  getFleetAccessContext
};
