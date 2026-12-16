// アプリのバージョン。デプロイのたびに必ず上げること。
// index.html / admin.html の <meta name="app-version">、各ファイル参照の
// ?v= クエリ、sw.js の CACHE_NAME（study-agile-v<番号>）と一致させる。
// 一致は tests/app-version.test.js が検証するので、上げ忘れるとテストが落ちる。
export const APP_VERSION = "57";

export const MAX_VERSION_RELOADS = 1;

// ページ（HTML）に埋め込まれたバージョンと、実行中のJSのバージョンが
// 食い違っているか。どちらかが欠けている場合は判定不能として false。
export function isVersionMismatch(pageVersion, appVersion = APP_VERSION) {
  if (!pageVersion || !appVersion) return false;
  return String(pageVersion) !== String(appVersion);
}

// バージョン不整合時の対処を決める。
// - 不整合なし: "none"
// - ダイアログ表示中・入力中: 強制再読み込みせず "banner"（ユーザー操作で再読み込み）
// - 既に再読み込みを試した: ループ防止のため "banner"
// - それ以外: "reload"（一度だけ自動再読み込み）
export function decideVersionAction({
  pageVersion,
  appVersion = APP_VERSION,
  reloadAttempts = 0,
  hasOpenDialog = false,
  isEditing = false,
} = {}) {
  if (!isVersionMismatch(pageVersion, appVersion)) return "none";
  if (hasOpenDialog || isEditing) return "banner";
  if (Number(reloadAttempts) >= MAX_VERSION_RELOADS) return "banner";
  return "reload";
}
