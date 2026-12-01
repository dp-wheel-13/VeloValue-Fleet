
const mongoose = require("mongoose");

const VERCEL_ENV = process.env.VERCEL_ENV || "development";

const IS_PRODUCTION = VERCEL_ENV === "production";

let fleetConnection = null;
let fleetConnectionPromise = null;

async function connectFleetDatabase() {
  if (fleetConnection?.readyState === 1) {
    return fleetConnection;
  }

  const FLEET_MONGO_URI = IS_PRODUCTION
    ? process.env.MONGO_URI_FLEET_PROD
    : process.env.MONGO_URI_FLEET_DEV;

  if (!FLEET_MONGO_URI) {
    throw new Error(`Missing Fleet MongoDB URI for ${VERCEL_ENV}`);
  }

  if (!fleetConnectionPromise) {
    fleetConnection = mongoose.createConnection();

    fleetConnectionPromise = fleetConnection
      .openUri(FLEET_MONGO_URI, {
        serverSelectionTimeoutMS: 7000
      })
      .then(() => {
        console.log(
          "[Fleet MongoDB] Connected:",
          fleetConnection.name
        );

        return fleetConnection;
      })
      .catch((error) => {
        fleetConnection = null;
        fleetConnectionPromise = null;
        throw error;
      });
  }

  return fleetConnectionPromise;
}

module.exports = {
  connectFleetDatabase
};
