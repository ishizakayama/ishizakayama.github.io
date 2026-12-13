"use strict";
/* ───────── デイリーボード：データ管理 ─────────
   ../shared/settings.js → ../children/store.js → ../messages/store.js → ../menu/store.js → ../shared/punch.js の後に読み込む。
   日ごとのデータ：
   { weather: { w, temp, hum },
     att:   { 園児ID: { st: "present"|"absent"|"late"|"early"|"none", in, out, note } },
     diary: { クラスID: { activity, sugata, note, reflect, by, at } },
     home:  { 園児ID: { temp, pool, health, sentAt, by: "parent"|"staff", checked } },
     meal:  { 園児ID: { 食事key: { amt, more }, note } }  ← 食事状況（喫食量）
     health:{ 園児ID: { t1, t1at, t2, t2at, mood, sym: [], ben, memo, done, by } }  ← 職員の健康チェック（視診・検温）
     en:    { visitors, notes, comment, by, at } }   ← 園日誌
   保存がない日は、サンプル（過去と今日）を作って表示する。編集したときに保存する。 */

const DAILY_KEY = "kodomoen.daily.v1";
const DAILY_STAFF = typeof ME !== "undefined" ? { name: ME.name, cls: meCls() || "himawari" } : { name: "山田 花子", cls: "himawari" }; // ログイン中の職員
const ATT = {
  present: { label: "出席", short: "出席", cls: "green" },
  late:    { label: "遅刻", short: "遅刻", cls: "orange" },
  early:   { label: "早退", short: "早退", cls: "purple" },
  absent:  { label: "欠席", short: "欠席", cls: "red" },
  none:    { label: "未登園", short: "未", cls: "gray" },
};
const WEATHERS = ["晴れ", "くもり", "雨", "雪"];
/* 健康チェック（職員の視診・検温） */
const HC_SYMPTOMS = ["鼻水", "せき", "目やに・充血", "発疹", "下痢", "嘔吐", "けが・傷", "元気がない"];
const HC_MOOD = ["良い", "ふつう", "悪い"];
const HC_BEN = ["ふつう", "ゆるい", "下痢", "なし"];
/* 食事状況（喫食量） */
const ML_AMT = [
  { key: "all", label: "完食", short: "完食", cls: "green" },
  { key: "most", label: "8割", short: "8割", cls: "green2" },
  { key: "half", label: "半分", short: "半分", cls: "orange" },
  { key: "little", label: "少し", short: "少し", cls: "red2" },
  { key: "none", label: "食べない", short: "0", cls: "red" },
];
const ML = Object.fromEntries(ML_AMT.map(a => [a.key, a]));
const ML_TIME = { amSnack: 600, lunch: 750, pmSnack: 930 };
const kidVariant = (k, mealKey) => (variantsOf(mealKey).length > 1 ? (k.nintei === "3号認定" ? "infant" : "child") : "all");
const hcMax = h => Math.max(...[h?.t1, h?.t2].map(parseFloat).filter(n => !isNaN(n)), 0);
const hcCare = h => !!h && (hcMax(h) >= 37.5 || h.sym?.length > 0 || h.mood === "悪い" || h.ben === "下痢");

let DAILY = (() => { try { const s = JSON.parse(localStorage.getItem(DAILY_KEY) || "null"); if (s?.days) return s; } catch (e) {} return { days: {} }; })();
function persistDaily() { try { localStorage.setItem(DAILY_KEY, JSON.stringify(DAILY)); return true; } catch (e) { return false; } }
function resetDaily() { localStorage.removeItem(DAILY_KEY); DAILY = { days: {} }; seedCache = {}; }

const dRand = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
const hm = mins => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
const enrolledKids = cls => KIDS.filter(k => k.status === "enrolled" && (!cls || cls === "all" || k.cls === cls));

/* 休園日（日曜・祝日・献立で休園にした日） */
function closedReason(iso) {
  const w = new Date(iso + "T00:00:00").getDay();
  if (w === 0) return "日曜日";
  if (typeof HOLIDAYS !== "undefined" && HOLIDAYS[iso]) return HOLIDAYS[iso];
  if (typeof MENU !== "undefined" && MENU.days[iso]?.closed) return MENU.days[iso].note || "休園日";
  return "";
}

const HEALTH_SAMPLES = [
  "元気です。よろしくお願いします。",
  "昨夜は早めに寝て、朝ごはんもしっかり食べました。",
  "少し鼻水が出ています。機嫌はよく、食欲もあります。",
  "週末に家族で出かけて少し疲れているようです。午睡の様子を見ていただけると助かります。",
  "朝、少しせきが出ていました。熱はありません。",
  "昨日の夜、虫さされのところを掻いていました。薬を塗っています。",
  "寝起きの機嫌が悪く、朝ごはんを半分残しました。体温は平熱です。",
  "便がゆるめでした。お腹の様子を見てください。",
];
const DIARY_SAMPLE = {
  activity: "午前：園庭で鬼ごっこ・縄跳び。クリスマス会の合奏練習（鈴・カスタネット）。\n午後：午睡のあと、リース作りの続き。",
  sugata: "合奏では、パートごとに鳴らす場所がわかってきて、友だちの音を聞きながら合わせようとする姿が見られた。縄跳びは連続で跳べる子が増え、数を数え合っていた。",
  note: "鈴木 そうた：園庭で転び、右ひざを擦りむいた（流水で洗い、絆創膏）。お迎え時に保護者へ伝えた。",
  reflect: "合奏の待ち時間が長くなったので、次回はパートごとに練習する時間を分ける。",
};

let seedCache = {};
function seedDay(iso) {
  const t = todayISO();
  const day = { weather: {}, att: {}, diary: {}, home: {}, health: {}, meal: {}, en: null };
  if (iso > t || closedReason(iso)) return day;
  const past = iso < t;
  const r = dRand(iso + "w");
  if (past) day.weather = { w: r < 0.55 ? "晴れ" : r < 0.85 ? "くもり" : "雨", temp: String(Math.round(6 + dRand(iso + "t") * 8)), hum: String(Math.round(40 + dRand(iso + "h") * 30)) };
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  for (const k of enrolledKids()) {
    const s = dRand(k.id + iso);
    if (s < 0.05) { day.att[k.id] = { st: "absent", in: "", out: "", note: ["体調不良", "家庭の都合", "通院"][Math.floor(dRand(k.id + iso + "r") * 3)] }; continue; }
    // 登園・降園の時刻は、打刻（../shared/punch.js）から表示する
    const came = !!punchState(k.id, iso).in;
    // 家庭での様子（朝、保護者から届く）
    if (dRand(k.id + iso + "s") < 0.85) {
      const tp = 36.2 + Math.floor(dRand(k.id + iso + "tp") * 9) / 10 + (dRand(k.id + iso + "f") < 0.06 ? 0.7 : 0);
      day.home[k.id] = { temp: tp.toFixed(1), pool: "", health: HEALTH_SAMPLES[Math.floor(dRand(k.id + iso + "hs") * HEALTH_SAMPLES.length)],
        sentAt: `${iso}T${hm(380 + Math.floor(dRand(k.id + iso + "st") * 70))}`, by: "parent", checked: past };
    }
    // 食事状況（過去はすべて、今日は時間が過ぎた食事）
    if (came) {
      const m = {};
      for (const ml of enabledMeals()) {
        if (!past && nowMin < (ML_TIME[ml.key] || 750) + 30) continue;
        const r2 = dRand(k.id + iso + ml.key);
        m[ml.key] = { amt: r2 < 0.62 ? "all" : r2 < 0.82 ? "most" : r2 < 0.93 ? "half" : r2 < 0.98 ? "little" : "none", more: ml.key === "lunch" && r2 < 0.2 };
      }
      if (Object.keys(m).length) day.meal[k.id] = m;
    }
    // 健康チェック（登園した子。今日は7割ほど済み）
    if (came && (past || dRand(k.id + iso + "hd") < 0.7)) {
      const base = parseFloat(day.home[k.id]?.temp) || 36.4 + Math.floor(dRand(k.id + iso + "b") * 5) / 10;
      const t1 = Math.min(base, 37.2) + (Math.floor(dRand(k.id + iso + "t1") * 3) - 1) / 10;
      const sr = dRand(k.id + iso + "sy"), mr = dRand(k.id + iso + "md");
      day.health[k.id] = {
        t1: t1.toFixed(1), t1at: punchState(k.id, iso).in, t2: past ? (36.4 + Math.floor(dRand(k.id + iso + "t2") * 5) / 10).toFixed(1) : "", t2at: past ? "15:00" : "",
        mood: mr < 0.85 ? "良い" : mr < 0.98 ? "ふつう" : "悪い",
        sym: sr < 0.1 ? ["鼻水"] : sr < 0.14 ? ["せき"] : sr < 0.16 ? ["鼻水", "せき"] : [],
        ben: k.nintei === "3号認定" && past ? "ふつう" : "", memo: "", done: true, by: DAILY_STAFF.name };
    }
  }
  if (past) day.diary[DAILY_STAFF.cls] = { ...DIARY_SAMPLE, by: DAILY_STAFF.name, at: `${iso}T17:40` };
  return day;
}
function getDay(iso) { return DAILY.days[iso] || (seedCache[iso] = seedCache[iso] || seedDay(iso)); }
function editDay(iso) { if (!DAILY.days[iso]) DAILY.days[iso] = getDay(iso); DAILY.days[iso].health ||= {}; DAILY.days[iso].meal ||= {}; return DAILY.days[iso]; }

/* 保護者からの連絡で、その日の出欠に関係するもの */
function msgFor(kidId, iso) {
  return MESSAGES.filter(m => m.kid === kidId && msgOn(m, iso) && ["absence", "late", "leaveEarly"].includes(m.type));
}
/* 表示用の出欠（手入力が優先、なければ連絡から） */
function attOf(kidId, iso) {
  const a = getDay(iso).att[kidId];
  const msgs = msgFor(kidId, iso);
  const ab = msgs.find(m => m.type === "absence"), lt = msgs.find(m => m.type === "late"), le = msgs.find(m => m.type === "leaveEarly");
  const hint = ab ? `欠席連絡：${ab.f.reason}${symText(ab.f, false)}` : lt ? `遅刻連絡：${lt.f.time.replace(/^0/, "")}ごろ${rsn(lt.f.reason)}` : le ? `早退連絡：${le.f.time.replace(/^0/, "")}${rsn(le.f.reason)}` : "";
  if (a && a.st) return { ...a, hint };
  if (ab) return { st: "absent", in: "", out: "", note: ab.f.reason, hint, auto: true };
  const ps = typeof punchState === "function" ? punchState(kidId, iso) : null;
  if (ps?.in) return { st: lt ? "late" : le && ps.out ? "early" : "present", in: ps.in, out: ps.out, note: "", hint, punched: true };
  return { st: "none", in: "", out: "", note: "", hint };
}
function attSummary(iso, cls) {
  const kids = enrolledKids(cls), c = { total: kids.length, present: 0, late: 0, early: 0, absent: 0, none: 0 };
  for (const k of kids) c[attOf(k.id, iso).st]++;
  c.came = c.present + c.late + c.early;
  return c;
}
