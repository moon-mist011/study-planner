// 認証まわりの純粋な判定とエラーメッセージ整形。
// 認証フロー本体は app.js に残し、ここには文言対応表だけを置く。

export function isFirebaseConfigured(firebaseConfig) {
  return ["apiKey", "authDomain", "projectId", "appId"].every((key) => (
    typeof firebaseConfig?.[key] === "string" && firebaseConfig[key].trim().length > 0
  ));
}

export function getAccountLoadErrorMessage(error) {
  if (error?.code === "permission-denied") {
    return "Firestoreへのアクセスが拒否されました。Firebase ConsoleでプロジェクトとFirestoreルールの公開状態を確認してください。 (permission-denied)";
  }
  if (error?.code === "unavailable") {
    return "Firestoreに接続できません。通信状態を確認して再読み込みしてください。 (unavailable)";
  }
  if (error?.code === "failed-precondition") {
    return "Firestoreの設定を確認できませんでした。Firebase ConsoleでFirestore Databaseが作成済みか確認してください。 (failed-precondition)";
  }
  const errorCode = typeof error?.code === "string" ? ` (${error.code})` : "";
  return `データを読み込めませんでした。通信状態を確認し、再読み込みしてください。${errorCode}`;
}

export function getGoogleSignInErrorMessage(error) {
  const messages = {
    "auth/unauthorized-domain": "このサイトのドメインがFirebase Authenticationで許可されていません。Firebase ConsoleのAuthentication → Settings → Authorized domainsに現在のドメインを追加してください。",
    "auth/operation-not-allowed": "Firebase ConsoleでAuthenticationのGoogleログインを有効にしてください。",
    "auth/popup-blocked": "ブラウザがログイン用ポップアップをブロックしました。ポップアップを許可して再試行してください。",
    "auth/popup-closed-by-user": "ログイン画面が閉じられました。もう一度お試しください。",
    "auth/cancelled-popup-request": "別のログイン画面が開かれたため、この操作はキャンセルされました。",
    "auth/network-request-failed": "Firebaseに接続できません。通信状態や広告・トラッキング防止機能を確認してください。",
    "auth/invalid-api-key": "FirebaseのWeb APIキーが無効です。firebase-config.jsとGoogle CloudのAPIキー設定を確認してください。",
    "auth/invalid-credential": "Google認証情報を確認できませんでした。Firebase ConsoleのGoogleログイン設定とOAuth設定を確認してください。",
    "auth/unauthorized-continue-uri": "ログイン後の遷移先ドメインが許可されていません。Firebase Authenticationの承認済みドメインを確認してください。",
    "auth/too-many-requests": "試行回数が多すぎます。しばらく待ってから再試行してください。",
  };
  const code = typeof error?.code === "string" ? error.code : "";
  const detail = code ? ` (${code})` : "";
  return `${messages[code] || "Googleログインに失敗しました。Firebaseの設定とブラウザのコンソールを確認してください。"}${detail}`;
}
