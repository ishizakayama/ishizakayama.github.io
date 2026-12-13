"use strict";
/* ───────── 保護者アプリ：保護者アカウント・個別のやりとり・アンケート ─────────
   ../children/store.js の後に読み込む。職員側の画面（今後作る）もこのファイルを読み込んで同じデータを使う。
   いまはブラウザの localStorage に保存する試作版（本番ではサーバーに保存し、ログインした保護者の分だけ受け取る）。 */

const nowAt = () => { const d = new Date(); return `${isoOf(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const pAt = (dayOffset, hhmm) => `${addDays(todayISO(), dayOffset)}T${hhmm}`;

/* ── 保護者アカウント（保護者1人ずつ。兄弟は1つのアカウントでまとめて見る） ──
   本番では、園から届く招待コードで登録したアカウント。試作版では園児台帳の保護者から作る。 */
function familiesOf() {
  const seen = new Set(), out = [];
  for (const k of KIDS.filter(k => k.status === "enrolled")) {
    if (seen.has(k.id)) continue;
    // 兄弟を辿って1家庭にまとめる（在園児のみ）
    const fam = [], stack = [k.id];
    while (stack.length) {
      const id = stack.pop();
      if (seen.has(id) || !K[id] || K[id].status !== "enrolled") continue;
      seen.add(id); fam.push(K[id]);
      (K[id].siblings || []).forEach(s => stack.push(s));
    }
    fam.sort((a, b) => a.birth.localeCompare(b.birth));
    out.push(fam);
  }
  return out;
}
function parentAccounts() {
  const list = [];
  for (const fam of familiesOf()) {
    fam[0].guardians.forEach((g, i) => list.push({
      id: `P-${fam[0].id}-${i}`, name: g.name, rel: g.rel, kids: fam.map(k => k.id),
      email: i === 0 ? fam[0].email : fam[0].email.replace("@", `+${i}@`),
    }));
  }
  return list;
}

const PARENT_KEY = "kodomoen.parent.v1";
let PARENT = (() => { try { const s = JSON.parse(localStorage.getItem(PARENT_KEY) || "null"); if (s) return s; } catch (e) {} return { account: "", kid: "", notify: { push: true, mail: true } }; })();
function persistParent() { try { localStorage.setItem(PARENT_KEY, JSON.stringify(PARENT)); } catch (e) {} }

/* ── 園との個別のやりとり（園児ごとに1つ。担任と保護者の1対1） ──
   { 園児ID: [ { id, by: "parent"|"staff", name, text, at, read } ] }   read：相手が読んだ日時 */
const CHAT_KEY = "kodomoen.chat.v1";
function seedChat() {
  const t = {};
  const add = (kid, rows) => { if (K[kid]) t[kid] = rows.map((r, i) => ({ id: `${kid}-${i + 1}`, ...r })); };
  const mom = id => K[id]?.guardians[0]?.name || "";
  add("K0001", [
    { by: "parent", name: mom("K0001"), text: "いつもお世話になっています。最近、家でトイレに行くのを嫌がるようになりました。園ではどんな様子でしょうか。", at: pAt(-2, "20:12"), read: pAt(-1, "08:05") },
    { by: "staff", name: "山田 花子", text: "ご相談ありがとうございます。園では友だちと一緒だと行けていますが、遊びに夢中なときは「あとで」と言うことがあります。声をかけるタイミングを工夫してみますね。", at: pAt(-1, "12:40"), read: pAt(-1, "18:30") },
    { by: "parent", name: mom("K0001"), text: "ありがとうございます。家でも、遊びの区切りで声をかけてみます。", at: pAt(-1, "18:32"), read: pAt(0, "08:10") },
    { by: "staff", name: "山田 花子", text: "今日は午前中に2回、自分から「トイレ行く」と言って行けましたよ。たくさんほめました！", at: pAt(0, "13:15"), read: "" },
  ]);
  add("K0004", [
    { by: "staff", name: "山田 花子", text: "お熱は下がりましたか？無理せず、ゆっくり休んでくださいね。", at: pAt(0, "12:00"), read: "" },
  ]);
  return t;
}
let CHAT = (() => { try { const s = JSON.parse(localStorage.getItem(CHAT_KEY) || "null"); if (s) return s; } catch (e) {} return seedChat(); })();
function persistChat() { try { localStorage.setItem(CHAT_KEY, JSON.stringify(CHAT)); } catch (e) {} }
const chatOf = kid => (CHAT[kid] ||= []);
const chatUnread = (kid, side) => (CHAT[kid] || []).filter(m => m.by !== side && !m.read).length;

/* ── アンケート（職員が ../survey/ で作り、保護者が回答する） ──
   { id, title, desc, target: { all, classes: [] }, deadline, status: "draft"|"open"|"closed", anonymous, author, createdAt, sentAt,
     questions: [ { id, type: "single"|"multi"|"number"|"text", label, options: [], required } ],
     answers:   { 園児ID: { by, at, values: { 質問ID: 値 } } }   ← 記名のとき
     answered:  { 園児ID: 回答した日 }  ＋  responses: [ { values } ]   ← 匿名のとき（回答と園児を結びつけない） }
   本番の匿名回答では、サーバーにも「だれが回答済みか」と「回答の中身」を別々に保存し、職員には中身と人数だけを見せる。 */
const SURVEY_KEY = "kodomoen.surveys.v2";
const Q_TYPES = {
  single: { label: "ひとつ選ぶ", choice: true },
  multi:  { label: "いくつでも選ぶ", choice: true },
  number: { label: "数字", choice: false },
  text:   { label: "文章", choice: false },
};
function seedSurveys() {
  const list = [
    { id: "Q0004", title: "保育・園の運営についてのアンケート（匿名）", status: "open", anonymous: true, author: "園長 佐々木 和子", createdAt: pAt(-3, "15:00"), sentAt: pAt(-3, "16:00"), deadline: addDays(todayISO(), 9),
      desc: "よりよい園づくりのため、日ごろの保育についてご意見をお聞かせください。\nこのアンケートは匿名です。どなたが回答したかは、園にはわかりません。", target: { all: true, classes: [] },
      questions: [
        { id: "a", type: "single", label: "お子さんは楽しく園に通っていますか", options: ["とてもそう思う", "そう思う", "あまりそう思わない", "そう思わない"], required: true },
        { id: "b", type: "single", label: "園からのお知らせや連絡は、わかりやすいですか", options: ["とてもわかりやすい", "わかりやすい", "わかりにくい"], required: true },
        { id: "c", type: "multi", label: "もっと知りたいこと（いくつでも）", options: ["園での遊びの様子", "食事・給食", "友だちとの関わり", "行事の準備"], required: false },
        { id: "d", type: "text", label: "園へのご意見・ご要望", options: [], required: false },
      ] },
    { id: "Q0003", title: "クリスマス会の参加について", status: "open", anonymous: false, author: "山田 花子", createdAt: pAt(-6, "15:30"), sentAt: pAt(-6, "16:00"), deadline: addDays(todayISO(), 2),
      desc: "12月20日（日）のクリスマス会に参加される人数を教えてください。会場の準備に使います。", target: { all: true, classes: [] },
      questions: [
        { id: "a", type: "single", label: "参加しますか", options: ["参加する", "参加しない"], required: true },
        { id: "b", type: "number", label: "参加する保護者の人数（2名まで）", options: [], required: false },
        { id: "c", type: "multi", label: "当日のお手伝い（できるものがあれば）", options: ["受付", "会場の片付け", "写真撮影"], required: false },
        { id: "d", type: "text", label: "そのほか、ご連絡があれば", options: [], required: false },
      ] },
    { id: "Q0002", title: "年末の保育の利用について", status: "open", anonymous: false, author: "園長 佐々木 和子", createdAt: pAt(-4, "17:00"), sentAt: pAt(-4, "17:30"), deadline: addDays(todayISO(), 5),
      desc: "12月28日（月）は年内の最終保育日です。職員の配置を決めるため、利用の予定を教えてください。", target: { all: true, classes: [] },
      questions: [
        { id: "a", type: "single", label: "12月28日（月）の利用", options: ["利用する", "利用しない", "未定"], required: true },
        { id: "b", type: "single", label: "お迎えの予定時刻", options: ["15時まで", "16時まで", "17時まで", "18時以降"], required: false },
      ] },
    { id: "Q0005", title: "生活発表会の衣装について", status: "draft", anonymous: false, author: "山田 花子", createdAt: pAt(0, "10:20"), deadline: addDays(todayISO(), 14),
      desc: "生活発表会の衣装づくりに使う材料について教えてください。", target: { all: false, classes: ["himawari"] },
      questions: [{ id: "a", type: "single", label: "白いTシャツを用意できますか", options: ["用意できる", "用意できない"], required: true }] },
    { id: "Q0006", title: "おもちゃの持ち寄りについて", status: "pending", anonymous: false, author: "石井 なつみ", createdAt: pAt(0, "08:50"), requestedAt: pAt(0, "09:00"), deadline: addDays(todayISO(), 7),
      desc: "うさぎ組で、ご家庭で使わなくなったおもちゃを集めて「おもちゃ交換会」をします。", target: { all: false, classes: ["usagi"] },
      questions: [{ id: "a", type: "single", label: "おもちゃを持ってきていただけますか", options: ["持ってこられる", "持ってこられない"], required: true },
        { id: "b", type: "text", label: "持ってこられるおもちゃ（例：ぬいぐるみ、絵本）", options: [], required: false }] },
    { id: "Q0001", title: "個人面談の希望日", status: "closed", anonymous: false, author: "山田 花子", createdAt: pAt(-21, "15:00"), sentAt: pAt(-20, "16:00"), deadline: addDays(todayISO(), -10),
      desc: "1月の個人面談の希望日を選んでください。", target: { all: false, classes: ["himawari"] },
      questions: [{ id: "a", type: "multi", label: "希望日（いくつでも）", options: ["1月12日（火）", "1月13日（水）", "1月14日（木）"], required: true }] },
  ];
  const TEXTS = ["いつも丁寧に見ていただき、ありがとうございます。", "写真付きの様子が見られてうれしいです。", "", "", "お迎えの時間に先生と話せる時間がもう少しあるとうれしいです。", ""];
  const r = (a, b) => { let h = 2166136261; for (const ch of a + b) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
  for (const s of list) {
    s.answers = {}; s.answered = {}; s.responses = [];
    if (s.status === "draft" || s.status === "pending") continue;
    for (const k of surveyKids(s)) {
      if (k.id === "K0001" && s.status === "open") continue; // 見本の家庭は未回答にしておく
      const x = r(s.id, k.id);
      if (x > (s.status === "closed" ? 0.92 : 0.55)) continue;
      const values = {};
      for (const q of s.questions) {
        const y = r(k.id, s.id + q.id);
        if (q.type === "single") values[q.id] = q.options[Math.min(q.options.length - 1, Math.floor(y * y * q.options.length * 1.2))];
        if (q.type === "multi") values[q.id] = q.options.filter((o, i) => r(k.id + i, s.id + q.id) < 0.4);
        if (q.type === "number") values[q.id] = values.a === "参加しない" ? "" : String(1 + Math.floor(y * 2));
        if (q.type === "text") values[q.id] = s.anonymous ? TEXTS[Math.floor(y * TEXTS.length)] : "";
      }
      const at = `${addDays(s.sentAt.slice(0, 10), 1)}T20:${String(Math.floor(x * 59)).padStart(2, "0")}`;
      if (s.anonymous) { s.answered[k.id] = at.slice(0, 10); s.responses.push({ values }); }
      else s.answers[k.id] = { by: k.guardians[0].name, at, values };
    }
    if (s.anonymous) s.responses.sort(() => 0.5 - r(JSON.stringify(s.responses.length), "x"));
  }
  return list;
}
const surveyKids = s => KIDS.filter(k => k.status === "enrolled" && (s.target.all || s.target.classes.includes(k.cls)));
let SURVEYS = (() => { try { const s = JSON.parse(localStorage.getItem(SURVEY_KEY) || "null"); if (s) return s; } catch (e) {} return seedSurveys(); })();
function persistSurveys() { try { localStorage.setItem(SURVEY_KEY, JSON.stringify(SURVEYS)); return true; } catch (e) { return false; } }
function resetSurveys() { try { localStorage.removeItem(SURVEY_KEY); } catch (e) {} SURVEYS = seedSurveys(); }
/* 受付中か（期限を過ぎたものは締め切り扱い） */
const surveyOpen = s => s.status === "open" && s.deadline >= todayISO();
const surveyState = s => (s.status === "draft" ? "draft" : s.status === "pending" ? "pending" : surveyOpen(s) ? "open" : "closed");
/* 承認：承認待ち（pending）を配信する・差し戻す */
function approveSurvey(s, by) { s.status = "open"; s.sentAt = nowAt(); s.approvedBy = by; s.approvedAt = nowAt(); delete s.returnNote; persistSurveys(); }
function returnSurvey(s, note, by) { s.status = "draft"; s.returnNote = note; s.returnedBy = by; persistSurveys(); }
/* この園児が回答済みか（匿名でも、回答済みかどうかだけは記録する） */
const surveyAnswered = (s, kid) => (s.anonymous ? s.answered?.[kid] : s.answers?.[kid]?.at) || "";
/* 集計用の回答の一覧。匿名のときは園児を結びつけない */
const surveyResponses = s => (s.anonymous ? (s.responses || []).map(r => ({ kid: null, by: "", at: "", values: r.values }))
  : Object.entries(s.answers || {}).filter(([id]) => K[id]).map(([kid, a]) => ({ kid, ...a })));
/* 保護者に見せるアンケート（下書きは見せない） */
const surveyFor = kid => SURVEYS.filter(s => s.status !== "draft" && s.status !== "pending" && K[kid] && (s.target.all || s.target.classes.includes(K[kid].cls)));
/* 回答を保存する（匿名のときは、回答済みの印と中身を別々に） */
function saveSurveyAnswer(s, kid, by, values) {
  if (s.anonymous) { (s.answered ||= {})[kid] = todayISO(); (s.responses ||= []).splice(Math.floor(Math.random() * ((s.responses.length || 0) + 1)), 0, { values }); }
  else (s.answers ||= {})[kid] = { by, at: nowAt(), values };
  return persistSurveys();
}
