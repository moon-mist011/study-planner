// NOTE: このファイルはキャッシュに残っていなかったため、app.js の呼び出し方から復元したものです。
// 時間(0以上の整数)・分(0〜59)・秒(0〜59、省略可)を合計の秒数に変換します。
// 値が不正な場合は null を返します。
export function getDurationSeconds(hours, minutes, seconds = 0) {
  const isInteger = (value) => Number.isSafeInteger(value);
  if (!isInteger(hours) || hours < 0) return null;
  if (!isInteger(minutes) || minutes < 0 || minutes > 59) return null;
  if (!isInteger(seconds) || seconds < 0 || seconds > 59) return null;
  return hours * 3600 + minutes * 60 + seconds;
}
