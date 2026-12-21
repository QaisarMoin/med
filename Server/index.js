// local code 

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const session = require("express-session");
const { rateLimit } = require("express-rate-limit");
require("dotenv").config();

// Ensure CLIENT_URL is normalized without trailing slash or path (e.g. if configured as http://localhost:8082/login)
if (process.env.CLIENT_URL) {
  try {
    const parsedClientUrl = new URL(process.env.CLIENT_URL);
    process.env.CLIENT_URL = parsedClientUrl.origin;
  } catch (_) {
    process.env.CLIENT_URL = process.env.CLIENT_URL.replace(/\/+$/, "").replace(/\/login$/i, "");
  }
}

// H4: Fail fast if critical security secrets are missing (no hardcoded fallbacks)
if (!process.env.JWT_SECRET || !process.env.ENCRYPTION_KEY) {
  throw new Error("FATAL: JWT_SECRET and ENCRYPTION_KEY environment variables must be set.");
}

// 10.2: Enforce explicit NODE_ENV (no silent 'development' fallback)
const VALID_NODE_ENVS = ["development", "staging", "production", "test"];
if (!process.env.NODE_ENV || !VALID_NODE_ENVS.includes(process.env.NODE_ENV)) {
  throw new Error(
    `FATAL: NODE_ENV must be explicitly set to one of: ${VALID_NODE_ENVS.join(", ")}`
  );
}
const isProductionEnv = process.env.NODE_ENV === "production";

const cron = require("node-cron");
const patientService = require("./services/patient.service");
const reminderService = require("./services/reminder.service");
const followUpReminderService = require("./services/followUpReminder.service");
const billingSchedulerService = require("./services/billing_scheduler.service");
const { initPrescriptionCleanupCron } = require("./services/prescriptionCleanup.service");
const { initBirthdayWishCron } = require("./services/birthdayWish.service");
const { testConnection, executeQuery } = require("./config/db");
const { passport } = require("./config/passport");
const healthRoutes = require("./routes/health.route");
const consultationRoutes = require("./routes/consultation.route");
const authRoutes = require("./routes/auth.route");
const patientRoutes = require("./routes/patient.route");
const aiRoutes = require("./routes/ai.route");
const staffRoutes = require("./routes/staff.route");
const statRoutes = require("./routes/stat.route");
const { errorHandler } = require("./middlewares/error.middleware");
const doctorProfileRoutes = require("./routes/doctor_profile.route");
const queueRoutes = require("./routes/queue.route"); // Patient waiting queue
const clinicSettingRoutes = require("./routes/clinicSetting.routes"); // Clinic customization settings
const clinicTypeRoutes = require("./routes/clinicType.routes"); // Clinic types master & selection
const clinicProfileRoutes = require("./routes/clinicProfile.routes"); // Admin Clinic Profile
const paymentRoutes = require("./routes/payment.route"); // Razorpay payment
const { handleWebhook: handleRazorpayWebhook } = require("./controllers/payment.controller");
const demoRoutes = require("./routes/demo.route"); // Demo request booking
const subscriptionRoutes = require("./routes/subscription.route"); // Subscription management
const whatsappRoutes = require("./routes/whatsapp.routes"); // WhatsApp messaging
const feedbackRoutes = require("./routes/feedback.route"); // User Feedback
const trackingRoutes = require("./routes/tracking.route"); // Conversion Tracking (Meta CAPI)
const patientPortalRoutes = require("./routes/patientPortal.route"); // Patient History Portal
const billingRoutes = require("./routes/billing.route"); // Patient Consultation Billing (Bill cum Receipt)
const filesRoutes = require("./routes/files.route"); // Authenticated file serving (replaces public /uploads)
const { authenticateUser, requireRole } = require("./middlewares/auth.middleware");
const { isOriginAllowed } = require("./utils/clientOrigin.util");
const { hydrateRevokedTokens } = require("./utils/tokenRevocation.util");
const { safeErrorMeta } = require("./utils/logRedactor.util");

const path = require("path");
const fs = require("fs");
const app = express();

// Guarantee critical upload directories exist with write permissions on startup (cPanel safe)
const uploadDirs = ["uploads", "uploads/signatures", "uploads/prescriptions", "uploads/patient_reports"];
uploadDirs.forEach((subDir) => {
  const fullPath = path.join(__dirname, subDir);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(fullPath, { recursive: true });
  }
});

// 10.3: Disable Swagger API docs in production (unless explicitly enabled for authenticated admins)
if (!isProductionEnv) {
  const swaggerDocument = require("./swagger-output.json");
  const swaggerUi = require("swagger-ui-express");
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));
} else if (process.env.ENABLE_API_DOCS === "true") {
  const swaggerDocument = require("./swagger-output.json");
  const swaggerUi = require("swagger-ui-express");
  app.use("/api-docs", authenticateUser, requireRole(["admin"]), swaggerUi.serve, swaggerUi.setup(swaggerDocument));
}
const PORT = process.env.PORT || 5050;

// 10.1: Security headers & tightened CSP via Helmet + Permissions-Policy
const cspConnectSrc = [
  "'self'",
  "https://api.razorpay.com",
  "https://lumberjack.razorpay.com",
  "https://lumberjack-cx.razorpay.com",
  "https://*.razorpay.com",
  "https://www.google-analytics.com",
  "https://*.google-analytics.com",
  "https://stats.g.doubleclick.net",
  "https://*.doubleclick.net",
  "https://ad.doubleclick.net",
  "https://googleads.g.doubleclick.net",
  "https://www.googletagmanager.com",
  "https://www.google.com",
  "https://*.google.com",
  "https://www.google.co.in",
  "https://*.google.co.in",
  "https://www.googleadservices.com",
  "https://graph.facebook.com",
  "https://connect.facebook.net",
  "https://www.facebook.com",
  "https://cdnjs.cloudflare.com",
  "https://medbrainix.com",
  "https://doaguru.com",
];
if (!isProductionEnv) {
  cspConnectSrc.push("http://localhost:5050", "http://127.0.0.1:5050");
}

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    xContentTypeOptions: true,
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "default-src": ["'self'"],
        "object-src": ["'none'"],
        "base-uri": ["'self'"],
        "frame-ancestors": ["'none'"],
        "script-src": [
          "'self'",
          "'unsafe-inline'",
          "https://checkout.razorpay.com",
          "https://cdn.razorpay.com",
          "https://cdnjs.cloudflare.com",
          "https://www.googletagmanager.com",
          "https://www.gstatic.com",
          "https://connect.facebook.net",
          "https://googleads.g.doubleclick.net",
          "https://www.googleadservices.com",
          "https://www.google.com",
          "https://challenges.cloudflare.com",
        ],
        "frame-src": [
          "'self'",
          "https://api.razorpay.com",
          "https://checkout.razorpay.com",
          "https://www.youtube.com",
          "https://youtube.com",
          "https://www.youtube-nocookie.com",
          "https://www.google.com",
          "https://challenges.cloudflare.com",
          "https://td.doubleclick.net",
          "https://bid.g.doubleclick.net",
          "https://www.facebook.com",
        ],
        "form-action": [
          "'self'",
          "https://www.facebook.com",
        ],
        "connect-src": cspConnectSrc,
        "img-src": [
          "'self'",
          "data:",
          "blob:",
          "https://medbrainix.com",
          "https://doaguru.com",
          "https://res.cloudinary.com",
          "https://*.ytimg.com",
          "https://i.ytimg.com",
          "https://www.googletagmanager.com",
          "https://www.google-analytics.com",
          "https://www.google.com",
          "https://*.google.com",
          "https://www.google.co.in",
          "https://*.google.co.in",
          "https://googleads.g.doubleclick.net",
          "https://*.doubleclick.net",
          "https://www.googleadservices.com",
          "https://www.facebook.com",
          "https://connect.facebook.net",
          "https://*.razorpay.com",
        ],
      },
    },
  }),
);

app.use((req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(), geolocation=(), microphone=(self), usb=(), payment=(self)");
  next();
});

// 6.2: Environment-scoped CORS allowlist (no LAN/localhost/Expo origins in production)
app.use(
  cors({
    origin: function (origin, callback) {
      let isDevLocalOrigin = false;
      if (!isProductionEnv && origin) {
        try {
          const parsed = new URL(origin);
          if (
            parsed.hostname === "localhost" ||
            parsed.hostname === "127.0.0.1" ||
            parsed.hostname.startsWith("192.168.") ||
            parsed.hostname.startsWith("10.") ||
            parsed.protocol === "exp:"
          ) {
            isDevLocalOrigin = true;
          }
        } catch (_) {}
      }
      if (!origin || isDevLocalOrigin || isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        console.warn(`CORS blocked for origin: ${origin}`);
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  }),
);

// Razorpay webhook requires exact raw JSON body for HMAC-SHA256 signature verification
app.post("/api/payment/webhook", express.raw({ type: "application/json" }), handleRazorpayWebhook);

// Body parsing middleware
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Global Rate Limiter to prevent 1000-user CCU spikes & brute force attacks
app.set("trust proxy", 1); // Trust first proxy (crucial for Cloudflare/Nginx so rate-limit doesn't block everyone)
const limiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  limit: 500, // Limit each IP to 500 requests per `window` (here, per 1 minute)
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests, please try again later.",
  },
});
app.use("/api", limiter);

// Session middleware for Passport
app.use(
  session({
    secret: process.env.JWT_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: isProductionEnv,
      httpOnly: true,
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    },
  }),
);

// Passport initialization
app.use(passport.initialize());
app.use(passport.session());

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV,
  });
});

// API routes
app.use("/api/health", healthRoutes);
app.use("/api/consultation", consultationRoutes);
app.use("/api/patient", patientRoutes);

// Added by Qaisar: Mount auth routes under API
app.use("/api/auth", authRoutes);

app.use("/api/ai", aiRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/stat", statRoutes);
app.use("/api/doctor-profile", doctorProfileRoutes);
app.use("/api/queue", queueRoutes); // Public patient waiting queue
app.use("/api/settings", clinicSettingRoutes); // Clinic custom medicines, tests, vitals
app.use("/api/clinic-settings", clinicSettingRoutes, clinicTypeRoutes); // Clinic types master, selection & medicine aliases
app.use("/api/clinic", clinicProfileRoutes); // Clinic comprehensive profile
app.use("/api/payment", paymentRoutes); // Razorpay payment gateway
app.use("/api/demo", demoRoutes); // Demo request booking
app.use("/api/subscription", subscriptionRoutes); // Subscription Routes
app.use("/api/whatsapp", whatsappRoutes); // WhatsApp messaging
app.use("/api/feedback", feedbackRoutes); // User Feedback
app.use("/api/tracking", trackingRoutes); // Conversion Tracking (Meta CAPI)
app.use("/api/patient-portal", patientPortalRoutes); // Patient History Portal
app.use("/api/billing", billingRoutes); // Patient Consultation Billing
app.use("/api/files", filesRoutes); // Authenticated file serving

// Note: Blanket public /uploads static hosting removed (C11). Files are served exclusively via /api/files/:type/:filename.

// Serve static files from the React app build folder if bundled
const clientDistPath = path.join(__dirname, "dist");
if (fs.existsSync(clientDistPath) && fs.existsSync(path.join(clientDistPath, "index.html"))) {
  app.use(express.static(clientDistPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(clientDistPath, "index.html"));
  });
} else {
  // If dist is deployed separately in cPanel public_html, root route gives clean API status
  app.get("/", (req, res) => {
    res.status(200).json({
      success: true,
      message: "MedBrainix API Server is live and running.",
      environment: process.env.NODE_ENV || "development",
      timestamp: new Date().toISOString(),
    });
  });
}

// Global error handler
app.use((err, req, res, next) => {
  console.error("--- EXPRESS UNHANDLED ERROR ---", safeErrorMeta(err));
  errorHandler(err, req, res, next);
});

// Start server
const startServer = async () => {
  try {
    // Test database connection
    const dbConnected = await testConnection();
    if (!dbConnected) {
      console.warn("⚠️  Starting server without database connection");
    } else {
      const timingSlotColumn = await executeQuery("SHOW COLUMNS FROM clinics LIKE 'prescription_timing_slots'");
      if (Array.isArray(timingSlotColumn) && timingSlotColumn.length === 0) {
        await executeQuery("ALTER TABLE `clinics` ADD COLUMN `prescription_timing_slots` LONGTEXT DEFAULT NULL");
      }
      const visitPurposeColumn = await executeQuery("SHOW COLUMNS FROM patients LIKE 'visit_purpose'");
      if (Array.isArray(visitPurposeColumn) && visitPurposeColumn.length === 0) {
        await executeQuery("ALTER TABLE `patients` ADD COLUMN `visit_purpose` VARCHAR(20) NOT NULL DEFAULT 'consultation' AFTER `visit_type`");
      }
      const regIdemColumn = await executeQuery("SHOW COLUMNS FROM patients LIKE 'registration_idempotency_key'");
      if (Array.isArray(regIdemColumn) && regIdemColumn.length === 0) {
        await executeQuery("ALTER TABLE `patients` ADD COLUMN `registration_idempotency_key` VARCHAR(64) NULL AFTER `patient_code`");
      }
      const regIdemIndex = await executeQuery("SHOW INDEX FROM patients WHERE Key_name = 'uq_patients_clinic_reg_idem'");
      if (Array.isArray(regIdemIndex) && regIdemIndex.length === 0) {
        await executeQuery("ALTER TABLE `patients` ADD UNIQUE INDEX `uq_patients_clinic_reg_idem` (`clinic_id`, `registration_idempotency_key`)");
      }
      await hydrateRevokedTokens();
    }

    const server = app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
      console.log(`🔧 Environment: ${process.env.NODE_ENV}`);
    });
    server.on("error", (error) => {
      if (error.code === "EADDRINUSE") {
        console.error(
          `❌ Port ${PORT} is already in use. Stop the existing server or set PORT to an available port.`
        );
      } else {
        console.error("❌ Failed to start server:", error.message);
      }
      process.exit(1);
    });
  } catch (error) {
    console.error("❌ Failed to start server:", error.message);
    process.exit(1);
  }
};

// Handle unhandled promise rejections
process.on("unhandledRejection", (err) => {
  console.error("❌ Unhandled Promise Rejection:", err);
  process.exit(1);
});

// Handle uncaught exceptions
process.on("uncaughtException", (err) => {
  console.error("❌ Uncaught Exception:", err);
  process.exit(1);
});

// BUG FIX (Test Safety): Only start server and cron when NOT in test mode.
// Phusion Passenger (cPanel) handles process scaling automatically, so no cluster module is used.
if (process.env.NODE_ENV !== "test") {
  const isProduction = process.env.NODE_ENV === "production";

  startServer();

  // --- Shared Cron Jobs (Run in BOTH Production and Dev) ---
  cron.schedule("0 * * * *", async () => {
    console.log("--- 🕛 Running Cron Job: Migrating Stale Patients ---");
    try {
      const migratedCount = await patientService.migrateAllStalePatientsToHold();
      if (migratedCount > 0) console.log(`✅ Migrated ${migratedCount} stale patients`);
    } catch (error) {
      console.error("❌ Cron Job Failed:", error.message);
    }
  }, { timezone: "Asia/Kolkata" });

  cron.schedule("1 0 * * *", async () => {
    console.log("--- 📅 Running Cron Job: Activating Today's Scheduled Patients ---");
    try {
      const activatedCount = await patientService.activateTodaysScheduledPatients();
      if (activatedCount > 0) console.log(`✅ Activated ${activatedCount} scheduled patients`);
    } catch (error) {
      console.error("❌ Activate Scheduled Patients Cron Failed:", error.message);
    }
  }, { timezone: "Asia/Kolkata" });

  cron.schedule("*/15 * * * *", async () => {
    await reminderService.checkAndSendReminders();
  }, { timezone: "Asia/Kolkata" });

  initPrescriptionCleanupCron();
  initBirthdayWishCron();

  cron.schedule("0 9 * * *", async () => {
    await followUpReminderService.checkAndSendFollowUpReminders();
  }, { timezone: "Asia/Kolkata" });
  console.log("✅ Core cron jobs initialized (stale-migrate, scheduled-activate, waiting-reminder, follow-up-reminder)");

  // Billing automation runs ONLY in non-production until explicitly enabled for production
  if (!isProduction) {
    cron.schedule("0 0 * * *", async () => {
      console.log("--- 🕛 Running Cron Job: Automated Subscription Payments (Dev) ---");
      try {
        await billingSchedulerService.runAutomatedBilling();
      } catch (error) {
        console.error("❌ Dev Billing Scheduler Cron Failed:", error.message);
      }
    }, { timezone: "Asia/Kolkata" });
    console.log("✅ Dev billing scheduler cron initialized (00:00 daily)");
  }
}

module.exports = app;
