
const session = require("express-session");
const MongoStore = require("connect-mongo").default;

const { connectFleetDatabase } = require("./database");

const VERCEL_ENV = process.env.VERCEL_ENV || "development";
const IS_PRODUCTION = VERCEL_ENV === "production";

let fleetSessionMiddleware = null;
let fleetSessionPromise = null;

async function initializeFleetSession() {
  if (fleetSessionMiddleware) {
    return fleetSessionMiddleware;
  }

  const FLEET_SESSION_SECRET = IS_PRODUCTION
    ? process.env.FLEET_SESSION_SECRET_PROD
    : process.env.FLEET_SESSION_SECRET_DEV;

  if (!FLEET_SESSION_SECRET) {
    throw new Error(`Missing Fleet session secret for ${VERCEL_ENV}`);
  }

  if (!fleetSessionPromise) {
    fleetSessionPromise = (async () => {
      const connection = await connectFleetDatabase();

      const store = MongoStore.create({
        client: connection.getClient(),
        dbName: connection.name,
        collectionName: "sessions",
        ttl: 14 * 24 * 60 * 60
      });

      await store.collectionP;

      const middleware = session({
        name: "velovalue_fleet.sid",
        secret: FLEET_SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        store,
        cookie: {
          httpOnly: true,
          sameSite: "lax",
          secure: IS_PRODUCTION,
          maxAge: 14 * 24 * 60 * 60 * 1000,
          path: "/fleet"
        }
      });

      fleetSessionMiddleware = middleware;

      console.log("[Fleet Session] Store ready");

      return middleware;
    })().catch((error) => {
      fleetSessionPromise = null;
      fleetSessionMiddleware = null;
      throw error;
    });
  }

  return fleetSessionPromise;
}

module.exports = {
  initializeFleetSession
};
