require("dotenv").config();
const swaggerAutogen = require("swagger-autogen")();


const port = process.env.port || 5050
const doc = {
  info: {
    title: "medbrainix ai assist",
    description: "this is my medbrainix ai application api docs",
  },
  host: `localhost:${port}`,
};

const outputFile = "./swagger-output.json";
const routes = [
  "./routes/ai.route.js",
  "./routes/auth.route.js",
  "./routes/billing.route.js",
  "./routes/clinicProfile.routes.js",
  "./routes/clinicSetting.routes.js",
  "./routes/consultation.route.js",
  "./routes/demo.route.js",
  "./routes/doctor_profile.route.js",
  "./routes/feedback.route.js",
  "./routes/health.route.js",
  "./routes/payment.route.js",
  "./routes/patient.route.js",
  "./routes/queue.route.js",
  "./routes/staff.route.js",
  "./routes/stat.route.js",
  "./routes/subscription.route.js",
  "./routes/tracking.route.js",
  "./routes/whatsapp.routes.js"
];

/* NOTE: If you are using the express Router, you must pass in the 'routes' only the 
root file where the route starts, such as index.js, app.js, routes.js, etc ... */

swaggerAutogen(outputFile, routes, doc);
