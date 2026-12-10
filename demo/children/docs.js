"use strict";
/* ───────── 個人帳票：様式の定義と入力・保存・印刷 ─────────
   store.js と app.js の後に読み込む。
   入力内容はブラウザの localStorage に保存する試作版。 */

const DOC_KEY = "kodomoen.docs.v1";
let DOCS = (() => { try { return JSON.parse(localStorage.getItem(DOC_KEY) || "{}"); } catch (e) { return {}; } })();
const persistDocs = () => { try { localStorage.setItem(DOC_KEY, JSON.stringify(DOCS)); } catch (e) {} };
const getDoc = (kid, key) => DOCS[kid]?.[key] || null;

/* ───── 様式を書くための部品 ───── */
const T = (k, label, o = {}) => ({ k, label, type: "text", ...o });
const D = (k, label, o = {}) => ({ k, label, type: "date", ...o });
const TA = (k, label, rows = 3, o = {}) => ({ k, label, type: "textarea", rows, ...o });
const R = (k, label, options, o = {}) => ({ k, label, type: "radio", options, ...o });
const CH = (k, label, options, o = {}) => ({ k, label, type: "checks", options, ...o });
const TB = (k, label, cols, rows, o = {}) => ({ k, label, type: "table", cols, rows, ...o });
const SEC = (title, fields) => ({ title, fields });
const NOTE = html => ({ type: "note", html });
const HEAD = (text, o = {}) => ({ type: "heading", text, ...o });
const STAMPS = labels => ({ type: "stamps", labels });

/* ───── 台帳から自動で書き込む値 ───── */
const P = {
  name: k => k.name, kana: k => k.kana, gender: k => k.gender, birth: k => k.birth,
  address: k => `${k.zip ? "〒" + k.zip + " " : ""}${k.address}`,
  cls: k => `${C[k.cls].name}（${C[k.cls].age}歳児）`, teacher: k => C[k.cls].teacher,
  parent: k => k.guardians[0]?.name || "", parentTel: k => k.guardians[0]?.tel || "",
  family: k => [
    ...k.guardians.map(g => [g.rel, g.name, "", g.job, g.tel]),
    ...k.siblings.filter(id => K[id]).map(id => { const s = K[id]; return ["きょうだい", s.name, `${fmtDate(s.birth)}生`, s.left ? STATUS_LABEL[s.status] : `当園 ${C[s.cls].name}`, ""]; }),
  ],
  emergency: k => k.emergency.map((e, i) => [String(i + 1), `${e.name}（${e.rel}）`, e.tel]),
};
const ALLERGY_MAP = { "卵": "鶏卵", "乳": "牛乳・乳製品", "落花生": "落花生（ピーナッツ）", "キウイ": "キウイフルーツ" };

const TEN_SUGATA = ["健康な心と体", "自立心", "協同性", "道徳性・規範意識の芽生え", "社会生活との関わり", "思考力の芽生え", "自然との関わり・生命尊重", "数量や図形、標識や文字などへの関心・感覚", "言葉による伝え合い", "豊かな感性と表現"];

/* ───── 8種類の様式 ───── */
const DOC_DEFS = {
  jidohyo: {
    title: "児童票", sub: "入園時に保護者が記入し、園で保管する基本台帳です。",
    sections: [
      SEC("園児", [
        T("kana", "ふりがな", { half: true, pre: P.kana }), R("gender", "性別", ["男", "女"], { half: true, pre: P.gender }),
        T("name", "氏名", { half: true, pre: P.name, big: true }), D("birth", "生年月日", { half: true, pre: P.birth }),
        T("address", "現住所", { pre: P.address }),
        T("homeTel", "自宅電話", { half: true }), T("email", "メール", { half: true, pre: k => k.email }),
      ]),
      SEC("入園", [
        D("entry", "入園年月日", { half: true, pre: k => k.entryDate }), T("cls", "クラス", { half: true, pre: P.cls }),
        R("nintei", "認定区分", ["1号認定", "2号認定", "3号認定"], { pre: k => k.nintei }),
        R("hours", "保育時間", ["保育標準時間", "保育短時間", "教育時間（1号）"], { pre: k => k.hours }),
      ]),
      SEC("家族構成", [TB("family", "", ["続柄", "氏名", "生年月日・年齢", "勤務先・学校名", "連絡先"], 6, { pre: P.family })]),
      SEC("生育歴", [
        T("gestation", "在胎週数", { half: true, unit: "週" }), T("birthWeight", "出生時体重", { half: true, unit: "g" }),
        R("delivery", "分娩の状況", ["正常分娩", "帝王切開", "その他"], { other: true }),
        TB("milestone", "発達の目安（か月）", ["首すわり", "寝返り", "ひとり座り", "はいはい", "ひとり歩き", "初めての言葉"], 1),
      ]),
      SEC("既往歴・予防接種", [
        CH("illness", "かかった病気", ["麻しん", "風しん", "水痘", "おたふくかぜ", "突発性発疹", "手足口病", "ヘルパンギーナ", "RSウイルス感染症", "川崎病", "熱性けいれん", "気管支喘息"], {
          other: true, pre: k => ["麻しん", "風しん", "水痘", "おたふくかぜ", "突発性発疹", "手足口病", "ヘルパンギーナ", "RSウイルス感染症", "川崎病", "熱性けいれん", "気管支喘息"].filter(x => k.history.some(h => h.includes(x))) }),
        CH("vaccine", "接種済みの予防接種", ["BCG", "五種混合（四種混合）", "ヒブ", "小児用肺炎球菌", "B型肝炎", "ロタウイルス", "MR（麻しん風しん）", "水痘", "おたふくかぜ", "日本脳炎"], { other: true }),
      ]),
      SEC("健康", [
        T("allergy", "アレルギー", { pre: k => k.allergies.join("、") || "なし" }),
        T("chronic", "既往症・持病", { pre: k => k.history.join("、") || "なし" }),
        T("doctor", "かかりつけ医", { half: true }), T("doctorTel", "電話", { half: true }),
      ]),
      SEC("記入", [D("writtenAt", "記入日", { half: true, pre: k => k.entryDate }), T("writer", "記入者（保護者）", { half: true, pre: P.parent })]),
      STAMPS(["園長", "主任", "担任"]),
    ],
  },

  katei: {
    title: "家庭状況調査票", sub: "家庭での生活の様子を把握し、園での保育に生かすための調査票です。",
    sections: [
      SEC("園児", [T("name", "氏名", { half: true, pre: P.name, big: true }), T("cls", "クラス", { half: true, pre: P.cls })]),
      SEC("家族構成", [
        TB("family", "", ["続柄", "氏名", "生年月日・年齢", "勤務先・学校名", "連絡先"], 5, { pre: P.family }),
        T("mainCarer", "主に保育している人", { half: true }), T("pets", "ペット", { half: true }),
      ]),
      SEC("送迎", [
        T("commute", "通園方法", { half: true, pre: k => k.commute + (k.busCourse ? `（${k.busCourse}）` : "") }),
        T("pickup", "お迎えに来る人", { half: true, pre: k => k.pickup }),
        T("dropTime", "登園時刻", { half: true, pre: k => tm(k.arrive) }), T("pickTime", "降園時刻", { half: true, pre: k => tm(k.leave) }),
      ]),
      SEC("生活リズム（平日）", [
        TB("rhythm", "", ["起床", "朝食", "夕食", "入浴", "就寝"], 1),
        R("nap", "家での昼寝", ["する", "しない", "日による"]),
      ]),
      SEC("食事・排泄・睡眠", [
        T("likes", "好きな食べ物"), T("dislikes", "苦手な食べ物"),
        R("eating", "食べ方", ["ひとりで食べる", "一部手伝いが必要", "全面的に介助"]),
        R("toilet", "排泄", ["おむつ", "トレーニング中", "自立（失敗あり）", "自立"]),
        T("sleepHabit", "寝つき・眠るときの癖"),
      ]),
      SEC("子どもの様子", [
        TA("personality", "性格・好きな遊び", 2), TA("homeCare", "家庭で気をつけていること", 2), TA("requests", "園への要望・相談したいこと", 2),
      ]),
      SEC("記入", [D("writtenAt", "記入日", { half: true }), T("writer", "記入者（保護者）", { half: true, pre: P.parent })]),
      STAMPS(["園長", "主任", "担任"]),
    ],
  },

  kenshin: {
    title: "健康診断票", sub: "身体計測と園医による内科・歯科健診の記録です。",
    sections: [
      SEC("園児", [
        T("name", "氏名", { half: true, pre: P.name, big: true }), T("cls", "クラス", { half: true, pre: P.cls }),
        D("birth", "生年月日", { half: true, pre: P.birth }), R("gender", "性別", ["男", "女"], { half: true, pre: P.gender }),
      ]),
      SEC(`身体計測（${FY}年度）`, [TB("measure", "", ["測定日", "身長（cm）", "体重（kg）", "カウプ指数"], 12, {
        pre: k => measurements(k).list.map(m => [`${m.date.getMonth() + 1}月${m.date.getDate()}日`, m.h.toFixed(1), m.w.toFixed(1), (m.w * 1000 / (m.h * m.h) * 10).toFixed(1)]) })]),
      SEC("内科健診", [
        D("naikaSpring", "春の実施日", { half: true, pre: () => `${FY}-05-20` }), D("naikaAutumn", "秋の実施日", { half: true, pre: () => `${FY}-11-18` }),
        TB("naika", "", ["項目", "春", "秋"], 6, {
          rowLabels: ["栄養状態", "脊柱・胸郭", "皮膚", "心臓", "呼吸器", "その他の所見"],
          pre: k => [["", "良", "良"], ["", "異常なし", "異常なし"],
            ["", k.history.some(h => h.includes("アトピー")) ? "湿疹あり（経過観察）" : "異常なし", k.history.some(h => h.includes("アトピー")) ? "湿疹あり（経過観察）" : "異常なし"],
            ["", "異常なし", "異常なし"], ["", k.history.some(h => h.includes("喘息")) ? "喘鳴なし（既往あり）" : "異常なし", "異常なし"], ["", "", ""]] }),
        T("naikaDoctor", "園医（内科）", { half: true, pre: () => "みどり小児科クリニック" }),
      ]),
      SEC("歯科健診", [
        D("shikaSpring", "春の実施日", { half: true, pre: () => `${FY}-06-03` }), D("shikaAutumn", "秋の実施日", { half: true }),
        TB("shika", "", ["項目", "春", "秋"], 5, {
          rowLabels: ["むし歯（未処置）", "むし歯（処置済）", "歯垢の状態", "歯肉の状態", "その他の所見"],
          pre: () => [["", "0本", ""], ["", "0本", ""], ["", "少ない", ""], ["", "異常なし", ""], ["", "", ""]] }),
        T("shikaDoctor", "園医（歯科）", { half: true, pre: () => "あおば歯科医院" }),
      ]),
      SEC("視力・聴力（3歳以上）・その他", [T("vision", "視力", { half: true }), T("hearing", "聴力", { half: true }), TA("notes", "保護者への連絡・園での配慮", 2)]),
      STAMPS(["園長", "看護師", "担任"]),
    ],
  },

  mendan: {
    title: "保護者面談記録", sub: "保護者との面談の内容と、共有・確認した事項の記録です。",
    sections: [
      SEC("園児", [T("name", "氏名", { half: true, pre: P.name, big: true }), T("cls", "クラス", { half: true, pre: P.cls })]),
      SEC("面談", [
        D("date", "面談日", { half: true }), T("time", "時間", { half: true, ph: "15:00〜15:30" }),
        T("place", "場所", { half: true, pre: () => "保育室" }), R("kind", "種類", ["定期面談", "個別相談", "その他"], { half: true }),
        T("parents", "出席者（保護者）", { half: true, pre: P.parent }), T("staff", "出席者（職員）", { half: true, pre: P.teacher }),
      ]),
      SEC("面談の内容", [
        TA("homeLife", "家庭での様子（保護者より）", 4), TA("schoolLife", "園での様子（保育者より）", 4),
        TA("consult", "相談内容・保護者の思い", 4), TA("agreed", "共有・確認した事項", 3), TA("followup", "今後の対応", 3),
      ]),
      SEC("記録", [D("nextDate", "次回の予定", { half: true }), T("recorder", "記録者", { half: true, pre: P.teacher })]),
      STAMPS(["園長", "主任", "担任"]),
    ],
  },

  shidou: {
    title: "個別指導計画", sub: "一人ひとりの発達に合わせた月ごとの指導計画です。",
    sections: [
      SEC("対象", [
        T("month", "対象月", { half: true, pre: () => `${FY}年12月` }), T("age", "年齢（月齢）", { half: true, pre: k => ageText(k.birth) }),
        T("name", "氏名", { half: true, pre: P.name, big: true }), T("teacher", "担当保育者", { half: true, pre: P.teacher }),
      ]),
      SEC("", [TA("prevState", "前月の子どもの姿", 4), TA("aim", "ねらい", 3)]),
      SEC("内容", [
        TA("care", "養護（生命の保持・情緒の安定）", 3),
        TA("health", "健康", 2), TA("relations", "人間関係", 2), TA("env", "環境", 2), TA("words", "言葉", 2), TA("expr", "表現", 2),
      ]),
      SEC("", [TA("support", "環境構成・保育者の援助と配慮", 4), TA("family", "家庭との連携", 3), TA("review", "評価・反省（月末に記入）", 4)]),
      STAMPS(["園長", "主任", "担任"]),
    ],
  },

  yoroku: {
    title: "保育要録", sub: "小学校へ子どもの育ちを引き継ぐための記録です（保育所児童保育要録の様式に準じています）。",
    sections: [
      HEAD("入所に関する記録"),
      SEC("児童", [
        T("kana", "ふりがな", { half: true, pre: P.kana }), R("gender", "性別", ["男", "女"], { half: true, pre: P.gender }),
        T("name", "氏名", { half: true, pre: P.name, big: true }), D("birth", "生年月日", { half: true, pre: P.birth }),
        T("address", "現住所", { pre: P.address }),
      ]),
      SEC("保護者", [T("parentName", "氏名", { half: true, pre: P.parent }), T("parentAddress", "現住所", { half: true, pre: P.address })]),
      SEC("入所・就学", [
        D("entry", "入所年月日", { half: true, pre: k => k.entryDate }), D("leave", "卒所年月日", { half: true, pre: k => k.endDate || k.expectedEnd }),
        T("school", "就学先", { pre: k => k.school }),
        T("facility", "施設名・所在地", { pre: () => `${SCHOOL}　〇〇県みどり市` }),
        T("director", "施設長氏名", { half: true }), T("teacherName", "担当保育士氏名", { half: true, pre: P.teacher }),
      ]),
      HEAD("保育に関する記録", { pageBreak: true }),
      SEC("保育の過程と子どもの育ちに関する事項", [
        TA("focusYear", "最終年度の重点", 3), TA("focusPersonal", "個人の重点", 3),
        TA("growth", "保育の展開と子どもの育ち", 10), TA("special", "特に配慮すべき事項", 3),
      ]),
      SEC("最終年度に至るまでの育ちに関する事項", [TA("before", "", 5)]),
      NOTE(`<b>幼児期の終わりまでに育ってほしい姿</b>（記入の際の参考）<br>${TEN_SUGATA.map((s, i) => `${"①②③④⑤⑥⑦⑧⑨⑩"[i]} ${s}`).join("　")}`),
      STAMPS(["施設長", "担当保育士"]),
    ],
  },

  allergy: {
    title: "アレルギー対応票", sub: "食物アレルギーのある園児について、保護者・園・医師で共有する対応票です。",
    sections: [
      SEC("園児", [
        T("name", "氏名", { half: true, pre: P.name, big: true }), T("cls", "クラス", { half: true, pre: P.cls }),
        D("birth", "生年月日", { half: true, pre: P.birth }), R("gender", "性別", ["男", "女"], { half: true, pre: P.gender }),
      ]),
      SEC("アレルギーの原因と症状", [
        CH("foods", "原因食物", ["鶏卵", "牛乳・乳製品", "小麦", "そば", "落花生（ピーナッツ）", "えび", "かに", "くるみ", "大豆", "ごま", "キウイフルーツ", "魚卵"], {
          other: true, pre: k => k.allergies.map(a => ALLERGY_MAP[a] || a),
        }),
        CH("symptoms", "これまでの症状", ["じんましん・皮膚の赤み", "かゆみ", "嘔吐・腹痛", "せき・ゼーゼー", "呼吸困難", "アナフィラキシーショック"], { other: true }),
      ]),
      SEC("除去と給食での対応", [
        R("level", "除去の程度", ["完全除去", "一部除去（加工品は可など）"]), T("levelNote", "具体的な内容"),
        R("lunch", "給食", ["除去食", "代替食", "弁当持参"], { other: true }), T("snack", "おやつ・行事食での配慮"),
      ]),
      SEC("医師の指示", [
        T("hospital", "医療機関名", { half: true }), T("doctor", "医師名", { half: true }),
        T("hospitalTel", "電話", { half: true }), R("instruction", "医師の指示書", ["あり", "なし"], { half: true }),
      ]),
      SEC("緊急時の対応", [
        R("epipen", "エピペン", ["所持あり", "なし"], { half: true }), R("medicine", "内服薬", ["あり", "なし"], { half: true }),
        T("medicineName", "薬品名・使い方"),
        TB("emergency", "緊急連絡先", ["順位", "氏名・続柄", "電話番号"], 3, { pre: P.emergency }),
      ]),
      SEC("記入", [
        D("writtenAt", "記入日", { half: true }), T("writer", "保護者氏名", { half: true, pre: P.parent }),
        D("reviewDate", "次回の見直し", { half: true, pre: () => `${FY + 1}-03-31` }),
      ]),
      STAMPS(["園長", "担任", "栄養士", "調理員"]),
    ],
  },

  yoyaku: {
    title: "与薬依頼書", sub: "園での与薬を保護者が依頼するための書類です。医師が処方した薬に限ります。",
    sections: [
      SEC("依頼", [
        T("name", "園児氏名", { half: true, pre: P.name, big: true }), T("cls", "クラス", { half: true, pre: P.cls }),
        D("requestDate", "依頼日", { half: true }), T("writer", "保護者氏名", { half: true, pre: P.parent }),
        T("tel", "連絡先", { half: true, pre: P.parentTel }),
      ]),
      SEC("病名・医療機関", [
        T("disease", "病名（症状）", { pre: k => k.history.find(h => h.includes("喘息")) || "" }),
        T("hospital", "医療機関名", { half: true }), T("hospitalTel", "電話", { half: true }),
        D("prescribedAt", "処方日", { half: true }), T("days", "処方日数", { half: true, unit: "日分" }),
      ]),
      SEC("薬の内容", [
        TB("meds", "", ["薬の名前", "種類（粉・水・外用・吸入など）", "1回の量"], 3),
        R("timing", "与薬の時間", ["昼食前", "昼食後", "おやつ後", "症状が出たとき"], { other: true }),
        R("storage", "保管方法", ["室温", "冷蔵庫"], { half: true }), T("period", "与薬期間", { half: true, ph: "12月9日〜12月11日" }),
        TA("notes", "その他の注意事項", 2),
      ]),
      NOTE("※ 薬は1回分ずつ分けて袋に名前を書き、担任に直接お渡しください。市販薬はお預かりできません。"),
      SEC("園記入欄", [
        T("receivedBy", "受領者", { half: true }), D("receivedAt", "受領日", { half: true }),
        TB("log", "与薬の記録", ["日付", "時刻", "与薬者", "確認者", "子どもの様子"], 5),
      ]),
      STAMPS(["園長", "担任"]),
    ],
  },
};
// 個人帳票タブのカード名 → 様式
const DOC_TITLE_KEY = {
  "児童票": "jidohyo", "家庭状況調査票": "katei", "健康診断票": "kenshin", "保護者面談記録": "mendan",
  "個別指導計画": "shidou", "保育要録": "yoroku", "アレルギー対応票": "allergy", "与薬依頼書": "yoyaku",
};

/* ───── 初期値（保存がなければ台帳から） ───── */
function allFields(def) { return def.sections.flatMap(s => s.fields || []); }
function initialValues(def, k) {
  const v = {};
  for (const f of allFields(def)) {
    let val = f.pre ? f.pre(k) : undefined;
    if (f.type === "checks") {
      val = Array.isArray(val) ? val : [];
      const extra = val.filter(x => !f.options.includes(x));
      v[f.k] = val.filter(x => f.options.includes(x));
      if (f.other) v[f.k + "_other"] = extra.join("、");
    } else if (f.type === "table") {
      const rows = [];
      for (let r = 0; r < f.rows; r++) rows.push(f.cols.map((_, c) => (val && val[r] && val[r][c]) || ""));
      v[f.k] = rows;
    } else v[f.k] = val ?? "";
  }
  return v;
}

/* ───── 用紙の描画（edit=true なら入力欄、false なら印刷用） ───── */
let docUid = 0;
function dateText(iso) { if (!iso) return ""; const [y, m, d] = iso.split("-").map(Number); return `${y}年${m}月${d}日`; }
function fieldHTML(f, v, edit) {
  const val = v[f.k];
  let ctl;
  switch (f.type) {
    case "textarea":
      ctl = edit ? `<textarea data-k="${f.k}" rows="${f.rows}">${esc(val)}</textarea>` : `<div class="p-text" style="min-height:${f.rows * 1.5}em">${esc(val)}</div>`;
      break;
    case "radio":
      ctl = `<div class="p-opts">${f.options.map(o => edit
        ? `<label><input type="radio" name="r${docUid}-${f.k}" data-k="${f.k}" value="${esc(o)}" ${val === o ? "checked" : ""}>${esc(o)}</label>`
        : `<span>${val === o ? "●" : "○"} ${esc(o)}</span>`).join("")}
        ${f.other ? (edit ? `<label><input type="radio" name="r${docUid}-${f.k}" data-k="${f.k}" value="その他" ${val === "その他" ? "checked" : ""}>その他</label><input class="p-other" data-k="${f.k}_other" value="${esc(v[f.k + "_other"] || "")}" placeholder="内容">`
          : `<span>${val === "その他" ? "●" : "○"} その他${v[f.k + "_other"] ? `（${esc(v[f.k + "_other"])}）` : ""}</span>`) : ""}</div>`;
      break;
    case "checks":
      ctl = `<div class="p-opts">${f.options.map(o => edit
        ? `<label><input type="checkbox" data-k="${f.k}" value="${esc(o)}" ${val.includes(o) ? "checked" : ""}>${esc(o)}</label>`
        : `<span>${val.includes(o) ? "■" : "□"} ${esc(o)}</span>`).join("")}
        ${f.other ? (edit ? `<span class="p-other-wrap">その他：<input class="p-other" data-k="${f.k}_other" value="${esc(v[f.k + "_other"] || "")}" placeholder="内容"></span>`
          : `<span>その他（${esc(v[f.k + "_other"] || "　　　　")}）</span>`) : ""}</div>`;
      break;
    case "table":
      ctl = `<div class="p-tbl-wrap"><table class="p-table ${f.multi ? "multi" : ""}"><tr>${f.cols.map((c, i) => `<th ${f.widths?.[i] ? `style="width:${f.widths[i]}"` : ""}>${esc(c)}</th>`).join("")}</tr>
        ${val.map((row, r) => `<tr>${row.map((cell, c) => {
          if (f.rowLabels && c === 0) return `<th class="rl">${esc(f.rowLabels[r])}</th>`;
          if (f.multi) return `<td>${edit ? `<textarea data-k="${f.k}" data-r="${r}" data-c="${c}" rows="${f.multi}">${esc(cell)}</textarea>` : `<div class="p-cell">${esc(cell)}</div>`}</td>`;
          return `<td>${edit ? `<input data-k="${f.k}" data-r="${r}" data-c="${c}" value="${esc(cell)}">` : esc(cell)}</td>`;
        }).join("")}</tr>`).join("")}</table></div>`;
      break;
    case "date":
      ctl = edit ? `<input type="date" data-k="${f.k}" value="${esc(val)}">` : `<span>${dateText(val) || "　　年　　月　　日"}</span>`;
      break;
    default:
      ctl = edit
        ? `<input type="text" data-k="${f.k}" value="${esc(val)}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ""} class="${f.big ? "big" : ""}">${f.unit ? `<span class="unit">${f.unit}</span>` : ""}`
        : `<span class="${f.big ? "big" : ""}">${esc(val)}</span>${f.unit ? ` <span class="unit">${f.unit}</span>` : ""}`;
  }
  const bare = !f.label;
  return `<div class="p-f ${f.half ? "half" : ""} ${bare ? "bare" : ""}">${bare ? "" : `<div class="p-l">${esc(f.label)}</div>`}<div class="p-v">${ctl}</div></div>`;
}
function paperHTML(def, v, edit, meta) {
  docUid++;
  return `<div class="paper">
    <div class="p-top"><span>${SCHOOL}</span><span>${meta}</span></div>
    <h1 class="p-title">${def.title}</h1>
    <p class="p-sub">${def.sub}</p>
    ${def.sections.map(s => {
      if (s.type === "note") return `<div class="p-note">${s.html}</div>`;
      if (s.type === "heading") return `<h2 class="p-h ${s.pageBreak ? "page-break" : ""}">${s.text}</h2>`;
      if (s.type === "stamps") return `<div class="p-stamps">${s.labels.map(l => `<div class="stamp"><div class="sl">${l}</div><div class="sb"></div></div>`).join("")}</div>`;
      return `<section class="p-sec">${s.title ? `<div class="p-sec-title">${s.title}</div>` : ""}<div class="p-grid">${s.fields.map(f => fieldHTML(f, v, edit)).join("")}</div></section>`;
    }).join("")}
  </div>`;
}

/* ───── 帳票を開く・入力・保存・印刷 ───── */
let docState = null; // { kid, key, values, original }

function openDoc(kidId, key) {
  const k = K[kidId], def = DOC_DEFS[key];
  if (!k || !def) return;
  const saved = getDoc(kidId, key);
  const values = saved ? JSON.parse(JSON.stringify(saved.values)) : initialValues(def, k);
  docState = { kid: kidId, key, values, original: JSON.stringify(values) };
  const el = document.createElement("div");
  el.className = "sheet-backdrop";
  el.id = "docSheet";
  el.innerHTML = `<div class="sheet doc-sheet" role="dialog" aria-modal="true" aria-label="${def.title}">
    <div class="sheet-head">
      <button class="linkbtn" data-act="close">閉じる</button>
      <div class="t">${def.title}<small>${esc(k.name)}</small></div>
      <button class="linkbtn" data-act="print">PDF・印刷</button>
    </div>
    <div class="sheet-body paper-bg" id="docBody"></div>
    <div class="doc-foot">
      <span class="doc-status" id="docStatus"></span>
      <button class="btn" data-act="draft">下書き保存</button>
      <button class="btn primary" data-act="done">記入済みにして保存</button>
    </div></div>`;
  document.body.appendChild(el);
  document.body.classList.add("modal-open");
  renderDocBody();
  el.addEventListener("input", onDocInput);
  el.addEventListener("change", onDocInput);
  el.addEventListener("click", e => {
    const a = e.target.closest("[data-act]")?.dataset.act;
    if (a === "close") closeDoc();
    if (a === "print") printDoc();
    if (a === "draft") saveDoc("draft");
    if (a === "done") saveDoc("done");
  });
  el.addEventListener("keydown", e => { if (e.key === "Escape" && !document.querySelector(".dialog-backdrop")) closeDoc(); });
}
function docMeta() {
  const saved = getDoc(docState.kid, docState.key);
  return saved ? `${saved.status === "done" ? "記入済" : "作成中"}・最終更新 ${dateText(saved.updatedAt.slice(0, 10))}（${saved.updatedBy}）` : "未保存（台帳の情報を自動で記入しています）";
}
function renderDocBody() {
  const def = DOC_DEFS[docState.key];
  $("#docBody").innerHTML = paperHTML(def, docState.values, true, `園児ID ${docState.kid}`);
  $("#docStatus").textContent = docMeta();
}
function onDocInput(e) {
  const t = e.target, k = t.dataset.k;
  if (!k || !docState) return;
  const v = docState.values;
  if (t.dataset.r !== undefined) v[k][t.dataset.r][t.dataset.c] = t.value;
  else if (t.type === "checkbox") v[k] = t.checked ? [...new Set([...v[k], t.value])] : v[k].filter(x => x !== t.value);
  else v[k] = t.value;
}
function saveDoc(status) {
  const { kid, key, values } = docState;
  DOCS[kid] = DOCS[kid] || {};
  const d = new Date();
  DOCS[kid][key] = { values, status, updatedAt: `${isoOf(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`, updatedBy: "山田 花子" };
  persistDocs();
  docState.original = JSON.stringify(values);
  $("#docStatus").textContent = docMeta();
  if (state.tab === "docs") renderDetail();
  toast(status === "done" ? "記入済みとして保存しました" : "下書きを保存しました");
}
function closeDoc(force) {
  if (!force && docState && JSON.stringify(docState.values) !== docState.original) {
    dialog({
      title: "保存せずに閉じますか？", html: "<p>保存していない入力内容は失われます。</p>",
      buttons: [{ label: "入力を続ける" }, { label: "閉じる", cls: "danger", onClick: () => closeDoc(true) }],
    });
    return;
  }
  $("#docSheet")?.remove();
  document.body.classList.remove("modal-open");
  docState = null;
}
function printDoc() {
  const def = DOC_DEFS[docState.key];
  let area = $("#printArea");
  if (!area) { area = document.createElement("div"); area.id = "printArea"; document.body.appendChild(area); }
  area.innerHTML = paperHTML(def, docState.values, false, `園児ID ${docState.kid}`);
  // PDFで保存するときのファイル名：帳票名_園児名
  const title = document.title;
  document.title = `${def.title}_${K[docState.kid].name.replace(/\s/g, "")}`;
  addEventListener("afterprint", () => { document.title = title; }, { once: true });
  window.print();
}
