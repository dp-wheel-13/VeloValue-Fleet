const express = require("express");
const { rateLimit } = require("express-rate-limit");
const {
  registerFleetOrganisation,
  loginFleetIdentity,
  getFleetAccessContext
} = require("../../services/fleet/auth");

const router = express.Router();

const fleetLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many Fleet login attempts. Please try again later."
  }
});

const fleetRegisterLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many Fleet registration attempts. Please try again later."
  }
});

router.post("/register", fleetRegisterLimiter, async (req, res) => {
  try {
    const result = await registerFleetOrganisation({
      name: req.body.name,
      email: req.body.email,
      password: req.body.password,
      organisationName: req.body.organisationName,
      organisationType: req.body.organisationType,
      legalName: req.body.legalName,
      vatNumber: req.body.vatNumber,
      country: req.body.country
    });

    return res.status(201).json({
      success: true,
      message: "Fleet organisation registered successfully.",
      data: result
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        error: "An account with this email already exists."
      });
    }

    if (
      error.message.includes("required") ||
      error.message.includes("at least 10 characters") ||
      error.name === "ValidationError"
    ) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    console.error("[Fleet Registration] Error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Registration could not be completed. Please try again."
    });
  }
});

router.post("/login", fleetLoginLimiter, async (req, res) => {
  try {
    const identity = await loginFleetIdentity({
      email: req.body.email,
      password: req.body.password
    });

    // Regenerate the session to prevent session fixation.
    req.session.regenerate((regenerateError) => {
      if (regenerateError) {
        console.error("[Fleet Login] Session regeneration failed:", regenerateError.message);

        return res.status(500).json({
          success: false,
          error: "Login could not be completed. Please try again."
        });
      }

      req.session.fleetIdentity = {
        id: identity.identityId.toString(),
        name: identity.name,
        email: identity.email
      };

      req.session.save((saveError) => {
        if (saveError) {
          console.error("[Fleet Login] Session save failed:", saveError.message);

          return res.status(500).json({
            success: false,
            error: "Login could not be completed. Please try again."
          });
        }

        return res.status(200).json({
          success: true,
          message: "Fleet login successful.",
          data: {
            name: identity.name,
            email: identity.email
          }
        });
      });
    });
  } catch (error) {
    if (
      error.message === "Invalid email or password."
    ) {
      return res.status(401).json({
        success: false,
        error: "Invalid email or password."
      });
    }

    if (error.message === "This Fleet account is suspended.") {
      return res.status(403).json({
        success: false,
        error: error.message
      });
    }

    if (error.message.includes("required")) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    console.error("[Fleet Login] Error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Login could not be completed. Please try again."
    });
  }
});


router.post("/logout", (req, res) => {
  if (!req.session) {
    return res.status(200).json({
      success: true,
      message: "Already logged out."
    });
  }

  req.session.destroy((error) => {
    if (error) {
      console.error("[Fleet Logout] Error:", error.message);

      return res.status(500).json({
        success: false,
        error: "Logout could not be completed. Please try again."
      });
    }

    res.clearCookie("velovalue_fleet.sid", {
      path: "/fleet",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.VERCEL_ENV === "production"
    });

    return res.status(200).json({
      success: true,
      message: "Fleet logout successful."
    });
  });
});

router.get("/me", async (req, res) => {
  const fleetIdentity = req.session?.fleetIdentity;

  if (!fleetIdentity?.id) {
    return res.status(401).json({
      success: false,
      authenticated: false,
      error: "Not authenticated."
    });
  }

  try {
    const organisations = await getFleetAccessContext(
      fleetIdentity.id
    );

    return res.status(200).json({
      success: true,
      authenticated: true,
      data: {
        id: fleetIdentity.id,
        name: fleetIdentity.name,
        email: fleetIdentity.email,
        organisations
      }
    });
  } catch (error) {
    console.error("[Fleet Session] Context lookup failed:", error.message);

    return res.status(500).json({
      success: false,
      error: "Could not retrieve Fleet account information."
    });
  }
});

module.exports = router;