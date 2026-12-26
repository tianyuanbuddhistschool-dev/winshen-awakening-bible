/* 我創造的覺醒聖經 —— 前端主程式（繁體粵語、第一身、零英文、零表情、零人名渲染） */
'use strict';
const DIR = 'xy/';
const AUDIO_DIR = 'xy/audio/';
const MUSIC_DIR = 'xy/music/';
const EXT = '.mp3';
const CACHE = 'awakening-bible-v1';
const S = {
  tab: 'home', data: {}, manifest: null, audio: null, state: 'IDLE',
  cur: null, wakeMode: null, preloadState: null, search: '',
  progress: null, events: null, theme: 'dark', music: null, breathOn: false, breathStart: 0, breathPhase: 0, breathPat: null,
};
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const audioUrl = logical => AUDIO_DIR + logical + EXT;
const musicUrl = name => MUSIC_DIR + name + EXT;
const fmt = sec => { sec = Math.max(0, Math.round(sec || 0)); const m = Math.floor(sec/60), s = sec%60; return m + ':' + String(s).padStart(2,'0'); };
const nowISO = () => { const d = new Date(); const p = n => String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds())+'+08:00'; };
const localDate = () => { const d = new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const BOUND = '我帶你只作放鬆、覺察同靈性探索，唔當成醫療診斷或者超能力保證；如果情緒唔舒服，隨時睜眼停低。';

/* ── 本地進度與事件流 ── */
function loadLocal() {
  try { S.progress = JSON.parse(localStorage.getItem('xy_progress_v1') || 'null'); } catch(e) { S.progress = null; }
  if (!S.progress) S.progress = { schema_version:1, updated_at:nowISO(), last_active_module:'主頁', records:[], stats:{streak_days:0,longest_days:0,last_date:null,monthly_count:0,monthly_counts:{}} };
  try { S.events = JSON.parse(localStorage.getItem('xy_events_v1') || 'null'); } catch(e) { S.events = null; }
  if (!S.events) S.events = { schema_version:1, updated_at:nowISO(), events:[] };
  try { S.preloadState = JSON.parse(localStorage.getItem('xy_preload_v1') || 'null'); } catch(e) { S.preloadState = null; }
  if (!S.preloadState) S.preloadState = { schema_version:1, manifest_version:1, current_tier:'T0', completed:[], failed:[], in_progress:false, updated_at:nowISO(), ready:false };
  try { S.theme = localStorage.getItem('xy_theme_v1') || 'dark'; } catch(e) {}
  document.documentElement.setAttribute('data-theme', S.theme);
}
function saveLocal() {
  try {
    localStorage.setItem('xy_progress_v1', JSON.stringify(S.progress));
    localStorage.setItem('xy_events_v1', JSON.stringify(S.events));
    localStorage.setItem('xy_preload_v1', JSON.stringify(S.preloadState));
    localStorage.setItem('xy_theme_v1', S.theme);
  } catch(e) { toast('今日紀錄暫存唔到，播放唔會中斷'); }
}
function recalcStats() {
  const ev = S.events.events;
  const days = new Set(ev.map(e => (e.at || '').slice(0,10)).filter(Boolean));
  const month = localDate().slice(0,7);
  const mc = {};
  ev.forEach(e => { const m = (e.at || '').slice(0,7); if (m) mc[m] = (mc[m] || 0) + 1; });
  let streak = 0; const today = new Date();
  for (let k = 0; k < 400; k++) {
    const d = new Date(today.getTime() - k*86400000);
    const s = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    if (days.has(s)) streak++;
    else if (k > 0) break;
  }
  let longest = 0, run = 0, prev = null;
  Array.from(days).sort().forEach(s => {
    const diff = prev ? Math.round((new Date(s) - new Date(prev)) / 86400000) : 99;
    run = diff === 1 ? run + 1 : 1; longest = Math.max(longest, run); prev = s;
  });
  S.progress.stats = { streak_days:streak, longest_days:longest, last_date:Array.from(days).sort().slice(-1)[0] || null,
    monthly_count: mc[month] || 0, monthly_counts: mc };
  S.progress.updated_at = nowISO();
  saveLocal();
}
function recordComplete(module, itemId, durationSec, wakeMode) {
  const rec = { module, item_id:itemId, status:'completed', completed_at:nowISO(),
    duration_sec:durationSec, actual_sec:durationSec, wake_mode:wakeMode, wake_completed:true };
  const idx = S.progress.records.findIndex(r => r.module === module && r.item_id === itemId);
  if (idx >= 0) S.progress.records[idx] = rec; else S.progress.records.push(rec);
  S.events.events.push({ type: module === '自我修習' ? '自我修習_完成' : '實踐_完成',
    module, item_id:itemId, at:nowISO(), duration_sec:durationSec, wake_mode:wakeMode });
  if (S.events.events.length > 1000) S.events.events = S.events.events.slice(-1000);
  S.events.updated_at = nowISO(); recalcStats();
}
function recordInterrupted(module, itemId, durationSec) {
  const rec = { module, item_id:itemId, status:'interrupted', completed_at:null,
    duration_sec:durationSec, actual_sec:durationSec, wake_mode:'interrupt', wake_completed:false };
  const idx = S.progress.records.findIndex(r => r.module === module && r.item_id === itemId);
  if (idx >= 0) S.progress.records[idx] = rec; else S.progress.records.push(rec);
  saveLocal();
}
function isDone(module, id) {
  return S.progress.records.some(r => r.module === module && r.item_id === id && r.status === 'completed' && r.wake_completed);
}
function toast(msg) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;top:70px;left:50%;transform:translateX(-50%);z-index:90;padding:10px 18px;border-radius:999px;background:rgba(20,18,12,.96);border:1px solid var(--gold);color:var(--gold-hi);font-size:13px;box-shadow:0 6px 24px rgba(0,0,0,.6)';
  el.textContent = msg; document.body.appendChild(el); setTimeout(() => el.remove(), 2800);
}

/* ── 資料載入 ── */
async function loadAll() {
  const names = ['masters','techniques','curriculum','parapsychology','self_hypnosis','practices','music','content_all','preload_manifest'];
  await Promise.all(names.map(async n => {
    try {
      const r = await fetch(DIR + n + '.json', { cache:'no-cache' });
      if (r.ok) S.data[n] = await r.json();
    } catch(e) {}
  }));
  S.manifest = S.data.preload_manifest || null;
}
const D = (k) => S.data[k] || [];

/* ── 導覽列 ── */
const NAV = [
  ['home','主頁','<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>'],
  ['curriculum','課程','<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/>'],
  ['self','自我修習','<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'],
  ['practice','實踐','<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'],
  ['manual','手冊','<path d="M4 4h7a3 3 0 0 1 3 3v13a3 3 0 0 0-3-3H4z"/><path d="M20 4h-3a3 3 0 0 0-3 3v13a3 3 0 0 1 3-3h3z"/>'],
];
function renderNav() {
  $('#bottomNav').innerHTML = NAV.map(([k,label,icon]) =>
    `<button class="${S.tab===k?'on':''}" data-tab="${k}"><svg viewBox="0 0 24 24">${icon}</svg><span>${label}</span></button>`).join('');
  $('#bottomNav').querySelectorAll('button').forEach(b => b.onclick = () => go(b.dataset.tab));
}
function go(tab) { stopAll(); S.tab = tab; renderNav(); render(); window.scrollTo(0,0); }

/* ── 光暗掣（太陽／月亮圖示，無英文無表情） ── */
function renderTheme() {
  document.documentElement.setAttribute('data-theme', S.theme);
  const tm = document.querySelector('meta[name="theme-color"]'); if (tm) tm.setAttribute('content', S.theme === 'dark' ? '#07080b' : '#f4efe0');
  $('#themeBtn').innerHTML = S.theme === 'dark'
    ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M20 15.5A8.5 8.5 0 0 1 8.5 4a8.5 8.5 0 1 0 11.5 11.5z"/></svg>';
}


/* ── 呼吸節拍：真正計秒（吸／屏／呼），與旁白互斥 ── */
const BREATH_FILE = { '446':'呼吸節拍_四四六', '478':'呼吸節拍_四七八', '468':'呼吸節拍_四六八' };
const BREATH_PAT = { '446':[4,4,6], '478':[4,7,8], '468':[4,6,8] };
let breathRaf = 0;
function normBreath(b) {
  const s = String(b == null ? '' : b).replace(/四/g,'4').replace(/七/g,'7').replace(/六/g,'6').replace(/八/g,'8').replace(/[^0-9]/g,'');
  return BREATH_PAT[s] ? s : '446';
}
function stopBreath() {
  S.breathOn = false;
  if (breathRaf) { cancelAnimationFrame(breathRaf); breathRaf = 0; }
  const ba = document.getElementById('breathAudio');
  try { if (ba) { ba.pause(); ba.currentTime = 0; } } catch(e) {}
  document.querySelectorAll('.breath-orb').forEach(o => { o.textContent = '吸氣'; o.style.transform = 'scale(1)'; });
  document.querySelectorAll('.breath-toggle').forEach(b => b.textContent = b.dataset.label || '開呼吸節拍（語音）');
}
function toggleBreath(patKey) {
  if (S.breathOn) { stopBreath(); return; }
  if (S.state === 'WAKE_REQUIRED' || S.state === 'WAKE_PLAYING') { toast('先跟我完成安全喚醒，再開呼吸節拍'); return; }
  if (S.state === 'INDUCING' && S.audio && !S.audio.paused) S.audio.pause();
  const key = BREATH_PAT[patKey] ? patKey : '446';
  S.breathPat = key; S.breathOn = true; S.breathPhase = 0;
  S.breathStart = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const ba = document.getElementById('breathAudio');
  if (ba) { ba.src = audioUrl(BREATH_FILE[key]); ba.currentTime = 0; ba.loop = true; ba.play().catch(() => toast('撳多一下開呼吸節拍')); }
  document.querySelectorAll('.breath-toggle').forEach(b => b.textContent = '停呼吸節拍');
  tickBreath();
}
function tickBreath() {
  if (!S.breathOn) return;
  const pat = BREATH_PAT[S.breathPat] || BREATH_PAT['446'];
  const names = ['吸氣', '屏息', '呼氣'];
  const total = pat[0] + pat[1] + pat[2];
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t = ((now - (S.breathStart || now)) / 1000) % total;
  let i = 0; if (t >= pat[0] + pat[1]) i = 2; else if (t >= pat[0]) i = 1;
  const end = i === 0 ? pat[0] : (i === 1 ? pat[0] + pat[1] : total);
  const left = Math.max(1, Math.ceil(end - t));
  document.querySelectorAll('.breath-orb').forEach(o => {
    o.textContent = names[i] + ' ' + left;
    o.style.transform = i === 0 ? 'scale(1.22)' : (i === 2 ? 'scale(.86)' : 'scale(1.05)');
  });
  S.breathPhase = i;
  breathRaf = requestAnimationFrame(tickBreath);
}


/* ── 安全喚醒狀態機 ── */
function ensureMediaSession(title, sub) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist:'我創造的覺醒聖經', album:sub || '第一身粵語引導' });
    navigator.mediaSession.playbackState = 'playing';
    navigator.mediaSession.setActionHandler('play', () => S.audio && S.audio.play().catch(()=>{}));
    navigator.mediaSession.setActionHandler('pause', () => { if (S.audio && S.state === 'INDUCING') S.audio.pause(); });
    navigator.mediaSession.setActionHandler('stop', () => interrupt('stop'));
  } catch(e) {}
}
const setWakeLock = on => {
  const b = $('#wakeSkipBtn'); if (b) b.style.display = on ? 'none' : '';
  const s = $('#seekRange'); if (s) s.disabled = on;
  const q = $('#speedSel'); if (q) q.disabled = on;
};
function playLogical(logical, title, sub, module, itemId, durSec, wakeLogical, breathPat) {
  const a = S.audio;
  stopBreath();
  S.cur = { logical, title, sub, module, itemId, durSec, wakeLogical: wakeLogical || '喚醒_正常', breathKey: breathPat ? normBreath(breathPat) : null };
  S.state = 'INDUCING'; setWakeLock(false);
  a.src = audioUrl(logical); a.playbackRate = 1;
  ensureMediaSession(title, sub);
  a.play().then(() => renderPlayer()).catch(() => toast('瀏覽器擋住播放，再撳一次開始'));
}
function enterWake(mode) {
  if (S.state === 'WAKE_REQUIRED' || S.state === 'WAKE_PLAYING') return;
  S.state = 'WAKE_REQUIRED'; S.wakeMode = mode;
  const a = S.audio;
  a.pause();
  const wl = (mode === 'interrupt' || !S.is3min)
    ? (S.cur && S.cur.wakeLogical && mode === 'normal' ? S.cur.wakeLogical : '喚醒_中斷')
    : (S.cur && S.cur.wakeLogical) || '喚醒_正常';
  if (mode === 'normal' && S.cur && S.cur.wakeLogical) {
    const target = S.cur.wakeLogical;
    a.src = audioUrl(target);
  } else {
    a.src = audioUrl(mode === 'interrupt' ? '喚醒_中斷' : '喚醒_正常');
  }
  if (mode === 'interrupt') recordInterrupted(S.cur.module, S.cur.itemId, Math.round(a.currentTime || 0));
  S.state = 'WAKE_PLAYING'; setWakeLock(true);
  ensureMediaSession('我帶你安全返嚟', '安全喚醒');
  a.playbackRate = 1; a.currentTime = 0;
  a.play().catch(() => toast('撳一下播放，我帶你安全返嚟'));
  renderPlayer();
}
function finishWake() {
  if (S.state !== 'WAKE_PLAYING') return;
  const mode = S.wakeMode;
  if (mode === 'normal' && S.cur) recordComplete(S.cur.module, S.cur.itemId, S.cur.durSec || 0, 'normal');
  else if (S.cur && S.takeWakeRecall) recordComplete(S.cur.module, S.cur.itemId, S.cur.durSec || 0, 'interrupt');
  S.state = 'IDLE'; S.takeWakeRecall = false; setWakeLock(false);
  S.audio.pause(); const bgm0 = $('#bgmAudio'); if (bgm0) bgm0.pause(); renderPlayer(); render();
  toast(mode === 'normal' ? '我陪你完成喇，飲啖水慢慢起身' : '我陪你安全返嚟喇');
}
function interrupt(reason) {
  const bgm = $('#bgmAudio'); if (bgm) bgm.pause();
  if (S.state === 'IDLE' || S.state === 'WAKE_REQUIRED' || S.state === 'WAKE_PLAYING') return;
  S.takeWakeRecall = false;
  enterWake('interrupt');
  showRecall();
}
function stopAll() {
  stopBreath();
  const a = S.audio;
  const b0 = $('#bgmAudio'); if (b0) b0.pause();
  if (S.state === 'INDUCING') { S.takeWakeRecall = false; enterWake('interrupt'); }
  else if (a) { a.pause(); }
}

/* ── 播放器介面 ── */
function renderPlayer() {
  const host = $('#playerHost');
  if (!S.cur) { host.innerHTML = ''; return; }
  const c = S.cur, a = S.audio, wake = S.state === 'WAKE_PLAYING' || S.state === 'WAKE_REQUIRED';
  const warning = wake ? '<div class="warn">我帶你安全返嚟，呢段喚醒唔可以跳過。</div>' : '';
  host.innerHTML = `<div class="player">
    <h4>${esc(c.title)}</h4>
    <div class="meta">${esc(c.sub || '')}　${wake ? '安全喚醒' : fmt(a.duration || c.durSec || 0)}</div>
    ${warning}
    <div class="row" style="margin-top:8px">
      <button class="gold-btn" id="playToggle">${wake ? '安全喚醒中' : (a.paused ? '繼續聽' : '暫停')}</button>
      <button class="ghost-btn" id="wakeSkipBtn" style="display:${wake?'none':''}">提前結束・我帶你返嚟</button>
      <button class="ghost-btn" id="recallBtn" style="display:none">完成召回</button>
      <select id="speedSel" class="ghost-btn" ${wake?'disabled':''} style="min-height:44px">
        <option value="0.8">慢啲</option><option value="1" selected>正常</option><option value="1.2">快啲</option>
      </select>
    </div>
    <div class="row" style="margin-top:8px"><select id="bgmSel" class="ghost-btn" style="min-height:40px">
      <option value="">配樂：唔開</option>
      ${D('music').map(m => `<option value="${esc(m.audio)}">配樂：${esc(m.title)}</option>`).join('')}
    </select></div>
    ${S.cur.breathKey ? (() => { const bp = BREATH_PAT[S.cur.breathKey]; return `<div class="breath-wrap">
      <div class="breath-orb">${S.breathOn ? '呼吸' : '吸氣'}</div>
      <div style="flex:1">
        <div style="font-size:12px;color:var(--green)">呼吸節拍：吸 ${bp[0]} · 停 ${bp[1]} · 呼 ${bp[2]} 秒（我用聲音報：吸氣／屏息／呼氣；開節拍會停低旁白，跟完再繼續聽）</div>
        <button class="ghost-btn breath-toggle" data-breathpat="${S.cur.breathKey}" style="margin-top:6px">${S.breathOn ? '停呼吸節拍' : '開呼吸節拍（語音）'}</button>
      </div></div>`; })() : ''}
    <input id="seekRange" type="range" min="0" max="100" value="0" ${wake?'disabled':''} style="width:100%;margin-top:10px">
    <div class="row" style="justify-content:space-between;font-size:12px;color:var(--muted)">
      <span id="tCur">0:00</span><span id="tDur">${fmt(a.duration || c.durSec || 0)}</span>
    </div>
  </div>`;
  $('#playToggle').onclick = () => {
    if (wake) { if (a.paused) a.play().catch(()=>{}); return; }
    if (a.paused) a.play().catch(()=>{}); else a.pause();
  };
  $('#wakeSkipBtn').onclick = () => { if (S.state === 'INDUCING') { S.takeWakeRecall = true; enterWake('interrupt'); showRecall(); } };
  $('#recallBtn').onclick = () => {
    $('#recallBtn').style.display = 'none';
    if (S.state === 'WAKE_PLAYING') { S.takeWakeRecall = true; }
  };
  $('#speedSel').value = a.playbackRate || 1;
  const selBgm = $('#bgmSel'); if (selBgm) selBgm.value = S.music || '';
  $('#speedSel').onchange = e => { if (!wake) a.playbackRate = +e.target.value; };
  $('#seekRange').oninput = e => { if (!wake && a.duration) a.currentTime = a.duration * (+e.target.value / 100); };
  document.querySelectorAll('#playerHost [data-breathpat]').forEach(b => b.onclick = () => toggleBreath(b.dataset.breathpat));
  const bgm = $('#bgmAudio');
  $('#bgmSel').onchange = e => {
    S.music = e.target.value;
    if (!e.target.value) { bgm.pause(); return; }
    bgm.src = musicUrl(e.target.value); bgm.volume = 0.72; bgm.play().catch(()=>{});
  };
}
function showRecall() { const b = $('#recallBtn'); if (b) b.style.display = ''; }

/* ── 首頁 ── */
const TILES = [
  ['masters','八部總覽','八組實踐課題'],
  ['techniques','技術百科','二十四項・步驟同口令'],
  ['curriculum','教學課程','四卷二十四課'],
  ['self','自我修習','四級十二組・日常修習'],
  ['para','意識探索','學理・實驗・修習'],
  ['practice','實踐引導','八套・我帶你親身練'],
  ['tools','工具','搜尋・預載・呼吸'],
  ['manual','手冊','設定同常見問題'],
  ['about','我嘅路線','進度同今日建議'],
];
function viewHome() {
  const s = S.progress.stats;
  const done = D('self_hypnosis').find(x => isDone('自我修習', x.id));
  const rec = D('self_hypnosis').find(x => !isDone('自我修習', x.id)) || D('self_hypnosis')[0];
  const ready = S.preloadState && S.preloadState.ready;
  return `<div class="card">
    <h3>我帶你，由呢度開始</h3>
    <p>唔使登記，唔使趕。放鬆、專注、練一次，熄屏都聽得見我。</p>
    <div class="row" style="margin-top:10px"><span class="badge">陪伴 ${s.streak_days} 日</span><span class="badge">本月 ${s.monthly_count} 次</span><span class="badge">${ready ? '離線就緒' : '預載中'}</span></div>
  </div>
  <div class="card" id="todayCard"><h3>今日我帶你練</h3>
    <p>${esc(rec.scene)}・${rec.minutes} 分鐘　${done ? '我陪你行過 ' + done.scene : '今日試一次就得'}</p>
    <div class="row"><button class="gold-btn" id="todayPlay">▶ 我帶你開始（${rec.minutes} 分鐘）</button>
    <button class="ghost-btn" id="preloadBtn">${ready ? '已離線就緒' : '預載全部音檔'}</button></div>
  </div>
  <div class="home-grid">${TILES.map(([k,t,d]) =>
    `<button class="home-tile" data-go="${k}"><h3>${t}</h3><p>${d}</p></button>`).join('')}</div>
  <div class="boundary">${BOUND}</div>`;
}
function bindHome() {
  $('#main').querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
    const k = b.dataset.go;
    if (k === 'masters' || k === 'techniques' || k === 'curriculum' || k === 'self' || k === 'para' || k === 'practice' || k === 'manual' || k === 'tools' || k === 'about') go(k);
  });
  const rec = D('self_hypnosis').find(x => !isDone('自我修習', x.id)) || D('self_hypnosis')[0];
  $('#todayPlay').onclick = () => startSelf(rec);
  $('#preloadBtn').onclick = () => startPreload();
}

/* ── 八部體系 ── */
function viewMasters() {
  const cats = ['根基與療癒','靜心與覺知','第三眼與直覺','高我與智慧','覺醒與開悟'];
  return `<div class="section-title"><h2>我帶你行八部</h2><small>五個範疇・八部修習</small></div>
  ${cats.map(c => {
    const list = D('masters').filter(m => m.five_core_category === c);
    return `<h3 style="color:var(--gold-mid);margin:18px 0 6px">${c}</h3>` + list.map(m =>
      `<div class="card"><h3>${esc(m.title)}</h3><p>${esc(m.summary)}</p>
       <div class="meta">方法：${esc(m.methods.join('・'))}</div>
       <div class="boundary">${esc(m.boundary)}</div>
       <div class="row"><button class="gold-btn" data-play="master:${m.id}">▶ 我讀呢組畀你聽</button>
       <button class="ghost-btn" data-practice="${esc(m.practice_id)}">我帶你練</button></div></div>`).join('');
  }).join('')}`;
}
function bindMasters() {
  $('#main').querySelectorAll('[data-play^="master:"]').forEach(b => b.onclick = () => {
    const m = D('masters').find(x => x.id === b.dataset.play.split(':')[1]);
    playLogical(m.audio, m.title, m.five_core_category, '八部總覽', m.id, m.duration, '喚醒_正常');
  });
  bindPracticeBtns();
}
function bindPracticeBtns() {
  $('#main').querySelectorAll('[data-practice]').forEach(b => b.onclick = () => {
    const p = D('practices').find(x => x.id === b.dataset.practice);
    if (p) startPractice(p);
  });
}

/* ── 技術百科 ── */
function viewTechniques() {
  return `<div class="section-title"><h2>我帶你逐項拆開</h2><small>二十四項・定義・適用・步驟・口令・邊界</small></div>
  <input id="techSearch" placeholder="搜尋技術名或關鍵詞" style="width:100%;margin-bottom:10px">
  <div id="techList"></div>`;
}
function techListHTML(q) {
  const list = D('techniques').filter(t => !q || (t.name+t.principle+t.suitable_for+t.category).includes(q));
  return list.map(t => `<div class="card"><h3>${esc(t.name)}</h3>
    <div class="meta">${esc(t.category)}　${esc(t.suitable_for)}</div>
    <p>${esc(t.principle)}</p><ol class="steps">${t.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="boundary">我帶你聽住呢句：「${esc(t.cue)}」${esc(t.boundary)}</div></div>`).join('') || '<div class="empty">我暫時搵唔到，換個詞試吓。</div>';
}
function bindTechniques() { $('#techSearch').oninput = e => { $('#techList').innerHTML = techListHTML(e.target.value.trim()); }; }

/* ── 教學課程 ── */
function viewCurriculum() {
  const stages = [1,2,3,4];
  return `<div class="section-title"><h2>我陪你一課一課行</h2><small>四卷二十四課</small></div>
  ${stages.map(st => {
    const list = D('curriculum').filter(c => c.stage === st);
    return `<h3 style="color:var(--gold-mid);margin:18px 0 6px">${esc(list[0].stage_name)}</h3>` +
      list.map(c => `<div class="card"><h3>${esc(c.order)}. ${esc(c.title)}</h3>
      <p>${esc(c.summary)}</p>
      <div class="row"><button class="gold-btn" data-lesson="${c.id}">▶ 我讀呢課畀你聽</button>
      ${isDone('教學課程', c.id) ? '<span class="badge">我陪你行過</span>' : ''}</div>
      <details><summary>我帶你睇埋全文</summary><div class="script-box">${esc(c.text)}</div></details></div>`).join('');
  }).join('')}`;
}
function bindCurriculum() {
  $('#main').querySelectorAll('[data-lesson]').forEach(b => b.onclick = () => {
    const c = D('curriculum').find(x => x.id === b.dataset.lesson);
    S.is3min = false;
    playLogical(c.audio, '第'+c.order+'課・'+c.title, c.stage_name, '教學課程', c.id, c.duration, '喚醒_正常');
  });
}

/* ── 自我修習 ── */
function startSelf(x) {
  S.is3min = x.minutes <= 3;
  playLogical(x.audio, x.scene, x.level + '・' + x.minutes + '分鐘', '自我修習', x.id, x.minutes * 60, x.wake_audio, x.breath);
}
function viewSelf() {
  const levels = ['初級根基安住','中級靜心覺知','進級第三眼與高我','高級覺醒與整合'];
  return `<div class="section-title"><h2>我帶你每日返嚟一次</h2><small>四級十二組合・每組都有安全喚醒</small></div>
  <div class="boundary">${BOUND}任何中斷，我都會先帶你安全睜眼返嚟。</div>
  ${levels.map(lv => {
    const list = D('self_hypnosis').filter(x => x.level === lv);
    return `<h3 style="color:var(--gold-mid);margin:18px 0 6px">${lv}</h3>` + list.map(x =>
      `<div class="card"><h3>${esc(x.scene)}</h3>
      <div class="meta">${x.minutes} 分鐘・呼吸 ${esc(x.breath)}・${esc(x.soundscape)}</div>
      <div class="row" style="margin-top:8px"><button class="gold-btn" data-self="${x.id}">▶ 我帶你開始（${x.minutes} 分鐘）</button>
      ${isDone('自我修習', x.id) ? '<span class="badge">我陪你行過</span>' : ''}</div>
      <details><summary>我帶你睇埋完整引導文字</summary><div class="script-box">${esc(x.script)}</div></details></div>`).join('');
  }).join('')}`;
}
function bindSelf() {
  $('#main').querySelectorAll('[data-self]').forEach(b => b.onclick = () => {
    const x = D('self_hypnosis').find(z => z.id === b.dataset.self); if (x) startSelf(x);
  });
}

/* ── 意識探索 ── */
function viewPara() {
  const zones = ['學理','實驗','修習'];
  return `<div class="section-title"><h2>我帶你分清楚三層證據</h2><small>有實證・有研究未有共識・象徵性內在探索</small></div>
  <div class="boundary">${BOUND}</div>
  ${zones.map(z => `<h3 style="color:var(--gold-mid);margin:18px 0 6px">${z}</h3>` +
    D('parapsychology').filter(p => p.zone === z).map(p =>
      `<div class="card"><h3><span class="badge ${p.level==='乙'?'b':(p.level==='丙'?'c':'')}">${p.level}</span>${esc(p.title)}</h3>
      <p>${esc(p.narrative)}</p><div class="boundary">${esc(p.boundary)}</div>
      <button class="ghost-btn" data-para="${p.id}">▶ 我讀呢篇畀你聽</button></div>`).join('')).join('')}`;
}
function bindPara() {
  $('#main').querySelectorAll('[data-para]').forEach(b => b.onclick = () => {
    const p = D('parapsychology').find(x => x.id === b.dataset.para);
    playLogical(p.audio, p.title, p.zone + '・' + p.level, '意識探索', p.id, p.duration, '喚醒_正常');
  });
}

/* ── 實踐引導 ── */
function startPractice(p) {
  S.is3min = false;
  const tt = p.title + (p.script || '');
  const bp = /四七八|4-7-8/.test(tt) ? '478' : (/四六八|4-6-8/.test(tt) ? '468' : '446');
  playLogical(p.audio, p.title, p.group, '實踐引導', p.id, p.minutes * 60, '喚醒_正常', bp);
}
function viewPractice() {
  return `<div class="section-title"><h2>我帶你親身練</h2><small>八套・跟住八部核心</small></div>
  ${D('practices').map(p => `<div class="card"><h3>${esc(p.title)}</h3>
    <div class="meta">${esc(p.group)}・約 ${p.minutes} 分鐘</div>
    <p>${esc(p.desc)}</p>
    <div class="row"><button class="gold-btn" data-pr="${p.id}">▶ 我讀呢套引導畀你聽（${p.minutes} 分鐘）</button>
    ${isDone('實踐引導', p.id) ? '<span class="badge">我陪你行過</span>' : ''}</div>
    <details><summary>我帶你睇埋完整引導文字</summary><div class="script-box">${esc(p.script)}</div></details></div>`).join('')}`;
}
function bindPractice() {
  $('#main').querySelectorAll('[data-pr]').forEach(b => b.onclick = () => {
    const p = D('practices').find(x => x.id === b.dataset.pr); if (p) startPractice(p);
  });
}

/* ── 工具：全文搜尋、預載、呼吸、進度 ── */
function buildIndex() {
  const out = [];
  const push = (module, id, title, text, alias, audio, sub, kind) => out.push({module,id,title,text,alias,audio,sub,kind});
  D('masters').forEach(m => push('八部總覽',m.id,m.title,m.summary+' '+m.methods.join(' '),(m.aliases||[]).join(' '),m.audio,m.five_core_category,'masters'));
  D('techniques').forEach(t => push('技術百科',t.id,t.name,t.principle+' '+t.steps.join(' '),'',t.audio,t.category,'techniques'));
  D('curriculum').forEach(c => push('教學課程',c.id,c.title,c.summary+' '+c.text,'',c.audio,c.stage_name,'curriculum'));
  D('self_hypnosis').forEach(x => push('自我修習',x.id,x.scene,x.script,'',x.audio,x.level,'self'));
  D('parapsychology').forEach(p => push('意識探索',p.id,p.title,p.narrative+' '+p.boundary,'',p.audio,p.zone,'para'));
  D('practices').forEach(p => push('實踐引導',p.id,p.title,p.desc+' '+p.script,'',p.audio,p.group,'practice'));
  return out;
}
let IDX = null;
function viewTools() {
  const st = S.preloadState, m = S.manifest;
  const total = m ? m.total_files : 0;
  const done = st.completed.length;
  const pct = total ? Math.round(done / total * 100) : 0;
  return `<div class="section-title"><h2>我幫你搵、幫你載</h2><small>全文搜尋・離線預載・進度</small></div>
  <div class="card"><h3>全文搜尋</h3><input id="searchInput" placeholder="打兩個字，我幫你搵" style="width:100%"><div id="searchOut"></div></div>
  <div class="card"><h3>離線預載</h3>
    <p>已收好 ${done} / ${total} 個檔案（${pct}%）　${st.ready ? '離線就緒' : '未就緒'}</p>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="row" style="margin-top:10px"><button class="gold-btn" id="preload2">▶ 繼續預載全部音檔</button></div>
    <p class="meta">分四級順序下載，斷網會記住已收好嘅檔案，返嚟接着載，唔會重頭。</p></div>
  <div class="card"><h3>我陪你行過幾多</h3>
    <p>連續 ${S.progress.stats.streak_days} 日・本月 ${S.progress.stats.monthly_count} 次・最長 ${S.progress.stats.longest_days} 日</p>
    <p class="meta">全部只存喺你部裝置，唔上傳。</p></div>
  <div class="card"><h3>呼吸節拍（真正計秒）</h3>
    <p class="meta">我跟實際秒數報「吸氣／屏息／呼氣」，開節拍時旁白會停低，跟完再繼續聽，唔會漏。</p>
    <div class="breath-wrap"><div class="breath-orb">吸氣</div><div style="flex:1"><div class="row">
      <button class="ghost-btn breath-toggle" data-breathpat="446" data-label="四四六：開節拍">四四六：開節拍</button>
      <button class="ghost-btn breath-toggle" data-breathpat="478" data-label="四七八：開節拍">四七八：開節拍</button>
      <button class="ghost-btn breath-toggle" data-breathpat="468" data-label="四六八：開節拍">四六八：開節拍</button>
    </div></div></div></div>`;
}
function bindTools() {
  $('#preload2').onclick = () => startPreload();
  document.querySelectorAll('#main [data-breathpat]').forEach(b => b.onclick = () => toggleBreath(b.dataset.breathpat));
  $('#searchInput').oninput = e => {
    const q = e.target.value.trim();
    if (q.length < 2) { $('#searchOut').innerHTML = ''; return; }
    if (!IDX) IDX = buildIndex();
    const hits = IDX.filter(x => (x.title+x.text+x.alias).includes(q)).slice(0,25);
    $('#searchOut').innerHTML = hits.length ? hits.map(h =>
      `<div class="card" style="margin:8px 0"><div class="meta">${esc(h.module)}</div><h3>${esc(h.title)}</h3>
       <button class="ghost-btn" data-hit="${h.kind}:${h.id}">我帶你去</button></div>`).join('')
      : '<p class="meta">我暫時搵唔到，換個詞試吓。</p>';
    $('#searchOut').querySelectorAll('[data-hit]').forEach(b => b.onclick = () => {
      const [kind,id] = b.dataset.hit.split(':');
      go(kind === 'practice' ? 'practice' : (kind === 'self' ? 'self' : (kind === 'para' ? 'para' : (kind === 'curriculum' ? 'curriculum' : (kind === 'masters' ? 'masters' : 'techniques')))));
    });
  };
}

/* ── 我嘅路線／今日建議 ── */
function viewAbout() {
  const s = S.progress.stats;
  return `<div class="section-title"><h2>我陪你行過嘅路</h2><small>只存本機・唔上傳</small></div>
  <div class="card"><h3>今日</h3><p>連續 ${s.streak_days} 日・本月完成 ${s.monthly_count} 次・最長連續 ${s.longest_days} 日</p>
  <p class="meta">我唔催你，斷咗就由今日重新開始。</p></div>
  <div class="card"><h3>已完成</h3>${S.progress.records.filter(r => r.wake_completed).slice(-20).map(r =>
    `<p class="meta">${esc(r.module)}・${esc(r.item_id)}・${(r.completed_at||'').slice(0,16).replace('T',' ')}</p>`).join('') || '<p class="meta">今日先由三分鐘開始，好唔好？</p>'}</div>
  <div class="boundary">${BOUND}</div>`;
}

/* ── 手冊 ── */
function viewManual() {
  return `<div class="section-title"><h2>使用手冊</h2><small>我一步一步話你知</small></div>
  ${[['點樣開始','揀「自我修習」或者「實踐引導」，撳開始，跟住我把聲就得。'],
     ['呼吸節拍點樣跟','自我催眠或實踐引導開始後，播放器有「開呼吸節拍（語音）」；佢跟真秒數報吸氣、屏息、呼氣，開節拍時旁白會停低，跟完再繼續聽。工具頁亦有獨立呼吸節拍。'],
     ['點樣離線聽','撳「預載全部音檔」，等顯示「離線就緒」，之後飛航模式都聽到。'],
     ['點樣熄屏聽','開始播放後直接鎖屏，唔好掣停；和解鎖畫面一樣繼續播。'],
     ['加去主畫面','用瀏覽器選單揀「加入主畫面」，下次一撳就到。'],
     ['安全喚醒','每次結束或者中途停，我都會帶你安全睜眼返嚟，呢段唔可以跳過。'],
     ['情緒唔舒服','即刻睜眼、踩實地面、飲啖水；需要時搵合適專業人員傾。'],
     ['點解有甲乙丙','甲係有實證，乙係有研究未有共識，丙係象徵性內在探索；我會如實標明。'],
     ['資料喺邊','進度同次數只存喺你部裝置，唔會上傳，亦唔需要 account。']]
    .map(([h,p]) => `<div class="card"><h3>${h}</h3><p>${p}</p></div>`).join('')}`;
}

/* ── 分批預載 T0–T3 ── */
async function startPreload() {
  if (!S.manifest) { toast('預載清單未準備好'); return; }
  if (S.preloadState.in_progress) { toast('我已經載緊，等一陣'); return; }
  if (S.preloadState.ready) { toast('已經離線就緒'); return; }
  S.preloadState.in_progress = true; saveLocal();
  const cache = await caches.open(CACHE);
  const doneSet = new Set(S.preloadState.completed);
  const failed = [];
  const tiers = S.manifest.tiers || [];
  try {
    for (const t of tiers) {
      S.preloadState.current_tier = t.tier; saveLocal();
      for (const entry of t.files) {
        if (doneSet.has(entry.url)) continue;
        try {
          const r = await fetch(entry.url, { cache:'no-cache' });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const b = await r.arrayBuffer();
          await cache.put(entry.url, new Response(b, { headers: { 'Content-Type': entry.kind === 'audio' ? 'audio/mpeg' : 'application/json' } }));
          const hit = await cache.match(entry.url);
          const bb = hit ? await hit.arrayBuffer() : null;
          if (!bb || bb.byteLength !== entry.bytes) throw new Error('bytes mismatch');
          doneSet.add(entry.url); S.preloadState.completed = Array.from(doneSet);
          saveLocal();
        } catch(e) { failed.push(entry.url); }
      }
      if (S.tab === 'tools') render();
    }
    S.preloadState.failed = failed;
    S.preloadState.ready = failed.length === 0 && doneSet.size === S.manifest.total_files;
    S.preloadState.in_progress = false; S.preloadState.updated_at = nowISO(); saveLocal();
    toast(S.preloadState.ready ? '離線就緒，而家冇網都聽到' : '有啲檔案未載好，連返網再撳一次');
    render();
  } catch(e) { S.preloadState.in_progress = false; saveLocal(); toast('預載中斷，返嚟會接着載'); }
}

/* ── 渲染入口 ── */
function render() {
  const views = {
    home:[viewHome,bindHome], masters:[viewMasters,bindMasters], techniques:[viewTechniques,bindTechniques],
    curriculum:[viewCurriculum,bindCurriculum], self:[viewSelf,bindSelf], para:[viewPara,bindPara],
    practice:[viewPractice,bindPractice], tools:[viewTools,bindTools], manual:[viewManual,()=>{}], about:[viewAbout,()=>{}],
  };
  const v = views[S.tab] || views.home;
  $('#main').innerHTML = v[0](); v[1]();
  renderPlayer(); renderNav(); renderTheme();
}

/* ── 啟動 ── */
async function boot() {
  loadAll_local();
  await loadAll();
  S.audio = $('#mainAudio');
  S.audio.addEventListener('ended', () => {
    if (S.state === 'INDUCING') { S.takeWakeRecall = false; enterWake('normal'); }
    else if (S.state === 'WAKE_PLAYING') finishWake();
  });
  S.audio.addEventListener('error', () => { if (S.state === 'INDUCING') enterWake('interrupt'); });
  S.audio.addEventListener('pause', () => { if (S.state === 'INDUCING' && !S.audio.ended) renderPlayer(); });
  S.audio.addEventListener('timeupdate', () => {
    const r = $('#seekRange'); if (r && S.state === 'INDUCING' && S.audio.duration) r.value = Math.round(S.audio.currentTime / S.audio.duration * 100);
    const t = $('#tCur'); if (t) t.textContent = fmt(S.audio.currentTime);
  });
  S.audio.addEventListener('play', () => { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'; renderPlayer(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.audio && S.state === 'INDUCING') ensureMediaSession(S.cur.title, S.cur.sub);
  });
  $('#homeBtn').onclick = () => go('home');
  $('#themeBtn').onclick = () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; saveLocal(); renderTheme(); };
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
}
function loadAll_local() { loadLocal(); }
boot();
