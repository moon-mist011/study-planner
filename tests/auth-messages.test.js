import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getAccountLoadErrorMessage,
  getGoogleSignInErrorMessage,
  isFirebaseConfigured,
} from "../modules/auth-messages.js";

test("isFirebaseConfigured requires all keys to be non-empty strings", () => {
  const config = { apiKey: "a", authDomain: "b", projectId: "c", appId: "d" };
  assert.equal(isFirebaseConfigured(config), true);
  assert.equal(isFirebaseConfigured({ ...config, apiKey: "  " }), false);
  assert.equal(isFirebaseConfigured({ ...config, appId: 123 }), false);
  assert.equal(isFirebaseConfigured({}), false);
  assert.equal(isFirebaseConfigured(null), false);
  assert.equal(isFirebaseConfigured(undefined), false);
});

test("getAccountLoadErrorMessage maps known codes and falls back", () => {
  assert.match(getAccountLoadErrorMessage({ code: "permission-denied" }), /アクセスが拒否されました.*\(permission-denied\)$/);
  assert.match(getAccountLoadErrorMessage({ code: "unavailable" }), /接続できません.*\(unavailable\)$/);
  assert.match(getAccountLoadErrorMessage({ code: "failed-precondition" }), /Firestore Databaseが作成済みか.*\(failed-precondition\)$/);
  assert.equal(
    getAccountLoadErrorMessage({ code: "unknown-code" }),
    "データを読み込めませんでした。通信状態を確認し、再読み込みしてください。 (unknown-code)",
  );
  assert.equal(
    getAccountLoadErrorMessage(null),
    "データを読み込めませんでした。通信状態を確認し、再読み込みしてください。",
  );
  assert.equal(
    getAccountLoadErrorMessage({ code: 42 }),
    "データを読み込めませんでした。通信状態を確認し、再読み込みしてください。",
  );
});

test("getGoogleSignInErrorMessage maps known codes and falls back", () => {
  assert.match(getGoogleSignInErrorMessage({ code: "auth/popup-blocked" }), /ポップアップをブロックしました.*\(auth\/popup-blocked\)$/);
  assert.match(getGoogleSignInErrorMessage({ code: "auth/popup-closed-by-user" }), /ログイン画面が閉じられました/);
  assert.match(getGoogleSignInErrorMessage({ code: "auth/too-many-requests" }), /試行回数が多すぎます/);
  assert.equal(
    getGoogleSignInErrorMessage({ code: "auth/unknown" }),
    "Googleログインに失敗しました。Firebaseの設定とブラウザのコンソールを確認してください。 (auth/unknown)",
  );
  assert.equal(
    getGoogleSignInErrorMessage(undefined),
    "Googleログインに失敗しました。Firebaseの設定とブラウザのコンソールを確認してください。",
  );
});
