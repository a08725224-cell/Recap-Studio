'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const LS = {
  user: 'rmm_ai_user',
  projects: 'rmm_ai_projects',
  theme: 'rmm_ai_theme',
};

const RES_MAP = { '480p': 480, '720p': 720, '1080p': 1080, '2K': 1440 };
const RATIO_MAP = {
  '9:16': [9, 16], '16:9': [16, 9], '1:1': [1, 1],
  '4:5': [4, 5], '4:3': [4, 3], '21:9': [21, 9],
};
const FILTERS = {
  none: 'none',
  vivid: 'saturate(1.5) contrast(1.1)',
  warm: 'sepia(0.3) saturate(1.3) hue-rotate(-10deg)',
  cool: 'saturate(1.2) hue-rotate(20deg) brightness(1.05)',
  mono: 'grayscale(1) contrast(1.15)',
  cinema: 'contrast(1.2) saturate(1.15) brightness(0.95)',
};
const VOICES = {
  thiha: { pitch: 0.7, rate: 0.95 },
  shwephyu: { pitch: 1.4, rate: 0.9 },
  kyawzaw: { pitch: 1.0, rate: 1.15 },
  nanda: { pitch: 1.2, rate: 0.9 },
};

const state = {
  user: null,
  videoFile: null,
  videoURL: null,
  videoDuration: 0,
  videoWidth: 0,
  videoHeight: 0,
  resultBlob: null,
  resultURL: null,
  generating: false,
  options: {
    ratio: '9:16', resolution: '720p', filter: 'none',
    duration: 30, speed: 1, voice: 'thiha', voiceOn: true,
  },
};

/* ══════ HELPERS ══════ */
function fmtTime(sec) {
  if (!sec || !isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0, n = bytes;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n < 10 ? 1 : 0)} ${u[i]}`;
}
function toast(msg, type = '') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast show ' + type;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.className = 'toast', 2600);
}
function setProgress(pct, text) {
  const p = Math.max(0, Math.min(100, pct));
  $('#progressBar').style.width = p + '%';
  if (text) $('#progressText').textContent = text;
}

/* ══════ AUTH ══════ */
function loadUser() {
  try { state.user = JSON.parse(localStorage.getItem(LS.user) || 'null'); }
  catch { state.user = null; }
}
function saveUser(u) { state.user = u; localStorage.setItem(LS.user, JSON.stringify(u)); }
function clearUser() { state.user = null; localStorage.removeItem(LS.user); }

function showAuth() {
  $('#authScreen').classList.remove('hidden');
  $('#app').classList.add('hidden');
}
function showApp() {
  $('#authScreen').classList.add('hidden');
  $('#app').classList.remove('hidden');
  updateProfile();
  renderProjects();
}
function switchAuthTab(tab) {
  $$('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  $('#loginForm').classList.toggle('active', tab === 'login');
  $('#registerForm').classList.toggle('active', tab === 'register');
}

function bindAuth() {
  $$('.auth-tab').forEach(t => t.addEventListener('click', () => switchAuthTab(t.dataset.tab)));
  $$('.link[data-tab]').forEach(b => b.addEventListener('click', () => switchAuthTab(b.dataset.tab)));
  $$('.eye').forEach(btn => btn.addEventListener('click', () => {
    const inp = $('#' + btn.dataset.eye);
    inp.type = inp.type === 'password' ? 'text' : 'password';
    btn.textContent = inp.type === 'password' ? '👁' : '🙈';
  }));

  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault();
    const email = $('#loginEmail').value.trim();
    const pass = $('#loginPass').value;
    if (!email || !pass) { toast('အားလုံးဖြည့်ပါ', 'err'); return; }
    const stored = JSON.parse(localStorage.getItem(LS.user) || 'null');
    if (stored && (stored.email === email || stored.name === email) && stored.password === pass) {
      saveUser(stored); toast('ကြိုဆိုပါတယ် ' + stored.name, 'ok'); showApp();
    } else if (stored && stored.email === email) {
      toast('စကားဝှက် မှားနေသည်', 'err');
    } else {
      const name = email.split('@')[0] || 'User';
      const u = { name, email, password: pass, joined: Date.now() };
      saveUser(u); toast('အကောင့်အသစ် ဖန်တီးပြီးပါပြီ', 'ok'); showApp();
    }
  });

  $('#registerForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#regName').value.trim();
    const email = $('#regEmail').value.trim();
    const pass = $('#regPass').value;
    const pass2 = $('#regPass2').value;
    if (!name || !email || !pass) { toast('အားလုံးဖြည့်ပါ', 'err'); return; }
    if (pass.length < 4) { toast('စကားဝှက် ၄ လုံးအနည်းဆုံး', 'err'); return; }
    if (pass !== pass2) { toast('စကားဝှက် မတူညီပါ', 'err'); return; }
    saveUser({ name, email, password: pass, joined: Date.now() });
    toast('အကောင့်ဖန်တီးပြီးပါပြီ', 'ok');
    showApp();
  });

  $('#forgotBtn').addEventListener('click', () => toast('စကားဝှက် ပြန်လည်သတ်မှတ်ရန် မကြာမီ ရလာမည်', ''));
  $('#logoutBtn').addEventListener('click', () => { clearUser(); showAuth(); toast('ထွက်ပြီးပါပြီ', ''); });
}

function updateProfile() {
  if (!state.user) return;
  $('#profileName').textContent = state.user.name || 'User';
  $('#profileEmail').textContent = state.user.email || '—';
  $('#profileAvatar').textContent = (state.user.name || 'U')[0].toUpperCase();
}

/* ══════ THEME ══════ */
function initTheme() {
  const saved = localStorage.getItem(LS.theme) || 'dark';
  document.documentElement.dataset.theme = saved;
  $('#themeToggle').textContent = saved === 'dark' ? '🌙' : '☀️';
  $('#themeToggle').addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme;
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem(LS.theme, next);
    $('#themeToggle').textContent = next === 'dark' ? '🌙' : '☀️';
  });
}

/* ══════ NAV ══════ */
function bindNav() {
  $$('.nav-btn').forEach(b => b.addEventListener('click', () => {
    $$('.nav-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    $$('.view').forEach(v => v.classList.remove('active'));
    $('#view-' + b.dataset.view).classList.add('active');
  }));
  $('#menuBtn').addEventListener('click', () => toast('Menu — မကြာမီ', ''));
}

/* ══════ VIDEO UPLOAD ══════ */
function bindUpload() {
  const fi = $('#fileInput');
  $('#pickBtn').addEventListener('click', e => { e.stopPropagation(); fi.click(); });
  $('#uploadDrop').addEventListener('click', () => fi.click());

  fi.addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (f) handleVideoFile(f);
  });

  $('#srcRemove').addEventListener('click', () => {
    state.videoFile = null;
    if (state.videoURL) URL.revokeObjectURL(state.videoURL);
    state.videoURL = null;
    $('#srcCard').classList.add('hidden');
    $('#uploadCard').classList.remove('hidden');
    $('#resultCard').classList.add('hidden');
    $('#autoCard').classList.add('hidden');
    fi.value = '';
  });

  $('#newBtn').addEventListener('click', () => {
    $('#resultCard').classList.add('hidden');
    $('#srcCard').classList.add('hidden');
    $('#uploadCard').classList.remove('hidden');
    state.videoFile = null;
    fi.value = '';
  });
}

function handleVideoFile(file) {
  if (!file.type.startsWith('video/')) { toast('ဗီဒီယိုဖိုင်သာ ရွေးပါ', 'err'); return; }
  state.videoFile = file;
  if (state.videoURL) URL.revokeObjectURL(state.videoURL);
  state.videoURL = URL.createObjectURL(file);

  const v = document.createElement('video');
  v.preload = 'metadata';
  v.src = state.videoURL;
  v.onloadedmetadata = () => {
    state.videoDuration = v.duration || 0;
    state.videoWidth = v.videoWidth || 0;
    state.videoHeight = v.videoHeight || 0;
    $('#srcName').textContent = file.name;
    $('#srcInfo').textContent =
      `${fmtTime(state.videoDuration)} · ${state.videoWidth}×${state.videoHeight} · ${formatBytes(file.size)}`;
    $('#uploadCard').classList.add('hidden');
    $('#srcCard').classList.remove('hidden');

    // ⚡ AUTO RECAP — ရွေးပြီးတာနဲ့ ချက်ချင်း စတင်
    autoRecap();
  };
  v.onerror = () => toast('ဗီဒီယို ဖတ်မရပါ', 'err');
}

/* ══════ OPTIONS BINDING ══════ */
function bindOptions() {
  bindChips('#ratioChips', 'ratio');
  bindChips('#resChips', 'resolution');
  bindChips('#filterChips', 'filter');
  bindChips('#voiceChips', 'voice');

  $('#durationRange').addEventListener('input', e => {
    state.options.duration = +e.target.value;
    $('#durationVal').textContent = e.target.value + 's';
  });
  $('#speedRange').addEventListener('input', e => {
    state.options.speed = +e.target.value;
    $('#speedVal').textContent = e.target.value + 'x';
  });
  $('#voiceToggle').addEventListener('change', e => {
    state.options.voiceOn = e.target.checked;
  });
}
function bindChips(sel, key) {
  $$(sel + ' .chip').forEach(c => c.addEventListener('click', () => {
    $$(sel + ' .chip').forEach(x => x.classList.remove('active'));
    c.classList.add('active');
    state.options[key] = c.dataset[key];
  }));
}

/* ══════ AUTO RECAP ENGINE ══════ */
async function autoRecap() {
  if (!state.videoFile || state.generating) return;
  state.generating = true;

  $('#autoCard').classList.remove('hidden');
  $('#resultCard').classList.add('hidden');
  $('#autoTitle').textContent = 'Auto Recap လုပ်နေသည်...';
  setProgress(5, 'ဗီဒီယို ဖတ်နေသည်...');

  try {
    // 1. Determine output size
    const [rw, rh] = RATIO_MAP[state.options.ratio];
    const targetH = RES_MAP[state.options.resolution];
    const targetW = Math.round(targetH * rw / rh);
    const W = Math.max(2, targetW - (targetW % 2));
    const H = Math.max(2, targetH - (targetH % 2));

    setProgress(15, 'Frame များ ပြင်ဆင်နေသည်...');

    // 2. Load video element
    const video = document.createElement('video');
    video.src = state.videoURL;
    video.muted = true;
    video.playsInline = true;
    await new Promise((res, rej) => {
      video.onloadeddata = res;
      video.onerror = rej;
    });

    const srcDur = video.duration || 0;
    const takeDur = Math.min(state.options.duration, srcDur / state.options.speed);
    const outDur = takeDur / state.options.speed;

    // 3. Setup canvas + recorder
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    let stream;
    try {
      stream = canvas.captureStream(30);
    } catch (e) {
      throw new Error('Canvas capture not supported');
    }

    // Add audio track if available
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const srcNode = ac.createMediaElementSource(video);
      const dest = ac.createMediaStreamDestination();
      srcNode.connect(dest);
      srcNode.connect(ac.destination);
      dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    } catch (e) { /* audio optional */ }

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : (MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : '');
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 4_000_000 } : undefined);
    const chunks = [];
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };

    const recPromise = new Promise(res => { recorder.onstop = res; });
    recorder.start();

    // 4. Draw loop
    setProgress(25, 'Recap ဖန်တီးနေသည်...');
    video.currentTime = 0;
    await new Promise(r => { video.onseeked = r; video.currentTime = 0; });

    const filter = FILTERS[state.options.filter] || 'none';
    const startT = performance.now();
    let rafId = null;

    const drawFrame = () => {
      if (video.ended || video.currentTime >= takeDur) {
        cancelAnimationFrame(rafId);
        return;
      }
      // Cover-fit draw
      const vw = video.videoWidth, vh = video.videoHeight;
      if (vw && vh) {
        const scale = Math.max(W / vw, H / vh);
        const dw = vw * scale, dh = vh * scale;
        const dx = (W - dw) / 2, dy = (H - dh) / 2;
        ctx.filter = filter;
        ctx.drawImage(video, dx, dy, dw, dh);
        ctx.filter = 'none';
      }
      const elapsed = (performance.now() - startT) / 1000;
      const pct = 25 + Math.min(65, (elapsed / Math.max(0.1, outDur)) * 65);
      setProgress(pct, `Recap ဖန်တီးနေသည်... ${Math.round(pct)}%`);
      rafId = requestAnimationFrame(drawFrame);
    };

    video.playbackRate = state.options.speed;
    await video.play().catch(() => {});
    drawFrame();

    // Wait for duration or end
    await new Promise(res => {
      const timeout = setTimeout(res, outDur * 1000 + 800);
      video.onended = () => { clearTimeout(timeout); res(); };
    });

    setProgress(92, 'ဖိုင်ချုံ့နေသည်...');
    recorder.stop();
    await recPromise;

    // 5. Build blob
    const blob = new Blob(chunks, { type: 'video/webm' });
    if (!blob.size) throw new Error('Empty result');

    if (state.resultURL) URL.revokeObjectURL(state.resultURL);
    state.resultBlob = blob;
    state.resultURL = URL.createObjectURL(blob);

    setProgress(100, 'ပြီးဆုံးပါပြီ ✅');
    $('#autoTitle').textContent = 'Recap ပြီးဆုံးပါပြီ ✅';

    // 6. Show result
    $('#resultVideo').src = state.resultURL;
    $('#resultCard').classList.remove('hidden');
    $('#resultCard').scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    // 7. Save project meta
    saveProject({
      name: state.videoFile.name,
      size: blob.size,
      ratio: state.options.ratio,
      resolution: state.options.resolution,
      created: Date.now(),
    });

    toast('Recap ပြီးဆုံးပါပြီ ✅', 'ok');
  } catch (err) {
    console.error(err);
    setProgress(0, 'မအောင်မြင်ပါ');
    $('#autoTitle').textContent = '❌ Recap မအောင်မြင်ပါ';
    toast('Recap မအောင်မြင်ပါ: ' + (err.message || 'unknown'), 'err');
  } finally {
    state.generating = false;
  }
}

/* ══════ RESULT ACTIONS ══════ */
function bindResult() {
  $('#downloadBtn').addEventListener('click', () => {
    if (!state.resultBlob) return;
    const a = document.createElement('a');
    a.href = state.resultURL;
    a.download = `recap-${Date.now()}.webm`;
    a.click();
    toast('Download စတင်နေသည်...', 'ok');
  });

  $('#shareBtn').addEventListener('click', async () => {
    if (!state.resultBlob) return;
    try {
      const file = new File([state.resultBlob], `recap-${Date.now()}.webm`, { type: 'video/webm' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Recap MM AI' });
      } else {
        toast('Share မရနိုင်ပါ — Download ကို သုံးပါ', '');
      }
    } catch (e) { /* cancelled */ }
  });
}

/* ══════ PROJECTS ══════ */
function saveProject(p) {
  const list = JSON.parse(localStorage.getItem(LS.projects) || '[]');
  list.unshift(p);
  localStorage.setItem(LS.projects, JSON.stringify(list.slice(0, 30)));
  renderProjects();
}
function renderProjects() {
  const list = JSON.parse(localStorage.getItem(LS.projects) || '[]');
  const el = $('#projectsList');
  if (!list.length) {
    el.innerHTML = '<div class="empty-state">📭 Project မရှိသေးပါ</div>';
    return;
  }
  el.innerHTML = list.map(p => `
    <div class="project-item">
      <div class="project-thumb">🎬</div>
      <div class="project-meta">
        <strong>${escapeHtml(p.name || 'Recap')}</strong>
        <span>${p.ratio} · ${p.resolution} · ${formatBytes(p.size)}</span>
      </div>
    </div>
  `).join('');
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/* ══════ INIT ══════ */
function init() {
  initTheme();
  bindAuth();
  bindNav();
  bindUpload();
  bindOptions();
  bindResult();
  loadUser();
  if (state.user) showApp(); else showAuth();
}

document.addEventListener('DOMContentLoaded', init);
