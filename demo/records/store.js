"use strict";
/* ───────── 記録と計画：データ管理 ─────────
   docs    : 指導案・ヒヤリハット／事故報告書・苦情受付記録票
             { id, kind, values, status: "draft" | "submitted" | "approved", by, createdAt, updatedAt, approvedBy, approvedAt, returnNote }
   measure : 身体測定 { "YYYY-MM": { date: { クラスID: "YYYY-MM-DD" }, kids: { 園児ID: { h, w, absent } } } }
   いまはブラウザの localStorage に保存する試作版。 */

const REC_KEY = "kodomoen.records.v1";
const REC_STAFF = typeof ME !== "undefined" ? { name: ME.name, role: meRoleText(), cls: meCls() || "himawari" } : { name: "山田 花子", role: "ひまわり組 担任", cls: "himawari" }; // ログイン中の職員
const REC_STATUS = { draft: "下書き", submitted: "承認待ち", approved: "承認済み" };

const recNow = () => { const d = new Date(); return `${isoOf(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const ymOfISO = iso => iso.slice(0, 7);

/* 決まった乱数（同じ園児・月なら毎回同じ値） */
function hashRand(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }

/* 月齢ごとの身長・体重の目安（なめらかに補間） */
const GROW = [[0, 49, 3.0], [6, 67, 7.8], [12, 74.5, 9.2], [24, 86, 11.9], [36, 94.5, 14.0], [48, 101.5, 16.0], [60, 108.3, 18.0], [72, 114.5, 20.3], [84, 120, 22.8]];
function growAt(months) {
  for (let i = 1; i < GROW.length; i++) {
    if (months <= GROW[i][0]) {
      const [m0, h0, w0] = GROW[i - 1], [m1, h1, w1] = GROW[i], t = (months - m0) / (m1 - m0);
      return [h0 + (h1 - h0) * t, w0 + (w1 - w0) * t];
    }
  }
  return GROW[GROW.length - 1].slice(1);
}
const monthsBetween = (birth, iso) => {
  const [by, bm, bd] = birth.split("-").map(Number), [y, m, d] = iso.split("-").map(Number);
  return (y - by) * 12 + (m - bm) + (d - bd) / 30;
};
const ageText = (birth, iso) => { const mo = Math.floor(monthsBetween(birth, iso)); return `${Math.floor(mo / 12)}歳${mo % 12}か月`; };

/* 今年度の月（4月〜今月） */
function fyMonths() {
  const out = [], now = ymOfISO(todayISO());
  for (let i = 0; i < 12; i++) {
    const d = new Date(FY, 3 + i, 1), ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (ym > now) break;
    out.push(ym);
  }
  return out.length ? out : [now];
}

/* ───────── サンプル ───────── */
function seedRecords() {
  const t = todayISO(), docs = [];
  let n = 0;
  const make = (kind, cls, by, status, daysAgo, values, extra = {}) => {
    const def = REC_DEFS[kind], v = initialValues(def, { staff: by, cls });
    Object.assign(v, values);
    const at = `${addDays(t, -daysAgo)}T${String(9 + (n % 8)).padStart(2, "0")}:${String((n * 17) % 60).padStart(2, "0")}`;
    docs.push({ id: `R${String(++n).padStart(4, "0")}`, kind, values: v, status, by, createdAt: at, updatedAt: at,
      approvedBy: status === "approved" ? "園長 佐藤 よしこ" : "", approvedAt: status === "approved" ? `${addDays(t, -daysAgo + 1)}T17:10` : "", ...extra });
  };
  const wk = iso => { const w = new Date(iso + "T00:00:00").getDay(); return w === 0 ? addDays(iso, 1) : w === 6 ? addDays(iso, 2) : iso; };
  const flow = rows => { const r = rows.map(x => x.slice()); while (r.length < 5) r.push(["", "", "", ""]); return r; };

  make("plan", "himawari", "山田 花子", "approved", 9, {
    type: "日案", date: wk(addDays(t, -7)), time: "10:00〜11:15", activity: "どんぐりと松ぼっくりのリース作り",
    sugata: "散歩で集めたどんぐりや松ぼっくりを並べたり数えたりして楽しむ姿が見られる。友だちと見せ合い、「これ大きいね」と言葉でのやりとりも増えている。",
    aim: "・秋から冬への自然物に親しみ、形や手ざわりの違いに気づく。\n・自分なりに工夫して飾りを作る楽しさを味わう。",
    content: "・集めた自然物を使って、土台のリースに自由に飾りつける。\n・できあがった作品を見せ合い、工夫したところを話す。",
    flow: flow([
      ["10:00", "・机を4つの島に分け、自然物を種類別のかごに入れて置く。", "・集まって、散歩で拾ったものを思い出す。", "・実物を見せながら、作り方を簡単に伝える。"],
      ["10:15", "・木工用ボンドは小皿に分け、各机に置く。", "・好きな自然物を選び、土台に貼っていく。", "・つけ方に困っている子には、押さえる時間を一緒に数える。"],
      ["10:50", "・完成した作品を置く棚を用意する。", "・作品を見せ合い、工夫したところを話す。", "・一人ひとりの工夫を具体的に認める言葉をかける。"],
    ]),
    prep: "リースの土台（段ボール）24枚、木工用ボンド、小皿、どんぐり・松ぼっくり・木の実、リボン",
    eval: "ほとんどの子が最後まで集中して取り組めた。ボンドが乾く前に飾りを動かしてしまう子が多かったため、次回は乾くまで待つ時間を活動の流れに入れたい。",
  });
  make("plan", "himawari", "山田 花子", "submitted", 1, {
    type: "部分指導案", date: wk(addDays(t, 4)), time: "10:30〜11:00", activity: "クリスマス会に向けた合奏「ジングルベル」",
    sugata: "鈴やカスタネットを鳴らすことを喜び、曲に合わせて体を揺らす姿が見られる。リズムに合わせるのが難しい子もいる。",
    aim: "・友だちと音を合わせる心地よさを感じる。\n・クリスマス会への期待をふくらませる。",
    content: "・パートごとに楽器を持ち、曲に合わせて鳴らす。\n・全員で通して演奏してみる。",
    flow: flow([
      ["10:30", "・楽器をパート別に並べておく。", "・楽器を受け取り、パートごとに座る。", "・楽器の持ち方と、鳴らす合図を確認する。"],
      ["10:40", "・ピアノの位置から全員が見えるように半円に座る。", "・パートごとに練習し、最後に合わせる。", "・うまくできたところを伝え、自信につなげる。"],
    ]),
    prep: "鈴、カスタネット、タンブリン、トライアングル、ピアノ",
  });
  make("plan", "himawari", "山田 花子", "draft", 0, { type: "週案", date: wk(addDays(t, 11)), activity: "冬休み前の大掃除と、1年をふり返る活動" });
  make("plan", "sakura", "青木 りょう", "submitted", 2, {
    type: "日案", date: wk(addDays(t, 3)), time: "10:00〜11:00", activity: "新聞紙あそび（ちぎる・丸める・投げる）",
    aim: "・新聞紙の感触や音を全身で楽しむ。", content: "・新聞紙をちぎったり丸めたりして遊び、最後に片づけまで行う。",
  });
  make("plan", "hiyoko", "森 さとみ", "approved", 15, { type: "日案", date: wk(addDays(t, -12)), time: "10:00〜10:40", activity: "ふれあい遊び（わらべうた）" });

  make("incident", "himawari", "山田 花子", "approved", 6, {
    kind: "ヒヤリハット", degree: "けがなし", date: addDays(t, -6), time: "10:40", place: "園庭", kid: "鈴木 そうた", activity: "外遊び（鬼ごっこ）", staffOn: "山田 花子、小林 さき",
    situation: "鬼ごっこの途中、走ってきた園児が滑り台の階段の角にぶつかりそうになった。直前で保育者が声をかけ、本人が止まったため接触はなかった。",
    response: "本人に走る場所を確認し、全員に滑り台の周りでは走らないことを伝えた。", parentContact: "未",
    cause: ["環境・設備の要因", "活動内容の要因"], analysis: "鬼ごっこの範囲に遊具の周りが含まれていた。", prevent: "鬼ごっこをするときは、遊具から離れた場所にコーンで範囲を示す。", shared: "済（職員会議・朝礼など）",
  });
  make("incident", "sakura", "青木 りょう", "submitted", 1, {
    kind: "事故", degree: "軽傷（園内で処置）", date: addDays(t, -1), time: "15:20", place: "保育室", kid: "中村 ゆい", cls: "さくら組", activity: "自由遊び（ブロック）", staffOn: "青木 りょう",
    situation: "ブロックを片づける途中で、友だちと同じブロックを取ろうとして引っぱり合い、手を離した拍子に右手の甲が机の角に当たった。",
    part: ["腕・手"], response: "流水で冷やし、看護師が確認。腫れ・内出血なし。様子観察とした。", parentContact: "済", contactAt: `${addDays(t, -1).slice(5).replace("-", "/")} お迎え時に口頭で`,
    parentReaction: "「家でも様子を見ます」とのこと。", cause: ["子どもの要因"], analysis: "片づけの声かけのあと、取り合いが起きやすい時間帯だった。", prevent: "片づけはかごを複数用意し、場所を分けて行う。",
  });
  make("incident", "himawari", "山田 花子", "draft", 0, { kind: "ヒヤリハット", place: "廊下・階段", time: "9:05", activity: "登園後の移動" });

  make("complaint", "himawari", "山田 花子", "approved", 20, {
    method: "連絡帳", name: "保護者（ひまわり組）", relation: "保護者", kid: "田中 ひなた", cls: "ひまわり組",
    category: ["送迎・駐車"], content: "お迎えの時間帯に、園の前の道路に車が止まっていて危ない。近所の方にも迷惑になっていると思う。",
    wish: "駐車のルールをもう一度、保護者全体に伝えてほしい。", toChief: "報告済", toThird: "不要",
    progress: [[addDays(t, -20).slice(5).replace("-", "/"), "園長に報告し、対応を相談。", "山田"], [addDays(t, -18).slice(5).replace("-", "/"), "お知らせ一斉配信で、駐車場の使い方と路上駐車の禁止を全家庭に配信。", "園長"], [addDays(t, -17).slice(5).replace("-", "/"), "申出人に対応内容を連絡帳で報告。", "山田"], ["", "", ""]],
    result: "解決", solvedAt: addDays(t, -17), report: "済", improve: "年度初めと行事の前に、送迎時の駐車ルールを定期的に配信する。",
  });
  make("complaint", "usagi", "石井 なつみ", "submitted", 2, {
    method: "面談", name: "保護者（うさぎ組）", relation: "保護者", cls: "うさぎ組",
    category: ["保育内容"], content: "着替えのとき、子どもの服が他の子のものと入れ替わって返ってくることが続いている。", wish: "持ち物の確認をしてほしい。",
    toChief: "報告済", toThird: "不要",
    progress: [[addDays(t, -2).slice(5).replace("-", "/"), "お詫びし、着替えの袋に記名シールを貼る対応を説明。", "石井"], ["", "", ""], ["", "", ""], ["", "", ""]],
  });

  // 身体測定：4月から先月までは全員、今月はひまわり組の一部だけ測定済み
  const measure = {};
  const months = fyMonths(), cur = ymOfISO(t);
  for (const ym of months) {
    const day = `${ym}-${["08", "09", "10", "11", "12"][Number(ym.slice(5)) % 5]}`;
    const m = measure[ym] = { date: {}, kids: {} };
    const isCur = ym === cur;
    for (const c of CLASSES) {
      if (isCur && c.id !== "himawari") continue;
      if (isCur && day > t) continue;
      m.date[c.id] = day;
      const kids = KIDS.filter(k => k.status === "enrolled" && k.cls === c.id);
      kids.forEach((k, i) => {
        if (isCur && i >= Math.ceil(kids.length * 0.6)) return;
        if (hashRand(k.id + ym + "a") < 0.05) { m.kids[k.id] = { absent: true }; return; }
        const [h, w] = growAt(monthsBetween(k.birth, day));
        const hf = 1 + (hashRand(k.id + "h") - 0.5) * 0.07, wf = 1 + (hashRand(k.id + "w") - 0.5) * 0.18;
        m.kids[k.id] = { h: Math.round(h * hf * 10) / 10, w: Math.round((w * wf + (hashRand(k.id + ym) - 0.5) * 0.3) * 10) / 10 };
      });
    }
  }
  return { docs, measure, seq: n };
}

let REC = (() => {
  try { const s = JSON.parse(localStorage.getItem(REC_KEY) || "null"); if (s?.docs && s?.measure) return s; } catch (e) {}
  return seedRecords();
})();
function persistRec() { try { localStorage.setItem(REC_KEY, JSON.stringify(REC)); return true; } catch (e) { return false; } }
function resetRecords() { localStorage.removeItem(REC_KEY); REC = seedRecords(); persistRec(); }
const recPendingCount = () => REC.docs.filter(d => d.status === "submitted").length;

/* 身体測定：その月より前で最後に測った値 */
function prevMeasure(kidId, ym) {
  const months = Object.keys(REC.measure).filter(m => m < ym).sort().reverse();
  for (const m of months) { const r = REC.measure[m].kids[kidId]; if (r && !r.absent && r.h) return { ym: m, ...r }; }
  return null;
}
