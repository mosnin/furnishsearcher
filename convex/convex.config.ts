import { defineApp } from "convex/server";
import betterAuth from "@convex-dev/better-auth/convex.config";
import geospatial from "@convex-dev/geospatial/convex.config.js";
import legacyGeospatial from "geospatial-legacy/convex.config.js";
const app = defineApp();
app.use(betterAuth);
app.use(legacyGeospatial, { name: "geospatial" });
app.use(geospatial, { name: "geospatialV2" });
export default app;
