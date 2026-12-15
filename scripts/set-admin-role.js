import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { firebaseConfig } from "../firebase-config.js";
import { updateAdminRoleClaim } from "../modules/admin-access.js";

const [action, uid, ...extraArgs] = process.argv.slice(2);

if (!["grant", "revoke"].includes(action) || !uid || extraArgs.length > 0 || uid.length > 128) {
  console.error("Usage: node scripts/set-admin-role.js <grant|revoke> <uid>");
  process.exitCode = 1;
} else {
  const app = initializeApp({
    credential: applicationDefault(),
    projectId: process.env.GCLOUD_PROJECT
      || process.env.GOOGLE_CLOUD_PROJECT
      || firebaseConfig.projectId,
  });

  try {
    const auth = getAuth(app);
    const user = await auth.getUser(uid);
    const claims = updateAdminRoleClaim(user.customClaims || {}, action);
    await auth.setCustomUserClaims(uid, claims);
    console.log(`Updated role for ${uid}: ${action === "grant" ? "admin" : "default user"}`);
  } catch (error) {
    console.error(`Failed to update role for ${uid}.`, error);
    process.exitCode = 1;
  } finally {
    await app.delete();
  }
}
