Study Planner ブラウザキャッシュからの復元

【復元できたもの】
index.html / app.js / styles.css / manifest.json / icon.svg / firebase-config.js
modules/(account-data, analytics, date-utils, state-model, study-records)
terms/(privacy-policy.html, legal.css)

【復元(再作成)したもの】
modules/study-time.js … キャッシュに無かったため、呼び出し方から再作成

【キャッシュに無く、復元できていないもの】
sw.js(Service Worker)
admin ページ一式(HTML/JS)
terms/terms-of-service.html
firestore.rules / firebase.json などの設定ファイル
