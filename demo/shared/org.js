"use strict";
/* ───────── 園・クラス・職員の設定（設定画面で編集し、各画面で共通に使う） ─────────
   ../shared/settings.js の後、../children/store.js の前に読み込む。
   いまはブラウザの localStorage に保存する試作版。 */

const ORG_KEY = "kodomoen.org.v1";
const fyNow = () => { const d = new Date(); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; };

const SCHOOL_TYPES = ["幼保連携型認定こども園", "幼稚園型認定こども園", "保育所型認定こども園", "地方裁量型認定こども園", "認可保育所", "小規模保育事業", "幼稚園"];
const STAFF_ROLES = ["園長", "副園長", "教頭", "主幹保育教諭", "主任保育教諭", "保育教諭", "保育士", "幼稚園教諭", "保育補助", "看護師", "栄養士", "調理員", "事務員", "用務員", "その他"];
const EMP_TYPES = ["常勤", "短時間正職員", "パート", "非常勤", "派遣"];
const QUALS = ["保育士", "幼稚園教諭免許", "看護師", "栄養士", "調理師", "子育て支援員"];
const ASSIGN_POS = ["担任", "副担任", "補助"];
/* 権限：できることの範囲 */
const PERMS = {
  admin:  { label: "管理者",   color: "red",    desc: "すべての画面と設定（職員の登録・権限の変更を含む）" },
  chief:  { label: "主任",     color: "orange", desc: "全クラスの園児・連絡・記録、職員の出退勤の確認と修正" },
  teacher:{ label: "担任",     color: "blue",   desc: "担当クラスの園児・連絡・記録・ドキュメンテーション" },
  staff:  { label: "一般職員", color: "green",  desc: "連絡帳・デイリーボードの入力、自分の出退勤の確認" },
  view:   { label: "閲覧のみ", color: "gray",   desc: "見ることだけできます（入力・送信はできません）" },
};
const SHIFT_KEYS = { rot: "早番・中番・遅番の交代", day: "日勤 8:30〜17:30", cook: "調理 8:00〜17:00", part: "パート 9:00〜14:00" };
const CLASS_COLORS = ["#F2B84B", "#E88D4F", "#E77FA8", "#A77BE0", "#5B9BE8", "#3DB38C", "#4FB6C9", "#8E8E93", "#D9675F", "#9C8B5E"];

/* ── 初期値（サンプル・架空） ── */
function defaultOrg() {
  const fy = fyNow();
  const classes = [
    { id: "hiyoko",   name: "ひよこ組",       kana: "ひよこぐみ",     age: 0, color: "#F2B84B", cap: 6,  room: "ほふく室" },
    { id: "risu",     name: "りす組",         kana: "りすぐみ",       age: 1, color: "#E88D4F", cap: 12, room: "1歳児室" },
    { id: "usagi",    name: "うさぎ組",       kana: "うさぎぐみ",     age: 2, color: "#E77FA8", cap: 18, room: "2歳児室" },
    { id: "tulip",    name: "ちゅーりっぷ組", kana: "ちゅーりっぷぐみ", age: 3, color: "#A77BE0", cap: 25, room: "3歳児室" },
    { id: "sakura",   name: "さくら組",       kana: "さくらぐみ",     age: 4, color: "#5B9BE8", cap: 28, room: "4歳児室" },
    { id: "himawari", name: "ひまわり組",     kana: "ひまわりぐみ",   age: 5, color: "#3DB38C", cap: 28, room: "5歳児室" },
  ];
  const order = classes.map(c => c.id);
  // [ID, 氏名, ふりがな, 役職, 担当クラス, 雇用, 勤務, 権限, 入職年度, 資格, 立場]
  const rows = [
    ["S001", "佐藤 和子", "さとう かずこ", "園長", "", "常勤", "day", "admin", 2004, ["保育士", "幼稚園教諭免許"]],
    ["S002", "鈴木 恵子", "すずき けいこ", "主任保育教諭", "", "常勤", "day", "chief", 2009, ["保育士", "幼稚園教諭免許"]],
    ["S003", "森 さとみ", "もり さとみ", "保育教諭", "hiyoko", "常勤", "rot0", "teacher", 2015, ["保育士", "幼稚園教諭免許"]],
    ["S004", "林 ゆかり", "はやし ゆかり", "保育教諭", "risu", "常勤", "rot1", "teacher", 2017, ["保育士", "幼稚園教諭免許"]],
    ["S005", "石井 なつみ", "いしい なつみ", "保育教諭", "usagi", "常勤", "rot2", "teacher", 2019, ["保育士", "幼稚園教諭免許"]],
    ["S006", "岡田 まい", "おかだ まい", "保育教諭", "tulip", "常勤", "rot0", "teacher", 2016, ["保育士", "幼稚園教諭免許"]],
    ["S007", "青木 りょう", "あおき りょう", "保育教諭", "sakura", "常勤", "rot1", "teacher", 2020, ["保育士", "幼稚園教諭免許"]],
    ["S008", "山田 花子", "やまだ はなこ", "保育教諭", "himawari", "常勤", "rot2", "teacher", 2013, ["保育士", "幼稚園教諭免許"]],
    ["S009", "高橋 由美", "たかはし ゆみ", "保育教諭", "hiyoko", "常勤", "rot1", "staff", 2022, ["保育士"], "副担任"],
    ["S010", "佐々木 美穂", "ささき みほ", "保育教諭", "sakura", "常勤", "rot2", "staff", 2023, ["保育士", "幼稚園教諭免許"], "副担任"],
    ["S011", "伊藤 さくら", "いとう さくら", "保育教諭", "usagi", "常勤", "rot0", "staff", 2024, ["保育士"], "副担任"],
    ["S012", "中島 和也", "なかじま かずや", "保育教諭", "", "常勤", "rot1", "staff", 2021, ["保育士", "幼稚園教諭免許"]],
    ["S013", "小川 洋子", "おがわ ようこ", "調理員", "", "常勤", "cook", "staff", 2011, ["調理師"]],
    ["S014", "西村 まり", "にしむら まり", "保育補助", "", "パート", "part", "view", 2025, ["子育て支援員"]],
  ];
  const staff = rows.map(([id, name, kana, role, cls, emp, sh, perm, since, quals, pos], i) => {
    // 年度ごとの担当クラスの履歴（サンプル：毎年となりのクラスへ）
    const assign = [];
    if (cls) for (let y = fy, n = 0; y >= Math.max(since, fy - 4); y--, n++) {
      assign.push({ fy: y, cls: [order[(order.indexOf(cls) - n + 60) % 6]], pos: y === fy ? (pos || "担任") : n % 2 ? "副担任" : (pos || "担任") });
    }
    return {
      id, name, kana, role, emp, perm, site: "main", active: true,
      shift: sh.startsWith("rot") ? "rot" : sh, rot: sh.startsWith("rot") ? +sh.slice(3) : (i % 3),
      hired: `${since}-04-01`, email: `staff${id.slice(1)}@midori-mori.example`, quals, assign, note: "",
    };
  });
  const infants = ["hiyoko", "risu", "usagi"], kids = ["tulip", "sakura", "himawari"];
  return {
    school: {
      corp: "社会福祉法人 みどりの森福祉会", name: "みどりの森こども園", kana: "みどりのもりこどもえん",
      type: "幼保連携型認定こども園", zip: "180-0001", address: "〇〇県みどり市みどり町1-2-3",
      tel: "0422-00-1234", fax: "0422-00-1235", email: "info@midori-mori.example", director: "佐藤 和子",
      cap: 117, saturday: true,
      hours: {
        weekday: { open: "07:00", close: "19:00" },
        saturday: { open: "07:30", close: "18:00" },
        standard: { start: "07:00", end: "18:00" },   // 保育標準時間（2・3号）
        short: { start: "08:30", end: "16:30" },      // 保育短時間（2・3号）
        edu: { start: "09:00", end: "14:00" },        // 教育時間（1号）
      },
    },
    account: { schoolId: "MDR-0001", adminName: "佐藤 和子", email: "admin@midori-mori.example", tel: "0422-00-1234", plan: "試作版" },
    sites: [{ id: "main", name: "" }, { id: "annex", name: "みどりの森こども園 分園" }],  // main の名前は園の名前を使う
    classes,
    groups: [
      { id: "G01", name: "乳児クラス", color: "#F2B84B", classes: infants, kids: [], note: "0〜2歳児" },
      { id: "G02", name: "幼児クラス", color: "#5B9BE8", classes: kids, kids: [], note: "3〜5歳児" },
      { id: "G03", name: "たてわり あおぞら", color: "#4FB6C9", classes: [], kids: ["K0001", "K0004", "K0008", "K0003"], note: "異年齢の活動" },
      { id: "G04", name: "たてわり にじいろ", color: "#E77FA8", classes: [], kids: ["K0002", "K0005", "K0006", "K0007"], note: "異年齢の活動" },
    ],
    staff,
  };
}

function loadOrg() {
  const d = defaultOrg();
  try {
    const s = JSON.parse(localStorage.getItem(ORG_KEY) || "null");
    if (s && s.classes?.length) {
      return { ...d, ...s, school: { ...d.school, ...s.school, hours: { ...d.school.hours, ...(s.school?.hours || {}) } }, account: { ...d.account, ...s.account } };
    }
  } catch (e) {}
  return d;
}
let ORG = loadOrg();
function saveOrg() { try { localStorage.setItem(ORG_KEY, JSON.stringify(ORG)); return true; } catch (e) { return false; } }
function resetOrg() { localStorage.removeItem(ORG_KEY); ORG = defaultOrg(); }

/* 便利な関数 */
const siteName = id => (id === "main" ? ORG.school.name : ORG.sites.find(s => s.id === id)?.name || "");
const assignOf = (s, fy = fyNow()) => s.assign?.find(a => a.fy === fy) || null;
const staffOfClass = (clsId, fy = fyNow()) => ORG.staff.filter(s => s.active && assignOf(s, fy)?.cls.includes(clsId))
  .sort((a, b) => ASSIGN_POS.indexOf(assignOf(a, fy).pos) - ASSIGN_POS.indexOf(assignOf(b, fy).pos));
const teacherText = (clsId, fy = fyNow()) => {
  const list = staffOfClass(clsId, fy), main = list.filter(s => assignOf(s, fy).pos === "担任");
  return (main.length ? main : list).map(s => s.name).join("・");
};
const ageLabel = a => `${a}歳児`;
const groupMembers = (g, kids) => kids.filter(k => k.status === "enrolled" && (g.classes.includes(k.cls) || g.kids.includes(k.id)));
