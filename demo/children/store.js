"use strict";
/* ───────── 園児台帳のデータ管理 ─────────
   いまはブラウザの localStorage に保存する試作版。
   将来サーバー（データベース）に置き換えるときは、load / persist / upsertRecord を差し替える。 */

const SCHOOL = "みどりの森こども園";
const FY = 2026; // 現在の年度
const CLASSES = [
  { id: "hiyoko",   name: "ひよこ組",     age: 0, color: "#F2B84B", teacher: "森 さとみ" },
  { id: "risu",     name: "りす組",       age: 1, color: "#E88D4F", teacher: "林 ゆかり" },
  { id: "usagi",    name: "うさぎ組",     age: 2, color: "#E77FA8", teacher: "石井 なつみ" },
  { id: "tulip",    name: "ちゅーりっぷ組", age: 3, color: "#A77BE0", teacher: "岡田 まい" },
  { id: "sakura",   name: "さくら組",     age: 4, color: "#5B9BE8", teacher: "青木 りょう" },
  { id: "himawari", name: "ひまわり組",   age: 5, color: "#3DB38C", teacher: "山田 花子" },
];
const C = Object.fromEntries(CLASSES.map(c => [c.id, c]));
const classByAge = a => CLASSES[Math.max(0, Math.min(5, a))];

// 一覧の切り替え（退園児は「卒園児」の中に年度別で表示）
const LIST_TABS = {
  enrolled:  { label: "在園児",   all: "すべてのクラス" },
  pending:   { label: "入園予定", all: "すべての入園予定クラス" },
  graduated: { label: "卒園児",   all: "すべての年度" },
};
const STATUS_LABEL = { pending: "入園予定", enrolled: "在園", graduated: "卒園", withdrawn: "退園" };
const listTabOf = k => (k.status === "withdrawn" ? "graduated" : k.status);

/* 日付まわり（日付は "YYYY-MM-DD" の文字列で扱う） */
const birthFYOf = iso => { const [y, m, d] = iso.split("-").map(Number); return (m > 4 || (m === 4 && d >= 2)) ? y : y - 1; };
const fyOf = iso => { const [y, m] = iso.split("-").map(Number); return m >= 4 ? y : y - 1; };
const isoOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayISO = () => isoOf(new Date());
const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return isoOf(d); };

/* 年齢クラスの自動判定：入園予定は入園年度、卒園・退園は最後の年度、在園は今年度の4月1日時点の年齢 */
function autoClass(r) {
  if (!r.birth) return null;
  const bFY = birthFYOf(r.birth);
  if (r.status === "pending" && r.entryDate) return classByAge(fyOf(r.entryDate) - bFY - 1);
  if ((r.status === "graduated" || r.status === "withdrawn") && r.endDate) return classByAge(fyOf(r.endDate) - bFY - 1);
  return classByAge(FY - bFY - 1);
}

/* ───────── サンプルデータ（架空） ───────── */
// [ID, 姓, 名, せい, めい, 性別, 生年月日, 血液型, アレルギー, 既往症, 兄弟ID, 入園時年齢 or 入園日, 通園方法, (卒園年度 or 退園日), (進学先 or 退園理由)]
const SEED = {
  enrolled: [
    ["K0001","鈴木","そうた","すずき","そうた","男","2020-07-03","O型",[],["熱性けいれん（2歳時）"],["K0009"],0,"園バス"],
    ["K0002","田中","ひなた","たなか","ひなた","女","2020-11-21","A型",["小麦"],[],[],1,"徒歩"],
    ["K0003","伊藤","れん","いとう","れん","男","2021-02-08","B型",[],[],[],3,"自家用車"],
    ["K0004","佐藤","ゆい","さとう","ゆい","女","2021-06-14","A型",["卵"],["気管支喘息"],["K0012"],1,"自家用車"],
    ["K0005","渡辺","はるき","わたなべ","はるき","男","2021-09-30","AB型",[],[],[],2,"園バス"],
    ["K0006","山本","さな","やまもと","さな","女","2022-01-17","O型",["そば","落花生"],[],[],0,"徒歩"],
    ["K0007","高橋","りん","たかはし","りん","女","2022-05-05","B型",[],[],["K0017"],1,"自家用車"],
    ["K0008","中村","いつき","なかむら","いつき","男","2022-08-19","A型",["乳"],["アトピー性皮膚炎"],[],3,"園バス"],
    ["K0009","鈴木","めい","すずき","めい","女","2023-06-27","O型",[],[],["K0001"],0,"園バス"],
    ["K0010","小林","あおい","こばやし","あおい","男","2023-10-12","A型",[],[],["K0020"],1,"自家用車"],
    ["K0011","加藤","ことね","かとう","ことね","女","2024-02-03","不明",["卵"],[],[],1,"徒歩"],
    ["K0012","佐藤","はると","さとう","はると","男","2024-05-22","A型",[],[],["K0004"],0,"自家用車"],
    ["K0013","吉田","みお","よしだ","みお","女","2024-09-09","不明",[],["川崎病（1歳時）"],[],0,"自家用車"],
    ["K0014","山田","ゆうま","やまだ","ゆうま","男","2025-01-15","不明",[],[],[],1,"徒歩"],
    ["K0015","松本","えま","まつもと","えま","女","2025-06-02","不明",[],[],[],0,"自家用車"],
    ["K0016","井上","あさひ","いのうえ","あさひ","男","2025-10-28","不明",[],[],[],0,"自家用車"],
  ],
  pending: [
    ["K0017","高橋","そら","たかはし","そら","男","2026-05-10","不明",[],[],["K0007"],"2027-04-01","自家用車"],
    ["K0018","清水","ゆうと","しみず","ゆうと","男","2025-12-01","不明",[],[],[],"2027-01-05","自家用車"],
    ["K0019","森田","こうき","もりた","こうき","男","2024-08-20","不明",["えび"],[],[],"2027-04-01","徒歩"],
    ["K0020","小林","あかり","こばやし","あかり","女","2023-11-03","A型",[],[],["K0010"],"2027-04-01","自家用車"],
  ],
  graduated: [
    ["K0901","木村","そら","きむら","そら","男","2019-08-11","A型",[],[],[],1,"園バス",2025,"みどり市立青葉小学校"],
    ["K0902","林","さくら","はやし","さくら","女","2019-12-24","O型",["キウイ"],[],[],3,"徒歩",2025,"みどり市立さくら小学校"],
    ["K0903","渡辺","ゆず","わたなべ","ゆず","女","2020-02-14","B型",[],[],[],2,"自家用車",2025,"みどり市立青葉小学校"],
    ["K0801","池田","けんと","いけだ","けんと","男","2018-05-30","AB型",[],["気管支喘息"],[],0,"園バス",2024,"みどり市立青葉小学校"],
    ["K0802","岡本","ゆな","おかもと","ゆな","女","2018-10-02","A型",[],[],[],2,"自家用車",2024,"私立ひかり学園小学校"],
  ],
  withdrawn: [
    ["K0021","前田","ひろと","まえだ","ひろと","男","2022-03-10","A型",[],[],[],"2024-04-01","徒歩","2026-08-31","転居のため（県外へ）"],
  ],
};
const FATHERS = ["健一","大輔","拓也","直樹","翔太","和也","亮","誠"];
const MOTHERS = ["美咲","彩","真由美","香織","由美","恵","千春","沙織"];
const GRANDS = ["さよ子","和子","幸子","節子"];
const JOBS = ["みどり市役所","さくら総合病院","株式会社ひかり商事","自営業（飲食店）","青葉小学校","株式会社みらい工業","みどり信用金庫","在宅勤務"];
const TOWNS = ["さくら町","あおば台","ひかりが丘","みなと町","かえで通り","すずらん台"];
const BUS_COURSES = ["Aコース（さくら町方面）", "Bコース（あおば台方面）"];

function seedRecords() {
  const out = [];
  let n = 0;
  for (const status of ["enrolled", "pending", "graduated", "withdrawn"]) {
    for (const r of SEED[status]) {
      n++;
      const [id, sei, mei, seiK, meiK, gender, birth, blood, allergies, history, siblings] = r;
      const bFY = birthFYOf(birth);
      const f = [...sei].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 8; // 同じ姓＝同じ家族
      let entryDate, endDate = null, school = "", leaveReason = "";
      if (status === "pending") entryDate = r[11];
      else if (status === "withdrawn") { entryDate = r[11]; endDate = r[13]; leaveReason = r[14]; }
      else {
        entryDate = `${bFY + 1 + r[11]}-04-01`;
        if (status === "graduated") { endDate = `${r[13] + 1}-03-31`; school = r[14]; }
      }
      const age = autoClass({ status, birth, entryDate, endDate }).age;
      const shortTime = n % 5 === 0, edu = age >= 3 && n % 4 === 0;
      const early = !shortTime && !edu && n % 4 === 1 ? "07:30-08:00" : "";
      const extended = !shortTime && !edu && n % 3 === 0 ? ["16:00-17:00", "16:00-18:00", "16:00-19:00"][(n / 3) % 3] : "";
      const mother = `${sei} ${MOTHERS[f]}`, father = `${sei} ${FATHERS[f]}`, grand = `${sei} ${GRANDS[f % 4]}`;
      const mTel = `080-${4300 + f * 17}-${String(5100 + f * 193).slice(-4)}`;
      const fTel = `090-${2100 + f * 11}-${String(3000 + f * 271).slice(-4)}`;
      const gTel = `0${42 + f}-${300 + f * 9}-${String(2000 + f * 311).slice(-4)}`;
      out.push({
        id, sei, mei, seiK, meiK, gender, birth, blood,
        allergies: [...allergies], history: [...history], siblings: [...siblings],
        zip: `${180 + f}-${String(1000 + f * 137).slice(-4)}`,
        address: `〇〇県みどり市${TOWNS[f % TOWNS.length]}${(f % 4) + 1}-${(f * 3) % 20 + 1}-${(f * 7) % 15 + 1}`,
        status, entryDate, endDate, school, leaveReason,
        nintei: age < 3 ? "3号認定" : edu ? "1号認定" : "2号認定",
        clsOverride: "",
        hours: shortTime ? "保育短時間" : edu ? "教育時間（1号）" : "保育標準時間",
        commute: r[12],
        busCourse: r[12] === "園バス" ? BUS_COURSES[n % 2] : "",
        arrive: early ? "07:30" : ["08:00","08:15","08:30","09:00"][n % 4],
        leave: extended ? extended.slice(-5) : shortTime ? "15:00" : edu ? "14:00" : ["15:00","15:30","16:00","16:00"][n % 4],
        early,  // 早朝保育の時間帯（"07:30-08:00" の形。空＝利用なし）
        extended, // 延長保育の時間帯（同上）
        pickup: `母・父・祖母（${grand}）`,
        guardians: [
          { name: mother, rel: "母", tel: mTel, job: JOBS[(f + 3) % JOBS.length] },
          { name: father, rel: "父", tel: fTel, job: JOBS[f] },
        ],
        email: `family${id.slice(1)}@example.jp`,
        emergency: [
          { name: mother, rel: "母・携帯", tel: mTel },
          { name: father, rel: "父・携帯", tel: fTel },
          { name: grand, rel: "祖母・自宅", tel: gTel },
        ],
        lastLogin: status === "enrolled" ? "2026-12-08 19:42" : "",
        pwIssuedAt: entryDate,
      });
    }
  }
  return out;
}

/* ───────── 保存と読み込み ───────── */
const STORE_KEY = "kodomoen.children.v1";
let RECORDS = load();
let KIDS = [], K = {};

function load() {
  try { const s = localStorage.getItem(STORE_KEY); if (s) return JSON.parse(s).map(migrate); } catch (e) { /* 読めなければサンプルを使う */ }
  return seedRecords();
}
// 以前の形式（早朝・延長保育が オン／オフ だったころ）のデータを時間帯の形に直す
function migrate(r) {
  if (typeof r.early !== "string") r.early = r.early ? slotKey(SETTINGS.earlySlots[0] || DEFAULT_SETTINGS.earlySlots[0]) : "";
  if (typeof r.extended !== "string") { const x = SETTINGS.extendedSlots; r.extended = r.extended ? slotKey(x[x.length - 1] || DEFAULT_SETTINGS.extendedSlots[2]) : ""; }
  return r;
}
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(RECORDS)); } catch (e) { /* 容量不足などは無視（試作版） */ }
}
function resetStore() {
  try { localStorage.removeItem(STORE_KEY); } catch (e) {}
  RECORDS = seedRecords();
  rebuild();
}

/* 画面で使う形に変換（名前・年齢クラス・在籍期間など） */
function derive(r) {
  const auto = autoClass(r) || CLASSES[0];
  const cls = r.clsOverride && C[r.clsOverride] ? C[r.clsOverride] : auto;
  const bFY = birthFYOf(r.birth);
  return {
    ...r,
    name: `${r.sei} ${r.mei}`, kana: `${r.seiK} ${r.meiK}`,
    honor: r.gender === "男" ? "くん" : "ちゃん",
    birthFY: bFY,
    entryFY: fyOf(r.entryDate),
    endFY: r.endDate ? fyOf(r.endDate) : null,
    cls: cls.id, autoCls: auto.id,
    left: r.status === "graduated" || r.status === "withdrawn",
    expectedEnd: `${bFY + 7}-03-31`, // 年長の年度末
  };
}
function rebuild() {
  KIDS = RECORDS.map(derive);
  K = Object.fromEntries(KIDS.map(k => [k.id, k]));
  // 出席番号：在園児のみ、クラス内でふりがな順
  CLASSES.forEach(c => {
    KIDS.filter(k => k.status === "enrolled" && k.cls === c.id)
      .sort((a, b) => a.kana.localeCompare(b.kana, "ja")).forEach((k, i) => (k.no = i + 1));
  });
}

/* 登録・更新。兄弟設定は相手側にも自動で反映する */
function upsertRecord(rec) {
  const old = RECORDS.find(r => r.id === rec.id);
  const before = new Set(old ? old.siblings : []), after = new Set(rec.siblings);
  RECORDS.forEach(r => {
    if (r.id === rec.id) return;
    if (after.has(r.id) && !r.siblings.includes(rec.id)) r.siblings.push(rec.id);
    if (before.has(r.id) && !after.has(r.id)) r.siblings = r.siblings.filter(x => x !== rec.id);
  });
  if (old) RECORDS[RECORDS.indexOf(old)] = rec; else RECORDS.push(rec);
  persist();
  rebuild();
}
function patchRecord(id, patch) {
  const r = RECORDS.find(x => x.id === id);
  Object.assign(r, patch);
  persist();
  rebuild();
}
function nextId() {
  const nums = RECORDS.map(r => parseInt(r.id.slice(1), 10)).filter(n => n < 800);
  return "K" + String(Math.max(0, ...nums) + 1).padStart(4, "0");
}
const loginIdOf = r => `${r.id.toLowerCase()}-${r.seiK.length}${r.meiK.length}${r.id.slice(-2)}`;

rebuild();
