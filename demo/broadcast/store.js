"use strict";
/* ───────── お知らせ一斉配信：データ管理 ─────────
   ../shared/settings.js と ../children/store.js の後に読み込む。
   いまはブラウザの localStorage に保存する試作版。既読は保護者アプリができるまで仮の値で表示する。 */

const BC_STAFF = typeof ME !== "undefined" ? { name: ME.name, role: meRoleText() } : { name: "山田 花子", role: "ひまわり組 担任" }; // ログイン中の職員

const CATS = {
  info:    { label: "お知らせ", color: "#0A84FF", soft: "#E3EEFF", text: "#0060DF" },
  event:   { label: "行事",     color: "#AF52DE", soft: "#F3E5FB", text: "#8E35B8" },
  request: { label: "お願い・持ち物", color: "#FF9500", soft: "#FFF0DB", text: "#B25E00" },
  health:  { label: "保健",     color: "#34C759", soft: "#DFF6E5", text: "#1E8E3E" },
  urgent:  { label: "緊急",     color: "#FF3B30", soft: "#FFE5E3", text: "#D70015" },
};

const BC_KEY = "kodomoen.broadcasts.v2";
const bcAt = (dayOffset, hhmm) => `${addDays(todayISO(), dayOffset)}T${hhmm}`;
const nowISO = () => { const d = new Date(); return `${isoOf(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/* 宛先の園児（在園児のみ） */
function recipientsOf(b) {
  const t = b.target;
  if (t.kids) return KIDS.filter(k => k.status === "enrolled" && t.kids.includes(k.id));
  return KIDS.filter(k => k.status === "enrolled" && (t.all || t.classes.includes(k.cls)));
}
function targetLabel(t) {
  if (t.kids) {
    const names = t.kids.filter(id => K[id]).map(id => K[id].name);
    if (!names.length) return "（宛先なし）";
    return names.length <= 3 ? `個別：${names.join("、")}` : `個別：${names.slice(0, 2).join("、")} ほか${names.length - 2}名`;
  }
  if (t.all) return "全園児";
  const names = CLASSES.filter(c => t.classes.includes(c.id)).map(c => c.name);
  return names.length ? names.join("・") : "（宛先なし）";
}

/* 既読：保護者アプリができるまでは、配信からの経過時間に合わせた仮の既読を作る */
function rnd01(a, b) { let h = 2166136261; for (const ch of a + "|" + b) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
function simulateReads(b) {
  const sent = new Date(b.sentAt), hours = (Date.now() - sent) / 36e5;
  const rate = Math.min(0.95, 0.28 + Math.log10(1 + Math.max(0, hours)) * 0.3) * (b.cat === "urgent" ? 1.05 : 1);
  const reads = {};
  for (const k of recipientsOf(b)) {
    const r = rnd01(b.id, k.id);
    if (r < rate) {
      const mins = Math.round((r / rate) * Math.min(hours * 60, 60 * 30));
      const d = new Date(sent.getTime() + mins * 60000);
      reads[k.id] = `${isoOf(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }
  }
  return reads;
}

function seedBroadcasts() {
  const list = [
    { cat: "urgent", title: "インフルエンザの流行について", target: { all: true }, status: "sent", sentAt: bcAt(0, "07:40"), requireAck: true,
      body: "園内でインフルエンザにかかった園児が増えています（12月9日現在：さくら組 3名、ひまわり組 2名）。\n\n発熱（37.5℃以上）、せき、のどの痛みなどがある場合は、登園を控えて医療機関を受診してください。\n登園を再開する際は「登園届」の提出をお願いします。\n\nご家庭でも手洗い・うがいへのご協力をお願いいたします。", attachments: ["登園届.pdf"] },
    { cat: "event", title: "クリスマス会のご案内（12月20日）", target: { all: true }, status: "sent", sentAt: bcAt(-3, "15:30"), requireAck: false,
      body: "12月20日（日）にクリスマス会を行います。\n\n日時：12月20日（日）10:00〜11:30（受付 9:40〜）\n場所：みどりの森こども園 遊戯室\n\n保護者の方は1家庭2名までご参加いただけます。上履きをご持参ください。", attachments: ["クリスマス会プログラム.pdf"] },
    { cat: "request", title: "卒園アルバム用の写真提出のお願い", target: { all: false, classes: ["himawari"] }, status: "sent", sentAt: bcAt(-2, "16:10"), requireAck: true,
      body: "卒園アルバムに載せる「赤ちゃんのころの写真」を1枚ご用意ください。\n\n提出期限：12月18日（金）\n写真の裏にお子さまの名前を書いて、担任に直接お渡しください。（データの場合は保護者アプリから送信できます）", attachments: [] },
    { cat: "health", title: "冬の服装と持ち物について", target: { all: true }, status: "sent", sentAt: bcAt(-8, "17:00"), requireAck: false,
      body: "寒くなってきましたので、以下の準備をお願いします。\n\n・上着（フードやひもがないもの）\n・着替えの長袖・長ズボン 各2枚\n・手袋は名前を書いてください\n\n室内では薄着で過ごせるよう、重ね着での調節をおすすめします。", attachments: [] },
    { cat: "info", title: "年末年始の休園について", target: { all: true }, status: "scheduled", scheduledAt: bcAt(6, "08:00"), requireAck: true,
      body: "12月29日（火）〜1月3日（日）は休園となります。\n1月4日（月）から通常保育です。\n\n年末の最終保育日は12月28日（月）です。お布団と上履きをお持ち帰りください。", attachments: [] },
    { cat: "event", title: "生活発表会の練習について", target: { all: false, classes: ["tulip", "sakura"] }, status: "draft", requireAck: false,
      body: "1月の生活発表会に向けて、劇の練習が始まりました。\nご家庭でも、お子さまの話を聞いてあげてください。\n\n衣装の準備については、後日お知らせします。", attachments: [] },
    { cat: "health", title: "歯科健診の結果について（受診のお願い）", target: { all: false, classes: [], kids: ["K0003", "K0011"] }, status: "sent", sentAt: bcAt(-5, "17:30"), requireAck: true,
      body: "先日の歯科健診で、むし歯の疑いがありました。\n\nお手数ですが、かかりつけの歯科医院を受診し、結果を担任までお知らせください。\n受診結果のお知らせ用紙は、連絡袋に入れています。", attachments: ["歯科受診のお知らせ.pdf"] },
    { cat: "event", title: "もちつき会のお手伝いのお願い", target: { all: false, classes: ["usagi"] }, status: "pending", author: "石井 なつみ", requestedAt: bcAt(0, "09:10"), requireAck: true,
      body: "12月26日（土）のもちつき会で、もちをつくお手伝いをしてくださる保護者の方を募集します。\n\n時間：9:30〜11:00\n持ち物：エプロン・三角巾\n\nお手伝いいただける方は、「確認しました」を押したあと、連絡帳でお知らせください。", attachments: [] },
    { cat: "urgent", title: "【解除】近隣の不審者情報について", target: { all: true }, status: "sent", sentAt: bcAt(-21, "13:20"), requireAck: true,
      body: "先日お知らせした近隣での不審者情報について、警察から解決したとの連絡がありました。\nご協力ありがとうございました。\n引き続き、お迎えの際はお子さまから目を離さないようお願いします。", attachments: [] },
  ];
  return list.map((b, i) => {
    const out = { id: "B" + String(i + 1).padStart(4, "0"), author: i === 2 ? BC_STAFF.name : i % 2 ? "森 さとみ" : "園長 佐々木 和子", remind: [], ...b };
    out.reads = out.status === "sent" ? simulateReads(out) : {};
    return out;
  });
}

/* 承認：承認待ち（pending）のお知らせを配信する・差し戻す */
function approveBroadcast(b, by) {
  const later = b.scheduledAt && b.scheduledAt > nowISO();
  b.status = later ? "scheduled" : "sent";
  if (!later) { b.sentAt = nowISO(); delete b.scheduledAt; b.reads = {}; }
  b.approvedBy = by; b.approvedAt = nowISO(); delete b.returnNote;
  persistBroadcasts();
}
function returnBroadcast(b, note, by) { b.status = "draft"; b.returnNote = note; b.returnedBy = by; b.updatedAt = nowISO(); persistBroadcasts(); }

function loadBroadcasts() {
  try { const s = localStorage.getItem(BC_KEY); if (s) return JSON.parse(s); } catch (e) {}
  return seedBroadcasts();
}
let BROADCASTS = loadBroadcasts();
function persistBroadcasts() { try { localStorage.setItem(BC_KEY, JSON.stringify(BROADCASTS)); } catch (e) {} }
function resetBroadcasts() { try { localStorage.removeItem(BC_KEY); } catch (e) {} BROADCASTS = seedBroadcasts(); }

/* 予約時刻を過ぎたものは配信済みにする（本番ではサーバーが配信する） */
function releaseScheduled() {
  let changed = false;
  const now = nowISO();
  for (const b of BROADCASTS) if (b.status === "scheduled" && b.scheduledAt <= now) {
    b.status = "sent"; b.sentAt = b.scheduledAt; b.reads = simulateReads(b); changed = true;
  }
  if (changed) persistBroadcasts();
}
releaseScheduled();
