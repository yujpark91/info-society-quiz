import { loadChapters, loadChapter, loadProgress, saveProgress, login, logout, onUser, anonLogin, logAttempt } from "./db.js?v=3";

const PAGE = 50;                       // 한 화면에 보여 줄 문제 수
const TY = { m: "객관식", s: "단답형", e: "서술형" };
const MK = "①②③④";
const LS = "isq-progress";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let CH = [];                           // 장 목록
let items = [];                        // 지금 장의 문제
let S = {};                            // 풀이 기록 { "c1-0001": {p, r, v, w} }
let F = { c: 1, t: "all", star: false, wrong: false, open: false, page: 0 };
let user = null, syncTimer = null;

try { S = JSON.parse(localStorage.getItem(LS) || "{}"); } catch (e) {}
try { const c = +localStorage.getItem("isq-ch"); if (c) F.c = c; } catch (e) {}

// ── 저장 ──
function save() {
  try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
  if (!user) return;
  clearTimeout(syncTimer);
  const c = F.c, uid = user.uid;
  syncTimer = setTimeout(async () => {
    const part = {};
    for (const k in S) if (k.startsWith(`c${c}-`)) part[k] = S[k];
    try { await saveProgress(uid, c, part); $("sync").textContent = "풀이 기록을 계정에 저장했어요."; }
    catch (e) { $("sync").textContent = "계정 저장에 실패했어요. 이 브라우저에는 저장돼 있어요."; }
  }, 1500);
}
async function pullRemote(c) {
  if (!user) return;
  try {
    const remote = await loadProgress(user.uid, c);
    for (const k in remote) S[k] = { ...remote[k], ...(S[k] || {}) };   // 이 기기 기록 우선, 없으면 계정 기록
    try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
  } catch (e) {}
}

// ── 화면 ──
const status = it => { const s = S[it.id]; if (!s || !(s.v || s.p !== undefined || s.r)) return ""; return s.r === "ok" ? "ok" : s.r === "no" ? "no" : "seen"; };
const numOf = it => items.indexOf(it) + 1;

function drawGrid() {
  $("grid").innerHTML = items.map((it, i) => `<button class="dot ${status(it)}" data-go="${it.id}" aria-label="${i + 1}번 ${TY[it.t]}">${i + 1}</button>`).join("");
  $("done").textContent = items.filter(status).length;
  $("total").textContent = items.length;
  const ms = items.filter(it => it.t === "m" && S[it.id] && S[it.id].p !== undefined);
  const ok = ms.filter(it => S[it.id].r === "ok").length;
  $("rate").textContent = ms.length ? Math.round(ok / ms.length * 100) + "%" : "–";
}

function card(it) {
  const s = S[it.id] || {}; const open = F.open || s.v; let body = "";
  if (it.t === "m") {
    const shown = s.p !== undefined || F.open;
    body = it.o.map((o, k) => {
      let cl = ""; if (shown) { if (k === it.a) cl = "right"; else if (k === s.p) cl = "wrong"; }
      return `<button class="opt ${cl}" data-q="${it.id}" data-k="${k}"><span>${MK[k]}</span><div>${esc(o)}</div></button>`;
    }).join("");
    if (shown) body += `<div class="ans"><b>정답 ${MK[it.a]}</b>${it.x ? "\n" + esc(it.x) : ""}</div>`;
  } else {
    const inp = it.t === "s"
      ? `<input type="text" id="in-${it.id}" placeholder="답을 적어 보세요" value="${esc(s.w || "")}">`
      : `<textarea id="in-${it.id}" placeholder="답안을 써 보세요">${esc(s.w || "")}</textarea>`;
    body = inp + (open
      ? `<div class="ans"><b>${it.t === "s" ? "정답" : "모범답안"}</b>\n${esc(it.a)}${it.x ? "\n\n" + esc(it.x) : ""}</div><div class="acts"><button class="btn okb" data-self="${it.id}" data-r="ok">맞았어요</button><button class="btn" data-self="${it.id}" data-r="no">틀렸어요</button></div>`
      : `<div class="acts"><button class="btn fill" data-show="${it.id}">${it.t === "s" ? "정답 보기" : "모범답안 보기"}</button></div>`);
  }
  const res = s.r === "ok" ? " · 맞음" : s.r === "no" ? " · 틀림" : "";
  return `<article class="q" id="q-${it.id}"><div class="meta"><span class="num">${numOf(it)}</span><span class="tag">${TY[it.t]}</span>${it.star ? '<span class="star">★ 빈출</span>' : ""}<span>${res}</span></div><p class="qt">${esc(it.q)}</p>${body}</article>`;
}

const visible = () => items.filter(it => (F.t === "all" || it.t === F.t) && (!F.star || it.star) && (!F.wrong || (S[it.id] && S[it.id].r === "no")));

function render() {
  const vis = visible();
  const pages = Math.max(1, Math.ceil(vis.length / PAGE));
  if (F.page >= pages) F.page = pages - 1;
  const ch = CH.find(c => c.no === F.c);
  let h = ch ? `<section class="chap"><h2>제${ch.no}장 ${esc(ch.title)}</h2><p>출제 포인트: ${esc(ch.points)}</p></section>` : "";
  h += vis.slice(F.page * PAGE, F.page * PAGE + PAGE).map(card).join("");
  $("list").innerHTML = vis.length ? h : h + `<p class="empty">조건에 맞는 문제가 없어요.</p>`;
  $("pager").innerHTML = pages > 1
    ? `<button class="btn sm" data-pg="-1" ${F.page ? "" : "disabled"}>이전</button><span>${F.page + 1} / ${pages} 쪽 (${vis.length}문제)</span><button class="btn sm" data-pg="1" ${F.page < pages - 1 ? "" : "disabled"}>다음</button>`
    : "";
  drawGrid();
}

function chips() {
  $("chs").innerHTML = CH.map(c => `<button class="chip" data-c="${c.no}" aria-pressed="${F.c === c.no}">${c.no}장</button>`).join("");
  $("tys").innerHTML = [["all", "모든 유형"], ["m", "객관식"], ["s", "단답형"], ["e", "서술형"]]
    .map(([k, v]) => `<button class="chip" data-t="${k}" aria-pressed="${F.t === k}">${v}</button>`).join("")
    + `<button class="chip" data-f="star" aria-pressed="${F.star}">★ 빈출만</button><button class="chip" data-f="wrong" aria-pressed="${F.wrong}">틀린 문제만</button><button class="chip" data-f="open" aria-pressed="${F.open}">정답 모두 펼치기</button><button class="chip" id="reset">이 장 기록 지우기</button>`;
}

async function openChapter(c) {
  F.c = c; F.page = 0;
  try { localStorage.setItem("isq-ch", c); } catch (e) {}
  chips();
  $("list").innerHTML = `<p class="empty">${c}장 문제를 불러오는 중…</p>`; $("pager").innerHTML = "";
  try {
    await pullRemote(c);
    items = await loadChapter(c);
  } catch (e) {
    $("list").innerHTML = `<p class="empty">문제를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>`; console.error(e); return;
  }
  const ch = CH.find(x => x.no === c);
  $("chName").textContent = `${c}장`;
  $("title").textContent = "지능정보사회와 정보활용 문제은행";
  $("desc").textContent = `전체 ${CH.reduce((s, x) => s + x.total, 0).toLocaleString()}문제 · ${c}장 ${ch.total}문제 (객관식 ${ch.count.m} · 단답형 ${ch.count.s} · 서술형 ${ch.count.e}). ★는 출제 가능성이 특히 높은 문제예요.`;
  render();
}

function keepInput() {
  document.querySelectorAll("[id^=in-]").forEach(el => { const id = el.id.slice(3); if (el.value) { S[id] = S[id] || {}; S[id].w = el.value; } });
}
function redraw(id) { const it = items.find(x => x.id === id); const el = $("q-" + id); if (it && el) el.outerHTML = card(it); drawGrid(); }

document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "authBtn") { (user && !user.isAnonymous) ? logout() : login().catch(err => alert("로그인하지 못했어요: " + err.code)); return; }
  if (b.dataset.go) {
    const id = b.dataset.go;
    if (!$("q-" + id)) {
      F = { ...F, t: "all", star: false, wrong: false };
      F.page = Math.floor(items.findIndex(x => x.id === id) / PAGE); chips(); render();
    }
    $("q-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" }); return;
  }
  if (b.dataset.pg) { keepInput(); F.page += +b.dataset.pg; render(); $("list").scrollIntoView({ behavior: "smooth" }); return; }
  if (b.dataset.c) { keepInput(); openChapter(+b.dataset.c); return; }
  if (b.dataset.t) { F.t = b.dataset.t; F.page = 0; chips(); render(); return; }
  if (b.dataset.f) { keepInput(); F[b.dataset.f] = !F[b.dataset.f]; F.page = 0; chips(); render(); return; }
  if (b.id === "reset") {
    if (b.dataset.arm) { for (const k in S) if (k.startsWith(`c${F.c}-`)) delete S[k]; save(); chips(); render(); }
    else { b.dataset.arm = 1; b.textContent = "한 번 더 누르면 지워져요"; setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = "이 장 기록 지우기"; } }, 3000); }
    return;
  }
  if (b.dataset.q) {
    const id = b.dataset.q, k = +b.dataset.k, it = items.find(x => x.id === id);
    if (S[id] && S[id].p !== undefined) return;
    keepInput(); S[id] = { ...(S[id] || {}), p: k, r: k === it.a ? "ok" : "no" }; save(); redraw(id);
    record(it, k, k === it.a); return;
  }
  if (b.dataset.show) { const id = b.dataset.show; keepInput(); S[id] = S[id] || {}; S[id].v = 1; save(); redraw(id); return; }
  if (b.dataset.self) {
    const id = b.dataset.self; keepInput(); S[id] = S[id] || {}; S[id].v = 1; S[id].r = b.dataset.r; save(); redraw(id);
    record(items.find(x => x.id === id), -1, b.dataset.r === "ok");
  }
});

// 분석용 풀이 로그 (익명 ID 포함 로그인 상태일 때만, 실패해도 풀이에는 영향 없음)
function record(it, pick, correct) {
  if (!user || !it) return;
  logAttempt(user.uid, it, pick, correct).catch(e => console.warn("로그 저장 실패", e));
}
document.addEventListener("input", e => {
  if (e.target.id?.startsWith("in-")) { const id = e.target.id.slice(3); S[id] = S[id] || {}; S[id].w = e.target.value; save(); }
});

onUser(async u => {
  if (!u) { anonLogin().catch(e => console.warn("익명 로그인 실패", e)); }   // 링크만 열어도 익명으로 참여
  user = u;
  const google = u && !u.isAnonymous;
  const btn = $("authBtn"); btn.hidden = false;
  btn.textContent = google ? "로그아웃" : "Google 로그인";
  $("who").textContent = google ? (u.displayName || u.email || "") : u ? "익명 참여 중" : "";
  $("sync").textContent = google ? "로그인했어요. 풀이 기록이 계정에도 저장돼요." : "풀이 기록은 이 브라우저에 저장돼요. Google로 로그인하면 다른 기기에서도 이어서 풀 수 있어요.";
  if (u && items.length) { await pullRemote(F.c); render(); }
});

(async () => {
  try { CH = await loadChapters(); }
  catch (e) { $("desc").textContent = "문제 목록을 불러오지 못했어요. Firebase 설정을 확인해 주세요."; console.error(e); return; }
  if (!CH.length) { $("desc").textContent = "아직 올라온 문제가 없어요. admin.html에서 문제를 올려 주세요."; $("list").innerHTML = ""; return; }
  if (!CH.some(c => c.no === F.c)) F.c = CH[0].no;
  openChapter(F.c);
})();
