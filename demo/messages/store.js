"use strict";
/* ───────── 保護者からの連絡：データ管理 ─────────
   ../shared/settings.js と ../children/store.js の後に読み込む。
   いまはブラウザの localStorage に保存する試作版（保護者アプリができたらサーバーから受け取る）。 */

// ログイン中の職員（ログイン機能ができるまでの仮）
const STAFF = typeof ME !== "undefined" ? { name: ME.name, role: meRoleText() } : { name: "山田 花子", role: "ひまわり組 担任" }; // ログイン中の職員

const MSG_TYPES = {
  absence:    { label: "欠席",       color: "#FF3B30", soft: "#FFE5E3", text: "#D70015" },
  late:       { label: "遅刻",       color: "#FF9500", soft: "#FFF0DB", text: "#B25E00" },
  leaveEarly: { label: "早退",       color: "#AF52DE", soft: "#F3E5FB", text: "#8E35B8" },
  pickup:     { label: "お迎え変更", color: "#0A84FF", soft: "#E3EEFF", text: "#0060DF" },
  health:     { label: "体調の連絡", color: "#34C759", soft: "#DFF6E5", text: "#1E8E3E" },
  other:      { label: "連絡",       color: "#8E8E93", soft: "rgba(118,118,128,.14)", text: "#6E6E73" },
};

// 返信の定型文（一覧では承認のみ。個別に連絡が必要なときは詳細を開いて返信する）
const QUICK_REPLIES = {
  absence: ["ご連絡ありがとうございます。承知しました。お大事になさってください。", "承知しました。登園の際は朝の体温をお知らせください。"],
  late: ["承知しました。お気をつけてお越しください。", "承知しました。給食の準備をしてお待ちしています。"],
  leaveEarly: ["承知しました。{time}に{who}のお迎えをお待ちしています。"],
  pickup: ["承知しました。{time}に{who}のお迎えをお待ちしています。", "承知しました。お迎えの際に身分証の確認をさせていただきます。"],
  health: ["ご連絡ありがとうございます。園でも様子を見ていきます。", "承知しました。変わった様子があればすぐにご連絡します。"],
  other: ["承知しました。", "ご連絡ありがとうございます。確認してお返事します。"],
};

const MSG_KEY = "kodomoen.messages.v3";
const at = (dayOffset, hhmm) => `${addDays(todayISO(), dayOffset)}T${hhmm}`;

function seedMessages() {
  const g = id => K[id] ? K[id].guardians[0] : { name: "", rel: "母" };
  const grand = id => (K[id]?.emergency[2]?.name) || "祖母";
  const list = [
    { kid: "K0004", type: "absence", sentAt: at(0, "06:52"), read: false,
      f: { dateFrom: addDays(todayISO(), 0), dateTo: addDays(todayISO(), 0), reason: "体調不良", symptom: "発熱", temp: "38.2" },
      body: "昨夜から熱があり、今朝も38.2℃ありました。今日はお休みします。" },
    { kid: "K0001", type: "pickup", sentAt: at(0, "07:30"), read: false,
      f: { date: todayISO(), time: "16:00", who: `祖母（${grand("K0001")}）` },
      body: "今日は仕事で遅くなるため、祖母がお迎えに行きます。" },
    { kid: "K0012", type: "pickup", sentAt: at(0, "07:41"), read: true,
      f: { date: todayISO(), time: "17:00", who: "叔母（佐藤 恵子）" },
      body: "今日は妹（子どもの叔母）がお迎えに行きます。よろしくお願いします。" },
    { kid: "K0007", type: "late", sentAt: at(0, "07:58"), read: true,
      f: { date: todayISO(), time: "10:00", reason: "通院（小児科）" },
      body: "小児科を受診してから登園します。10時ごろになる予定です。" },
    { kid: "K0013", type: "absence", sentAt: at(0, "08:05"), read: false,
      f: { dateFrom: addDays(todayISO(), 1), dateTo: addDays(todayISO(), 1), reason: "家庭の都合", symptom: "", temp: "" },
      body: "明日は法事のためお休みします。" },
    { kid: "K0005", type: "other", sentAt: at(0, "08:12"), read: false,
      f: { date: todayISO() },
      body: "水筒を持たせるのを忘れてしまいました。お昼前に届けに行きます。" },
    { kid: "K0008", type: "health", sentAt: at(0, "07:10"), read: true,
      f: { date: todayISO(), temp: "36.6" },
      body: "昨晩は皮膚のかゆみが強く、よく掻いていました。今朝保湿剤を塗っています。様子を見ていただけると助かります。",
      confirmed: { by: "岡田 まい", at: at(0, "08:20") },
      replies: [{ by: "staff", name: "岡田 まい", text: "ご連絡ありがとうございます。園でも様子を見て、かゆがるときは保冷剤で冷やしますね。", at: at(0, "08:20") }] },
    { kid: "K0002", type: "leaveEarly", sentAt: at(-1, "20:15"), read: true,
      f: { date: todayISO(), time: "14:00", who: `母（${g("K0002").name}）`, reason: "通院（歯科）" },
      body: "歯医者の予約があるため、14時にお迎えに行きます。",
      confirmed: { by: "山田 花子", at: at(0, "07:45") },
      replies: [{ by: "staff", name: "山田 花子", text: "承知しました。14:00にお母さまのお迎えをお待ちしています。", at: at(0, "07:45") }] },
    { kid: "K0006", type: "absence", sentAt: at(-2, "19:30"), read: true,
      f: { dateFrom: todayISO(), dateTo: addDays(todayISO(), 2), reason: "家庭の都合", symptom: "", temp: "" },
      body: "祖父母の家に帰省するため、3日間お休みします。",
      confirmed: { by: "青木 りょう", at: at(-1, "08:10") },
      replies: [{ by: "staff", name: "青木 りょう", text: "承知しました。気をつけて行ってらっしゃい。", at: at(-1, "08:10") }] },
    { kid: "K0015", type: "absence", sentAt: at(-1, "06:30"), read: true,
      f: { dateFrom: addDays(todayISO(), -1), dateTo: addDays(todayISO(), -1), reason: "体調不良", symptom: "嘔吐", temp: "37.4" },
      body: "夜中に2回吐いてしまいました。今日はお休みして様子を見ます。",
      confirmed: { by: "森 さとみ", at: at(-1, "07:50") },
      replies: [
        { by: "staff", name: "森 さとみ", text: "ご連絡ありがとうございます。お大事になさってください。", at: at(-1, "07:50") },
        { by: "parent", name: g("K0015").name, text: "ありがとうございます。明日は元気なら登園します。", at: at(-1, "12:10") },
      ] },
    { kid: "K0010", type: "pickup", sentAt: at(-1, "12:40"), read: true,
      f: { date: addDays(todayISO(), -1), time: "17:00", who: `父（${K.K0010 ? K.K0010.guardians[1].name : ""}）` },
      body: "今日は父がお迎えに行きます。",
      confirmed: { by: "石井 なつみ", at: at(-1, "13:00") }, replies: [] },
  ];
  return list.map((m, i) => ({
    id: "M" + String(i + 1).padStart(4, "0"),
    kid: m.kid, type: m.type, sentAt: m.sentAt,
    from: m.from || { ...g(m.kid) },
    f: m.f, body: m.body, read: m.read,
    confirmed: m.confirmed || null,
    replies: m.replies || [],
  }));
}

function loadMessages() {
  try { const s = localStorage.getItem(MSG_KEY); if (s) return JSON.parse(s); } catch (e) {}
  return seedMessages();
}
let MESSAGES = loadMessages();
function persistMessages() { try { localStorage.setItem(MSG_KEY, JSON.stringify(MESSAGES)); } catch (e) {} }
function resetMessages() { try { localStorage.removeItem(MSG_KEY); } catch (e) {} MESSAGES = seedMessages(); }

/* 欠席の症状（病名・症状・体温）と、理由の「・〜」（理由がないときは付けない） */
const symParts = f => [f.illness, f.symptom].filter(Boolean).join("・");
const symText = (f, withTemp = true) => { const s = symParts(f), t = withTemp && f.temp ? `${f.temp}℃` : ""; return s || t ? `（${[s, t].filter(Boolean).join(" ")}）` : ""; };
const rsn = r => (r ? `・${r}` : "");

/* 連絡が関係する日（欠席は期間） */
const msgDates = m => m.type === "absence" ? [m.f.dateFrom, m.f.dateTo] : [m.f.date, m.f.date];
const msgOn = (m, iso) => { const [a, b] = msgDates(m); return a <= iso && iso <= b; };
const unconfirmedCount = () => MESSAGES.filter(m => !m.confirmed).length;
