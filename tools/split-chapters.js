// 문제은행 HTML(const CH=[...], const Q=[...])을 장별·묶음별 JSON으로 나눈다.
// 사용법: node tools/split-chapters.js [원본 파일=tools/questions-source.js] [묶음당 문제 수=250]
// 결과: data/chapters.json (장 정보), data/ch1_p01.json ... (문제 묶음) → admin.html에서 Firestore로 업로드
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const src = process.argv[2] || path.join(__dirname, "questions-source.js");
const PACK = Number(process.argv[3] || 250);

const html = fs.readFileSync(src, "utf8");
const start = html.indexOf("const CH=");
const end = html.indexOf("const TY=");
if (start < 0 || end < 0) { console.error("CH / Q 데이터를 찾지 못했어요."); process.exit(1); }
const { CH, Q } = vm.runInNewContext(html.slice(start, end) + ";({CH,Q})");

// 원본 배열 한 줄 → 문제 객체
function toItem(r) {
  const star = r[2].startsWith("*");
  const it = { t: r[1], star, q: star ? r[2].slice(1) : r[2] };
  if (r[1] === "m") { it.o = r[3]; it.a = r[4]; it.x = r[5] || ""; }
  else { it.a = r[3]; it.x = r[1] === "s" ? (r[4] || "") : ""; }
  return it;
}

const outDir = path.join(__dirname, "..", "data");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const chapters = [];
CH.forEach(([title, points], idx) => {
  const c = idx + 1;
  const items = Q.filter(r => r[0] === c).map((r, k) => ({
    id: `c${c}-${String(k + 1).padStart(4, "0")}`, ...toItem(r)
  }));
  const packs = [];
  for (let i = 0; i < items.length; i += PACK) {
    const pid = `p${String(packs.length + 1).padStart(2, "0")}`;
    const questions = items.slice(i, i + PACK);
    const doc = { chapter: c, pack: pid, count: questions.length, questions };
    const bytes = Buffer.byteLength(JSON.stringify(doc), "utf8");
    if (bytes > 900 * 1024) console.warn(`⚠ ch${c}/${pid} ${Math.round(bytes / 1024)}KB — 1MiB 한도에 가까워요. 묶음 크기를 줄이세요.`);
    fs.writeFileSync(path.join(outDir, `ch${c}_${pid}.json`), JSON.stringify(doc));
    packs.push(pid);
  }
  const count = { m: 0, s: 0, e: 0 };
  items.forEach(it => count[it.t]++);
  chapters.push({ id: `ch${c}`, no: c, title, points, total: items.length, count, packs });
});
fs.writeFileSync(path.join(outDir, "chapters.json"), JSON.stringify(chapters, null, 2));

const total = chapters.reduce((s, c) => s + c.total, 0);
const docs = chapters.reduce((s, c) => s + c.packs.length, 0) + chapters.length;
console.log(`장 ${chapters.length}개 · 문제 ${total}개 · Firestore 문서 ${docs}개 (전체 한 번 읽기 = 읽기 ${docs}건)`);
