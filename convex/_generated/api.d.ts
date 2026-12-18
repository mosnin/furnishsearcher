/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev` (or `node scripts/gen-convex-api.mjs` offline).
 * @module
 */

import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import type * as analytics from "../analytics.js";
import type * as availability from "../availability.js";
import type * as creem from "../creem.js";
import type * as emails from "../emails.js";
import type * as files from "../files.js";
import type * as housingRequests from "../housingRequests.js";
import type * as http from "../http.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_notify from "../lib/notify.js";
import type * as lib_rateLimit from "../lib/rateLimit.js";
import type * as listings from "../listings.js";
import type * as mailer from "../mailer.js";
import type * as messages from "../messages.js";
import type * as payments from "../payments.js";
import type * as referrals from "../referrals.js";
import type * as reviews from "../reviews.js";
import type * as saved from "../saved.js";
import type * as savedSearches from "../savedSearches.js";
import type * as users from "../users.js";

/**
 * A utility for referencing Convex functions in your app's API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
declare const fullApi: ApiFromModules<{
  "analytics": typeof analytics;
  "availability": typeof availability;
  "creem": typeof creem;
  "emails": typeof emails;
  "files": typeof files;
  "housingRequests": typeof housingRequests;
  "http": typeof http;
  "lib/auth": typeof lib_auth;
  "lib/notify": typeof lib_notify;
  "lib/rateLimit": typeof lib_rateLimit;
  "listings": typeof listings;
  "mailer": typeof mailer;
  "messages": typeof messages;
  "payments": typeof payments;
  "referrals": typeof referrals;
  "reviews": typeof reviews;
  "saved": typeof saved;
  "savedSearches": typeof savedSearches;
  "users": typeof users;
}>;
export type Mounts = typeof fullApi;
declare const fullApiWithMounts: typeof fullApi;
export declare const api: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "internal">
>;
