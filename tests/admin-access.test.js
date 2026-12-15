import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hasAdminRole,
  isAdminPath,
  updateAdminRoleClaim,
} from "../modules/admin-access.js";

test("only the exact admin role grants admin UI access", () => {
  assert.equal(hasAdminRole({ claims: { role: "admin" } }), true);
  assert.equal(hasAdminRole({ claims: { role: "user" } }), false);
  assert.equal(hasAdminRole({ claims: {} }), false);
  assert.equal(hasAdminRole(null), false);
});

test("admin route matching accepts a trailing slash only", () => {
  assert.equal(isAdminPath("/admin"), true);
  assert.equal(isAdminPath("/admin/"), true);
  assert.equal(isAdminPath("/admin/tools"), false);
  assert.equal(isAdminPath("/administrator"), false);
});

test("admin claim updates preserve unrelated custom claims", () => {
  const existingClaims = { feature: "enabled", role: "user" };

  assert.deepEqual(updateAdminRoleClaim(existingClaims, "grant"), {
    feature: "enabled",
    role: "admin",
  });
  assert.deepEqual(updateAdminRoleClaim(existingClaims, "revoke"), {
    feature: "enabled",
  });
  assert.deepEqual(existingClaims, { feature: "enabled", role: "user" });
});
