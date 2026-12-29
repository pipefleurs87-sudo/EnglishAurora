/* English Aurora — 2.5D sky engine (adapted from ui-lab/aurora-landing.js v2)
   Changes: TEMAS comes from window.EA_DATA (embedded, zero fetch),
   the panel links to the REAL Lesson/Practice/Test pages with wave A/B/C pills,
   HUD shows Aurora Essence. All UI in English. */
'use strict';

const ROOT_PREFIX = (window.location.pathname.includes('/englishaurora/')) ? '../' : '';

const TEMAS = (window.EA_DATA.index || []).map(t => ({
  id: t.id, base: t.base, area: t.area, level: t.level, title: t.title,
  meta: t.meta, chips: t.chips, waves: t.waves || ['a']
}));

/* ---------- student telemetry state (Firebase — strict isolation) ---------- */
let studentToken = null;
let studentData = null;
const studentBest = {};
const studentLast = {};
const studentCounts = {};
const studentPending = new Set();
const studentPendingTaskId = {};
const studentCompleted = new Set();
let isStudentMode = false;

/* ---------- Spaced-Reinforcement & Star Lifecycle Protocol (parity with aula/galaxia.html) ---------- */
const FRESH_OK = 15, FRESH_COLD = 45, FRESH_FLOOR = 0.18;
function freshFactor(days) {
  if (days == null || days <= FRESH_OK) return 1;
  if (days >= FRESH_COLD) return FRESH_FLOOR;
  return 1 - (days - FRESH_OK) / (FRESH_COLD - FRESH_OK) * (1 - FRESH_FLOOR);
}
function freshLabelEn(days) {
  if (days == null) return '';
  if (days < 1) return 'lit today ✨';
  if (days <= FRESH_OK) return `fresh (${Math.max(1, Math.round(days))}d ago)`;
  const d = Math.round(days);
  if (days < FRESH_COLD) return `${d}d ago · cooling down`;
  return `⟳ ${d}d ago · reinforcement due`;
}

function getStarMeta(tId) {
  if (isStudentMode) {
    // STRICT ISOLATION: Never read device localStorage in student mode
    const hasBest = (tId in studentBest);
    const isCompletedOnly = !hasBest && studentCompleted.has(tId);
    const score = hasBest ? studentBest[tId] : (isCompletedOnly ? 75 : null);
    const isPending = studentPending.has(tId);
    const lastMs = (tId in studentLast) ? studentLast[tId] : null;
    const days = lastMs != null ? Math.max(0, (Date.now() - lastMs) / 86400000) : null;
    const attempts = studentCounts[tId] || (isCompletedOnly ? 1 : 0);

    let rawState = 'apagada';
    if (score != null) {
      if (score >= 85) rawState = 'supernova';
      else if (score >= 75) rawState = 'brillante';
      else rawState = 'tenue';
    }
    const wasLit = (rawState === 'supernova' || rawState === 'brillante');
    const reinforcementDue = wasLit && ((days != null && days >= FRESH_COLD) || isPending);
    const state = reinforcementDue ? 'refuerzo' : rawState;
    const fresh = (score == null) ? 1 : (reinforcementDue ? FRESH_FLOOR : freshFactor(days));
    const justLit = !reinforcementDue && wasLit && days != null && days < 1.2;
    const reviewed = !reinforcementDue && wasLit && attempts > 1;
    return { state, rawState, score, isCompletedOnly, isPending, days, fresh, attempts, reinforcementDue, justLit, reviewed };
  }

  let st = null;
  if (window.EAAuroraMethod) {
    st = window.EAAuroraMethod.getStarVisualState(tId);
  }
  return {
    state: st, rawState: st || 'apagada', score: null, isCompletedOnly: false,
    isPending: false, days: null, fresh: 1, attempts: 0,
    reinforcementDue: false, justLit: false, reviewed: (st === 'supernova' || st === 'brillante')
  };
}

function getStarState(tId){
  return getStarMeta(tId).state;
}

/* ---------- utilities ---------- */
function rnd(seed){ const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
const lerp = (a,b,t)=>a+(b-a)*t;
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------- communicative skills (transversal filter lenses) ---------- */
const SKILLS = [
  { key:'speaking',   label:'Speaking',   hue:'#8FF2D2',
    desc:'Speaking filter: highlighting every unique topic star that trains spoken fluency & conversation.' },
  { key:'listening',  label:'Listening',  hue:'#9DF2DF',
    desc:'Listening filter: highlighting every unique topic star with native audio & comprehension.' },
  { key:'reading',    label:'Reading',    hue:'#BFE8FF',
    desc:'Reading filter: highlighting every unique topic star with contextual reading passages.' },
  { key:'writing',    label:'Writing',    hue:'#FFE9B0',
    desc:'Writing filter: highlighting every unique topic star that builds written precision & production.' },
  { key:'grammar',    label:'Grammar',    hue:'#E3C8FF',
    desc:'Grammar filter: highlighting the structural stars across all CEFR clusters.' },
  { key:'vocabulary', label:'Vocabulary', hue:'#FFC9D9',
    desc:'Vocabulary filter: highlighting lexical & idiomatic stars across the sky.' },
];
const LVL_COLOR = {A1:'#BFE8FF',A2:'#9DF2DF',B1:'#FFE9B0',B2:'#E3C8FF',C1:'#FFC9D9'};
const LEVEL_SECTORS = {
  A1: { label:'A1 · Foundations', cx:648,  cy:665, zoom:1.72, hue:'#BFE8FF' },
  A2: { label:'A2 · Waystage',    cx:1260, cy:670, zoom:2.05, hue:'#9DF2DF' },
  B1: { label:'B1 · Threshold',   cx:1655, cy:665, zoom:1.95, hue:'#FFE9B0' },
  B2: { label:'B2 · Vantage',     cx:2185, cy:655, zoom:1.78, hue:'#E3C8FF' },
  C1: { label:'C1 · Mastery',     cx:2722, cy:665, zoom:1.98, hue:'#FFC9D9' }
};

/* ---------- Hierarchical Thematic Clusters (1 Topic = 1 Unique Star, Anchor + Subordinates) ---------- */
const CLUSTERS = [
  { id:'a1-identity',      level:'A1', label:'Identity & Nouns',          cx:435,  cy:485, anchorId:'a1-review-identity-01',      hue:'#BFE8FF',
    match: id => /^a1-(review-identity|introducing|greetings|to-be|pronouns|object-pronouns|family|articles|plural|demonstratives|adjectives|numbers|have-got)/.test(id) },
  { id:'a1-present',       level:'A1', label:'Present & Questions',       cx:460,  cy:855, anchorId:'a1-review-present-simple-01',hue:'#BFE8FF',
    match: id => /^a1-(review-present-simple|present-simple|present-continuous|wh-questions)/.test(id) },
  { id:'a1-modals',        level:'A1', label:'Modals, Time & Space',      cx:850,  cy:485, anchorId:'a1-review-modals-preps-01',  hue:'#BFE8FF',
    match: id => /^a1-(review-modals-preps|modal-|imperatives|prepositions-)/.test(id) },
  { id:'a1-relatives',     level:'A1', label:'Defining World',            cx:865,  cy:830, anchorId:'a1-review-grand-01',         hue:'#BFE8FF',
    match: id => /^a1-(relative-clauses|review-grand)/.test(id) || id.startsWith('a1-') },

  { id:'a2-past',          level:'A2', label:'Past Narratives',           cx:1255, cy:515, anchorId:'a2-past-simple-narrative-01',hue:'#9DF2DF',
    match: id => /^a2-(verb-to-be-past|past-)/.test(id) },
  { id:'a2-world',         level:'A2', label:'World & Future',            cx:1265, cy:825, anchorId:'a2-review-grand-01',         hue:'#9DF2DF',
    match: id => id.startsWith('a2-') },

  { id:'b1-perfect',       level:'B1', label:'Perfect Timelines',         cx:1645, cy:505, anchorId:'b1-present-perfect-vs-past-simple-01', hue:'#FFE9B0',
    match: id => /^b1-(present-perfect|past-perfect)/.test(id) },
  { id:'b1-structures',    level:'B1', label:'Modality & Voice',          cx:1665, cy:825, anchorId:'b1-review-grand-01',         hue:'#FFE9B0',
    match: id => id.startsWith('b1-') },

  { id:'b2-phrasals',      level:'B2', label:'Phrasal Verbs',             cx:2065, cy:470, anchorId:'b2-phrasal-verbs-get-01',    hue:'#E3C8FF',
    match: id => /^b2-phrasal-verbs/.test(id) },
  { id:'b2-hypotheticals', level:'B2', label:'Deduction & Hypotheticals', cx:2095, cy:830, anchorId:'b2-mixed-conditionals-01',   hue:'#E3C8FF',
    match: id => /^b2-(modals-|third-conditional|mixed-conditionals|wish-|reported-speech|causative)/.test(id) },
  { id:'b2-discourse',     level:'B2', label:'Idioms & Discourse',        cx:2390, cy:650, anchorId:'b2-linkers-01',              hue:'#E3C8FF',
    match: id => id.startsWith('b2-') },

  { id:'c1-syntax',        level:'C1', label:'Emphasis & Syntax',         cx:2715, cy:505, anchorId:'c1-inversion-01',            hue:'#FFC9D9',
    match: id => /^c1-(inversion|cleft|emphatic|participle|ellipsis|gerund-clauses)/.test(id) },
  { id:'c1-nuance',        level:'C1', label:'Register & Nuance',         cx:2730, cy:825, anchorId:'c1-register-style-01',       hue:'#FFC9D9',
    match: () => true }
];

/* ---------- world: 1 unique star per curriculum topic ---------- */
const stars = [];
const starById = {};
CLUSTERS.forEach(c => { c.topics = []; c.stars = []; c.anchorStar = null; });

TEMAS.forEach(t => {
  const cluster = CLUSTERS.find(c => c.level === t.level && c.match(t.id)) || CLUSTERS[CLUSTERS.length - 1];
  cluster.topics.push(t);
});

CLUSTERS.forEach((c, ci) => {
  const list = c.topics;
  if (!list.length) return;
  let anchorTopic = list.find(t => t.id === c.anchorId) || list[0];
  const subs = list.filter(t => t !== anchorTopic);

  const mkStar = (t, wx, wy, isAnchor, idx) => {
    const cleanChips = (t.chips || []).map(ch => ch.trim()).filter(Boolean);
    const primarySkill = cleanChips[0] || 'grammar';
    const stObj = {
      data: t,
      skill: primarySkill,
      skills: cleanChips,
      lv: t.level,
      cluster: c,
      isAnchor: isAnchor,
      wx: wx,
      wy: wy,
      size: isAnchor ? 2.85 : (1.95 + rnd(idx * 31 + ci * 17) * 1.15),
      phase: rnd(idx * 47 + ci * 29) * 6.28,
      lit: 0
    };
    stars.push(stObj);
    starById[t.id] = stObj;
    c.stars.push(stObj);
    return stObj;
  };

  c.anchorStar = mkStar(anchorTopic, c.cx, c.cy, true, 0);

  if (subs.length <= 8) {
    const baseR = 64 + subs.length * 6.2;
    c.radius = baseR;
    c.ring1 = [];
    c.ring2 = [];
    subs.forEach((t, i) => {
      const ang = -Math.PI / 2 + (i / subs.length) * Math.PI * 2 + (ci % 2 ? 0.22 : -0.18);
      const jr = (rnd(i * 19 + ci * 7) - 0.5) * 12;
      const wx = c.cx + Math.cos(ang) * (baseR + jr) * 1.12;
      const wy = c.cy + Math.sin(ang) * (baseR + jr) * 0.86;
      c.ring1.push(mkStar(t, wx, wy, false, i + 1));
    });
  } else {
    const innerCount = 5;
    const outerCount = subs.length - innerCount;
    const r1 = 66, r2 = 126;
    c.radius = r2;
    c.ring1 = [];
    c.ring2 = [];
    subs.slice(0, innerCount).forEach((t, i) => {
      const ang = -Math.PI / 2 + (i / innerCount) * Math.PI * 2;
      const wx = c.cx + Math.cos(ang) * r1 * 1.1;
      const wy = c.cy + Math.sin(ang) * r1 * 0.86;
      c.ring1.push(mkStar(t, wx, wy, false, i + 1));
    });
    subs.slice(innerCount).forEach((t, i) => {
      const ang = -Math.PI / 2 + (Math.PI / outerCount) + (i / outerCount) * Math.PI * 2;
      const jr = (rnd(i * 23 + ci * 11) - 0.5) * 10;
      const wx = c.cx + Math.cos(ang) * (r2 + jr) * 1.12;
      const wy = c.cy + Math.sin(ang) * (r2 + jr) * 0.86;
      c.ring2.push(mkStar(t, wx, wy, false, innerCount + i + 1));
    });
  }
});

/* Inter-cluster capstone bridges inside each CEFR level */
const CAPSTONE_LINKS = [
  ['a1-review-identity-01', 'a1-review-grand-01'],
  ['a1-review-present-simple-01', 'a1-review-grand-01'],
  ['a1-review-modals-preps-01', 'a1-review-grand-01'],
  ['a2-past-simple-narrative-01', 'a2-review-grand-01'],
  ['b1-present-perfect-vs-past-simple-01', 'b1-review-grand-01'],
  ['b2-phrasal-verbs-get-01', 'b2-linkers-01'],
  ['b2-mixed-conditionals-01', 'b2-linkers-01'],
  ['c1-inversion-01', 'c1-register-style-01']
];

SKILLS.forEach(sk => {
  sk.count = stars.filter(s => s.skills.includes(sk.key)).length;
});

const WORLD = { w: 3120, h: 1480, cx: 1580, cy: 675 };

/* ---------- canvas ---------- */
const cv = document.getElementById('sky');
const ctx = cv.getContext('2d');
let W=0, H=0, DPR=1;
function resize(){
  DPR = Math.min(window.devicePixelRatio||1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = W*DPR; cv.height = H*DPR;
  cv.style.width = W+'px'; cv.style.height = H+'px';
  ctx.setTransform(DPR,0,0,DPR,0,0);
}
resize(); addEventListener('resize', resize);

/* ---------- photorealistic backgrounds ---------- */
const sky1 = new Image(); sky1.src = ROOT_PREFIX + 'assets/cielo-profundo.jpg';
const sky2 = new Image(); sky2.src = ROOT_PREFIX + 'assets/cielo-dorado.jpg';

/* ---------- procedural starfield ---------- */
const bgStars = [];
for(let i=0;i<420;i++){
  bgStars.push({ x: rnd(i*3)*(WORLD.w+400)-200, y: rnd(i*5+99)*(WORLD.h+300)-150,
    z: 0.3 + rnd(i*7)*0.55, s: 0.5 + rnd(i*11)*1.25, ph: rnd(i*17)*6.28 });
}
const glow = document.createElement('canvas'); glow.width=glow.height=64;
(function(){ const g=glow.getContext('2d');
  const gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(.22,'rgba(220,245,255,.55)');
  gr.addColorStop(1,'rgba(180,230,255,0)');
  g.fillStyle=gr; g.fillRect(0,0,64,64);
})();

/* ---------- camera & state ---------- */
function fitZoom(){ return Math.min(W/WORLD.w, H/WORLD.h) * 0.90; }
const cam = { x:WORLD.cx, y:WORLD.cy, z:fitZoom(), tx:WORLD.cx, ty:WORLD.cy, tz:fitZoom() };
let dawn = 0, dawnT = 0;
let mouse = {x:-999,y:-999, wx:-999, wy:-999};
let hovered = null, selected = null, activeSkill = null;
let meteor = null, nextMeteor = performance.now()+4000;
let drag = null;

const $ = id => document.getElementById(id);

/* ---------- Aurora Essence & Lit Stars (HUD) ---------- */
function esenciaTotal(){ return parseInt(localStorage.getItem('esenciaAurora')||'0',10); }
function pintarEsencia(){
  if (isStudentMode) return; // Student HUD is owned exclusively by Firestore telemetry
  let litTxt = '';
  if (window.EAAuroraMethod && TEMAS.length) {
    const sum = window.EAAuroraMethod.getSummary(TEMAS.map(t => t.id));
    litTxt = `★ ${sum.lit}/${sum.total}  ·  `;
  }
  $('esencia').textContent = `${litTxt}✦ ${esenciaTotal()} ESSENCE`;
}
pintarEsencia();
addEventListener('storage', pintarEsencia);
addEventListener('focus', pintarEsencia);

/* ---------- CEFR rail ---------- */
const LEVELS = ['A1','A2','B1','B2','C1'];
let activeLevel = null;
LEVELS.forEach(lv => {
  const n = TEMAS.filter(t=>t.level===lv).length;
  const el = document.createElement('button');
  el.className = 'level-item'; el.dataset.level = lv;
  el.innerHTML = `${lv} <span>${n}</span>`;
  el.addEventListener('click', ()=> selectLevel(activeLevel===lv ? null : lv));
  $('levels').appendChild(el);
});
function selectLevel(lv){
  activeLevel = lv;
  document.querySelectorAll('.level-item').forEach(e=>e.classList.toggle('on', e.dataset.level===lv));
  if(lv){
    const n = TEMAS.filter(t=>t.level===lv).length;
    const sec = LEVEL_SECTORS[lv];
    if (sec) { cam.tx = sec.cx; cam.ty = sec.cy; cam.tz = fitZoom() * sec.zoom; }
    skillDesc.textContent = `${sec ? sec.label : ('Level ' + lv)}: ${n} unique stars organized in thematic clusters.`;
    say(`<b>Level ${lv}</b>: ${n} stars grouped into clusters. Master subordinate stars to illuminate the entire cluster!`);
  } else {
    cam.tx = WORLD.cx; cam.ty = WORLD.cy; cam.tz = fitZoom();
    skillDesc.textContent = `${TEMAS.length} unique stars across 5 CEFR sectors. Filter by skill below or touch any star.`;
  }
}
const tip=$('tip'), bubble=$('bubble'), btxt=$('bubble-txt');

const AURORA_STATES = { 
  saludo: ROOT_PREFIX + 'assets/aurora.png', 
  explicando: ROOT_PREFIX + 'assets/aurora-explicando.png',
  celebrando: ROOT_PREFIX + 'assets/aurora-celebrando.png', 
  corrigiendo: ROOT_PREFIX + 'assets/aurora-corrigiendo.png' 
};
Object.values(AURORA_STATES).forEach(u=>{ const i=new Image(); i.src=u; });
function setAurora(state){
  const el = $('aurora-img');
  if(!el || el.dataset.s===state) return;
  el.dataset.s = state;
  el.style.opacity = 0;
  setTimeout(()=>{ el.src = AURORA_STATES[state]; el.style.opacity = 1; }, 380);
}
function say(txt){
  bubble.classList.remove('minimized');
  bubble.classList.remove('show');
  setTimeout(()=>{ btxt.innerHTML = txt; bubble.classList.add('show'); }, 260);
}
if ($('aurora-img')) {
  $('aurora-img').title = 'Click Aurora to toggle message bubble';
  $('aurora-img').addEventListener('click', () => {
    bubble.classList.toggle('minimized');
  });
}

/* ---------- skills carousel ---------- */
const skillsBar = $('skills'), skillDesc = $('skill-desc');
SKILLS.forEach(sk => {
  const el = document.createElement('button');
  el.className = 'skill-item'; el.dataset.skill = sk.key;
  el.innerHTML = `${sk.label} <span>${sk.count}</span>`;
  el.addEventListener('click', ()=> selectSkill(sk.key === (activeSkill&&activeSkill.key) ? null : sk.key));
  skillsBar.appendChild(el);
});
function selectSkill(key){
  if(!key){
    activeSkill = null;
    if (activeLevel && LEVEL_SECTORS[activeLevel]) {
      const sec = LEVEL_SECTORS[activeLevel];
      cam.tx = sec.cx; cam.ty = sec.cy; cam.tz = fitZoom() * sec.zoom;
    } else {
      cam.tx = WORLD.cx; cam.ty = WORLD.cy; cam.tz = fitZoom();
    }
    skillDesc.textContent = `${TEMAS.length} unique stars across 5 CEFR sectors. Filter by skill below or touch any star.`;
    document.querySelectorAll('.skill-item').forEach(e=>e.classList.remove('on'));
    return;
  }
  const sk = SKILLS.find(s=>s.key===key);
  activeSkill = sk;
  skillDesc.textContent = sk.desc;
  document.querySelectorAll('.skill-item').forEach(e=>e.classList.toggle('on', e.dataset.skill===key));
  say(`<b>${sk.label} lens</b>: highlighting <b>${sk.count}</b> unique stars that train ${sk.label.toLowerCase()} across all clusters.`);
}

/* ---------- interaction ---------- */
addEventListener('mousemove', e=>{
  mouse.x=e.clientX; mouse.y=e.clientY;
  mouse.wx = cam.x + (mouse.x - W/2)/cam.z;
  mouse.wy = cam.y + (mouse.y - H/2)/cam.z;
  if(drag){ cam.tx = clamp(cam.tx - (e.clientX-drag.x)/cam.z, 300, WORLD.w-300);
            cam.ty = clamp(cam.ty - (e.clientY-drag.y)/cam.z, 200, WORLD.h-200);
            drag = {x:e.clientX, y:e.clientY}; }
});
cv.addEventListener('mousedown', e=>{ drag = {x:e.clientX, y:e.clientY, moved:false}; });
addEventListener('mouseup', ()=>{ drag=null; });
addEventListener('wheel', e=>{
  if(document.body.classList.contains('zoomed')) return;
  const f = e.deltaY>0 ? .92 : 1.087;
  cam.tz = clamp(cam.tz*f, fitZoom(), fitZoom()*4.5);
}, {passive:true});
addEventListener('click', e=>{
  if(e.target.closest('.panel,.hud,.aurora,.skills-bar,.levels-rail')) return;
  if(hovered && !selected){ openStar(hovered); }
  else if(!hovered && selected){ closeStar(); }
});

/* ---------- panel: waves + Lesson/Practice/Test ---------- */
const WAVE_SUFFIX = { a:'01', b:'02', c:'03' };
const WAVE_NOTE = {
  a:'The original foundational sequence.',
  b:'Wave B — 100% English Masterclass (RPG framing, cast dialogue, neural audio & printable PDF).',
  c:'Wave C — Spoken roleplay (still being forged).'
};
let panelWave = 'a';

function pageURL(topicId, wave, kind){ /* kind: leccion | preview | evaluacion */
  if (wave === 'b') {
    if (kind === 'leccion') {
      return ROOT_PREFIX + 'leccion/' + topicId + '-wave-b.html';
    }
    return ROOT_PREFIX + kind + '/' + topicId + '.html';
  }
  return ROOT_PREFIX + kind + '/' + topicId + '.html';
}
function wirePanelButtons(){
  if(!selected) return;
  const topicId = selected.data.id;
  const isWaveB = (panelWave === 'b');
  if (isStudentMode && studentToken) {
    const pendTid = studentPendingTaskId[topicId] || '';
    const tareaQ = pendTid ? `&tarea=${encodeURIComponent(pendTid)}` : '';
    $('btn-practice').href = `${ROOT_PREFIX}aula/ejercicio.html?t=${encodeURIComponent(studentToken)}&tema=${encodeURIComponent(topicId)}${tareaQ}`;
    $('btn-practice').innerHTML = '✎&nbsp;&nbsp;Practice (Record Score)';
    $('btn-lesson').href   = isWaveB ? `${ROOT_PREFIX}leccion/${topicId}-wave-b.html?t=${encodeURIComponent(studentToken)}${tareaQ}` : `${ROOT_PREFIX}leccion/${topicId}.html?t=${encodeURIComponent(studentToken)}${tareaQ}`;
    $('btn-lesson').innerHTML = isWaveB ? '▶&nbsp;&nbsp;Lesson (Wave B Masterclass)' : '▶&nbsp;&nbsp;Lesson';
    $('btn-test').href     = `${ROOT_PREFIX}evaluacion/${topicId}.html?t=${encodeURIComponent(studentToken)}${tareaQ}`;
  } else {
    $('btn-lesson').href   = pageURL(topicId, panelWave, 'leccion');
    $('btn-lesson').innerHTML = isWaveB ? '▶&nbsp;&nbsp;Lesson (Wave B Masterclass)' : '▶&nbsp;&nbsp;Lesson';
    $('btn-practice').href = pageURL(topicId, panelWave, 'preview');
    $('btn-practice').innerHTML = '✎&nbsp;&nbsp;Practice';
    $('btn-test').href     = pageURL(topicId, panelWave, 'evaluacion');
  }
  $('wave-note').textContent = WAVE_NOTE[panelWave] || '';
  document.querySelectorAll('#p-waves .wave-pill').forEach(p=>
    p.classList.toggle('on', p.dataset.wave===panelWave));
}
function buildWavePills(){
  const box = $('p-waves'); box.innerHTML = '';
  const waves = selected.data.waves || ['a', 'b'];
  ['a','b','c'].forEach(w => {
    const b = document.createElement('button');
    const isAvailable = waves.includes(w) && w !== 'c'; // Keep C empty/locked for now as requested
    b.className = 'wave-pill' + (isAvailable ? '' : ' locked');
    b.dataset.wave = w;
    b.textContent = w.toUpperCase();
    b.title = isAvailable ? WAVE_NOTE[w] : 'Wave ' + w.toUpperCase() + ' — coming soon in next expansion';
    b.addEventListener('click', ()=>{
      if (!isAvailable) return;
      panelWave = w;
      wirePanelButtons();
    });
    box.appendChild(b);
  });
}

function openStar(s, targetWave){
  selected = s;
  cam.tx = s.wx; cam.ty = s.wy; cam.tz = fitZoom()*5.2;
  dawnT = 1;
  document.body.classList.add('zoomed');
  $('p-area').textContent = `${s.data.level} · ${s.cluster ? s.cluster.label : s.data.area} · ${s.data.area}`;
  $('p-title').textContent = s.data.title;
  $('p-meta').textContent = String(s.data.meta || '')
    .replace(/senda completa/gi, 'full sequence')
    .replace(/duelo final/gi, 'final test')
    .replace(/práctica guiada/gi, 'guided practice');
  $('p-chips').innerHTML = (s.data.chips||[]).map(c=>`<span class="chip">${c}</span>`).join('');

  // Render 5-step Aurora Method checklist inside star panel (strictly isolated in student mode)
  const routeBox = $('p-aurora-route');
  if (routeBox && window.EAAuroraMethod) {
    if (isStudentMode && studentToken) {
      const meta = getStarMeta(s.data.id);
      const isLit = meta.state === 'supernova' || meta.state === 'brillante';
      const tokParam = encodeURIComponent(studentToken);
      const pendTid = studentPendingTaskId[s.data.id] || '';
      const tareaParam = pendTid ? `&tarea=${encodeURIComponent(pendTid)}` : '';
      const pillsHtml = window.EAAuroraMethod.STEPS.map(st => {
        let u = st.url(s.data.id, ROOT_PREFIX);
        if (st.key === 'practica') {
          u = `${ROOT_PREFIX}aula/ejercicio.html?t=${tokParam}&tema=${encodeURIComponent(s.data.id)}${tareaParam}`;
        } else {
          u += (u.indexOf('?') === -1 ? '?' : '&') + `t=${tokParam}` + ((st.key === 'aprueba' || st.key === 'entiende') ? tareaParam : '');
        }
        const cls = isLit && st.key === 'aprueba' ? ' done' : (!isLit && st.key === 'practica' ? ' next' : '');
        return `<a class="p-ar-pill${cls}" href="${u}">${st.num}. ${st.labelEn}</a>`;
      }).join('');
      routeBox.innerHTML =
        `<div class="p-ar-head"><span>★ Star Route</span><span>${isLit ? '★ LIT' : (meta.reinforcementDue ? '⟳ REINFORCE' : '5 STEPS')}</span></div>` +
        `<div class="p-ar-steps">${pillsHtml}</div>`;
    } else {
      const prog = window.EAAuroraMethod.getTopicProgress(s.data.id);
      const nextStep = window.EAAuroraMethod.getNextStep(s.data.id, null);
      const pillsHtml = window.EAAuroraMethod.STEPS.map(st => {
        const done = !!prog.done[st.key];
        const isNext = nextStep && nextStep.key === st.key;
        const cls = done ? ' done' : (isNext ? ' next' : '');
        return `<a class="p-ar-pill${cls}" href="${st.url(s.data.id, ROOT_PREFIX)}">${done ? '✓ ' : (st.num + '. ')}${st.labelEn}</a>`;
      }).join('');
      routeBox.innerHTML =
        `<div class="p-ar-head"><span>★ Aurora Method</span><span>${prog.completedCount}/5 ${prog.lit ? '· LIT' : ''}</span></div>` +
        `<div class="p-ar-steps">${pillsHtml}</div>`;
    }
  }

  const sBox = $('p-student-box');
  if (sBox) {
    if (isStudentMode) {
      sBox.style.display = 'block';
      const meta = getStarMeta(s.data.id);
      const badgeEl = $('p-student-badge');
      const scoreEl = $('p-student-score');
      const pendEl = $('p-student-pend');
      const freshNote = meta.days != null ? ` · <span style="font-weight:400;color:#5E7276;">${freshLabelEn(meta.days)}</span>` : '';

      if (pendEl) {
        pendEl.style.display = (meta.isPending || meta.reinforcementDue) ? 'block' : 'none';
        pendEl.textContent = meta.reinforcementDue
          ? (meta.isPending ? '⟳ Reinforcement Quest Assigned — complete to reignite star' : '⟳ Reinforcement Due (45+ days) — practice to reignite star')
          : '📌 Assigned Quest by Felipe';
      }

      if (meta.reinforcementDue) {
        badgeEl.textContent = 'REINFORCE ⟳';
        badgeEl.style.background = 'rgba(244,162,97,.25)';
        badgeEl.style.color = '#B45309';
        scoreEl.innerHTML = `Previous Best: <b>${meta.score}%</b> · Star dimmed until reinforced${freshNote}`;
      } else if (meta.isCompletedOnly) {
        badgeEl.textContent = 'STAR LIT ★';
        badgeEl.style.background = 'rgba(45,212,191,.2)';
        badgeEl.style.color = '#0F6B5C';
        scoreEl.innerHTML = `✓ Completed mission${freshNote}`;
      } else if (meta.score != null) {
        if (meta.score >= 85) {
          badgeEl.textContent = 'SUPERNOVA ✦';
          badgeEl.style.background = 'rgba(242,193,78,.25)';
          badgeEl.style.color = '#B45309';
        } else if (meta.score >= 75) {
          badgeEl.textContent = 'PASSED ★';
          badgeEl.style.background = 'rgba(45,212,191,.2)';
          badgeEl.style.color = '#0F6B5C';
        } else {
          badgeEl.textContent = 'IN PROGRESS ⟳';
          badgeEl.style.background = 'rgba(224,106,92,.2)';
          badgeEl.style.color = '#B23A2E';
        }
        scoreEl.innerHTML = `Best Score: <b>${meta.score}%</b>${meta.attempts > 1 ? ` · ${meta.attempts} attempts` : ''}${freshNote}`;
      } else {
        badgeEl.textContent = 'NOT ATTEMPTED';
        badgeEl.style.background = 'rgba(94,114,118,.15)';
        badgeEl.style.color = '#5E7276';
        scoreEl.innerHTML = `This star awaits your first attempt!`;
      }
    } else {
      sBox.style.display = 'none';
    }
  }

  panelWave = (targetWave && targetWave.toLowerCase() === 'b') ? 'b' : 'a';
  buildWavePills();
  wirePanelButtons();
  
  if (isStudentMode) {
    const meta = getStarMeta(s.data.id);
    if (meta.reinforcementDue) {
      setAurora('corrigiendo');
      say(`This star cooled down and is <b>due for reinforcement</b> ⟳. Complete a quick Practice or Test to reignite its glow!`);
    } else if (meta.state === 'supernova') {
      setAurora('celebrando');
      say(`Radiant! You mastered this star with <b>${meta.score}% Supernova</b>! Ready to explore the Wave B Masterclass?`);
    } else if (meta.state === 'brillante') {
      setAurora('celebrando');
      say(`This star is <b>lit</b> in your cluster! Push it to ≥85% anytime to turn it into a golden Supernova.`);
    } else if (meta.isPending) {
      setAurora('explicando');
      say(`This star is an <b>assigned quest</b> from Felipe! Practice it now to submit your score and light it up.`);
    } else if (meta.score != null) {
      setAurora('explicando');
      say(`You scored <b>${meta.score}%</b> here. Reach 75%+ in Practice or Test to ignite this star!`);
    } else {
      setAurora('saludo');
      say(`A sleeping star in the <b>${s.cluster ? s.cluster.label : s.data.level}</b> cluster. Start with the Lesson, then ignite it in Practice!`);
    }
  } else {
    setAurora('explicando');
    const extra = (s.data.waves||[]).includes('b') ? ' Select <b>Wave B</b> for the 100% English Masterclass with Aurora!' : '';
    say('Good choice. <b>Every star is a complete lesson</b> — light up subordinate stars to illuminate the entire cluster.' + extra);
  }
}
function closeStar(){
  selected = null; dawnT = 0;
  if (activeLevel && LEVEL_SECTORS[activeLevel]) {
    const sec = LEVEL_SECTORS[activeLevel];
    cam.tx = sec.cx; cam.ty = sec.cy; cam.tz = fitZoom() * sec.zoom;
  } else {
    cam.tx = WORLD.cx; cam.ty = WORLD.cy; cam.tz = fitZoom();
  }
  document.body.classList.remove('zoomed');
  setAurora('saludo');
}
$('p-close').addEventListener('click', closeStar);
addEventListener('keydown', e=>{
  if(e.key==='Escape'){
    const sr = $('star-search-results');
    if (sr && sr.classList.contains('open')) {
      sr.classList.remove('open');
      return;
    }
    closeStar();
  } else if (e.key === '/' && document.activeElement && !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)) {
    const inp = $('star-search');
    if (inp) {
      e.preventDefault();
      inp.focus();
      inp.select();
    }
  }
});
$('btn-ignite').addEventListener('click', ()=>{
  setAurora('celebrando');
  const n = Object.keys(localStorage).filter(k=>k.startsWith('ea_best_')).length;
  say(`You carry <b>${esenciaTotal()} Aurora Essence</b> ✦ and <b>${n}</b> completed paths. <b>Sign up to keep your students' progress!</b> <a href="${ROOT_PREFIX}herramientas/teacher-hub.html" style="color:var(--gold); text-decoration:underline; font-weight:600; display:inline-block; margin-top:4px;">Open Teacher's Hub ↗</a>`);
});

/* ---------- Instant Star Search (Browser Indexing) ---------- */
function normQuery(s){
  return (s||'').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
const AREA_ES_MAP = {
  'Grammar':'gramatica grammar',
  'Vocabulary':'vocabulario vocabulary',
  'Reading':'lectura reading',
  'Listening':'escucha listening audio',
  'Speaking':'habla speaking conversacion',
  'Writing':'escritura writing'
};
const starSearchPool = [];
const seenTopicIds = new Set();
stars.forEach(s => {
  if (seenTopicIds.has(s.data.id)) return;
  seenTopicIds.add(s.data.id);
  const raw = [
    s.data.id,
    s.data.title,
    s.data.level,
    s.data.area,
    AREA_ES_MAP[s.data.area] || '',
    (s.data.chips || []).join(' '),
    s.data.meta || ''
  ].join(' ');
  starSearchPool.push({
    star: s,
    id: s.data.id,
    title: s.data.title,
    level: s.data.level,
    area: s.data.area,
    skill: s.skill,
    norm: normQuery(raw)
  });
});
const searchMatches = new Set();

(function initStarSearch(){
  const inp = $('star-search');
  const box = $('star-search-results');
  if (!inp || !box) return;
  let currentMatches = [];
  let activeIdx = -1;

  function renderDropdown(tokens){
    searchMatches.clear();
    if (!tokens.length) {
      box.innerHTML = '';
      box.classList.remove('open');
      currentMatches = [];
      activeIdx = -1;
      return;
    }
    const matched = starSearchPool.filter(item => {
      for (let i = 0; i < tokens.length; i++) {
        if (item.norm.indexOf(tokens[i]) === -1) return false;
      }
      return true;
    });
    matched.forEach(m => searchMatches.add(m.id));
    currentMatches = matched.slice(0, 8);
    activeIdx = currentMatches.length ? 0 : -1;

    if (!currentMatches.length) {
      box.innerHTML = `<div class="sr-empty">No stars match "${inp.value.trim()}"</div>`;
      box.classList.add('open');
      return;
    }
    box.innerHTML = currentMatches.map((m, idx) => `
      <button type="button" class="sr-item${idx === activeIdx ? ' active' : ''}" data-idx="${idx}">
        <span class="sr-lv">${m.level}</span>
        <span class="sr-txt">
          <strong>${m.title}</strong>
          <small>${m.area} · ${m.skill}</small>
        </span>
      </button>
    `).join('');
    box.classList.add('open');
    box.querySelectorAll('.sr-item').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const item = currentMatches[Number(btn.dataset.idx)];
        if (item) {
          openStar(item.star);
          box.classList.remove('open');
        }
      });
    });
  }

  inp.addEventListener('input', () => {
    const q = normQuery(inp.value);
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    renderDropdown(tokens);
  });
  inp.addEventListener('focus', () => {
    const q = normQuery(inp.value);
    if (q) renderDropdown(q.split(/\s+/).filter(Boolean));
  });
  inp.addEventListener('keydown', (e) => {
    if (!box.classList.contains('open') || !currentMatches.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % currentMatches.length;
      box.querySelectorAll('.sr-item').forEach((el, i) => el.classList.toggle('active', i === activeIdx));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + currentMatches.length) % currentMatches.length;
      box.querySelectorAll('.sr-item').forEach((el, i) => el.classList.toggle('active', i === activeIdx));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = currentMatches[activeIdx >= 0 ? activeIdx : 0];
      if (chosen) {
        openStar(chosen.star);
        box.classList.remove('open');
        inp.blur();
      }
    }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.star-search-wrap')) {
      box.classList.remove('open');
    }
  });
})();

/* ---------- night → dawn ---------- */
function skyMix(t){ return [lerp(4,34,t),lerp(8,54,t),lerp(18,72,t)]; }

function drawSkyLayer(img, parallax, alpha, offsetX, offsetY, scaleUp){
  if(!img.complete || !img.naturalWidth) return;
  const z = cam.z * parallax * scaleUp;
  const iw = WORLD.w, ih = WORLD.w * img.naturalHeight / img.naturalWidth;
  const ox = W/2 + (WORLD.cx - cam.x)*z - iw*z/2 + offsetX*z;
  const oy = H/2 + (WORLD.cy - cam.y)*z - ih*z/2 + offsetY*z;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, ox, oy, iw*z, ih*z);
  ctx.globalAlpha = 1;
}

/* ---------- main loop ---------- */
const t0 = performance.now();
let rafRunning = false;
function scheduleFrame(){
  if (!rafRunning && !document.hidden) {
    rafRunning = true;
    requestAnimationFrame(frame);
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) scheduleFrame();
});

function frame(now){
  rafRunning = false;
  if (document.hidden) return;
  const t = (now - t0)/1000;
  cam.x = lerp(cam.x, cam.tx, .06); cam.y = lerp(cam.y, cam.ty, .06);
  cam.z = lerp(cam.z, cam.tz, .055);
  dawn  = lerp(dawn, dawnT, .04);
  const px = (mouse.x - W/2)/W * 30, py = (mouse.y - H/2)/H * 20;

  const ct = skyMix(dawn);
  ctx.fillStyle = `rgb(${ct[0]|0},${ct[1]|0},${ct[2]|0})`;
  ctx.fillRect(0,0,W,H);

  const nightA = lerp(1,.4,dawn);
  const nebScale = isStudentMode ? 0.70 : 1;
  drawSkyLayer(sky1, .45, .36*nightA*nebScale, 0, 0, 2.4);
  drawSkyLayer(sky2, .68, .13*nightA*nebScale, 500, 260, 2.9);

  const vg = ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.28, W/2,H/2,Math.max(W,H)*.76);
  vg.addColorStop(0,'rgba(4,8,16,0)');
  vg.addColorStop(1,`rgba(3,6,14,${lerp(.58,.24,dawn)})`);
  ctx.fillStyle = vg; ctx.fillRect(0,0,W,H);

  ctx.save();
  for(const s of bgStars){
    const z = cam.z * s.z;
    const sx = W/2 + (s.x - cam.x)*z - px*s.z;
    const sy = H/2 + (s.y - cam.y)*z - py*s.z;
    if(sx<-10||sx>W+10||sy<-10||sy>H+10) continue;
    ctx.globalAlpha = (.15 + .15*Math.sin(t*1.7 + s.ph)) * lerp(.85,.25,dawn);
    ctx.fillStyle = '#C9DCF0';
    ctx.beginPath(); ctx.arc(sx, sy, s.s*z*1.12, 0, 6.28); ctx.fill();
  }
  ctx.restore();

  if(!meteor && now > nextMeteor){ meteor = {x: rnd(now)*W, y: rnd(now*.7)*H*.4, life: 1}; nextMeteor = now + 5000 + rnd(now)*6000; }
  if(meteor){
    meteor.life -= .02; meteor.x += 9; meteor.y += 4.5;
    if(meteor.life<=0) meteor = null;
    else{ ctx.save(); ctx.globalAlpha = meteor.life*.8*(1-dawn);
      const mg = ctx.createLinearGradient(meteor.x,meteor.y,meteor.x-70,meteor.y-35);
      mg.addColorStop(0,'rgba(255,255,255,.9)'); mg.addColorStop(1,'rgba(255,255,255,0)');
      ctx.strokeStyle=mg; ctx.lineWidth=1.6;
      ctx.beginPath(); ctx.moveTo(meteor.x,meteor.y); ctx.lineTo(meteor.x-70,meteor.y-35); ctx.stroke(); ctx.restore(); }
  }

  /* ---- constellations ---- */
  ctx.save();
  ctx.translate(W/2 - cam.x*cam.z - px, H/2 - cam.y*cam.z - py);
  ctx.scale(cam.z, cam.z);

  hovered = null;
  let bestD = 1e9;
  const hasSearch = searchMatches.size > 0;
  const metaCache = {};
  let notableCount = 0;

  for(const s of stars){
    const meta = getStarMeta(s.data.id);
    metaCache[s.data.id] = meta;
    if (meta.state === 'supernova' || meta.state === 'brillante' || meta.state === 'refuerzo' || (isStudentMode && (meta.isPending || meta.state === 'tenue'))) {
      notableCount++;
    }

    const d = Math.hypot(s.wx-mouse.wx, s.wy-mouse.wy);
    const prox = clamp(1 - d/150, 0, 1);
    const matchesSkill = activeSkill && s.skills.includes(activeSkill.key);
    const skillBoost = matchesSkill ? .34 : 0;
    const dimOther   = activeSkill && !matchesSkill ? .16 : 0;
    const lvlBoost   = activeLevel && s.lv===activeLevel ? .26 : 0;
    const lvlDim     = activeLevel && s.lv!==activeLevel ? .18 : 0;
    const srchBoost  = hasSearch && searchMatches.has(s.data.id) ? .48 : 0;
    const srchDim    = hasSearch && !searchMatches.has(s.data.id) ? .22 : 0;

    let baseLit = 0.30;
    if (isStudentMode) {
      if (meta.state === 'supernova') baseLit = 0.28 + 0.70 * meta.fresh;
      else if (meta.state === 'brillante') baseLit = 0.24 + 0.62 * meta.fresh;
      else if (meta.state === 'tenue') baseLit = 0.44;
      else if (meta.state === 'refuerzo') baseLit = 0.20; // Extinguished waiting for reinforcement
      else baseLit = 0.14;
    } else if (meta.state && meta.state !== 'apagada') {
      if (meta.state === 'supernova') baseLit = 0.96;
      else if (meta.state === 'brillante') baseLit = 0.84;
      else if (meta.state === 'tenue') baseLit = 0.54;
    }
    s.lit = lerp(s.lit, clamp(baseLit + prox*.65 + skillBoost + lvlBoost + srchBoost - dimOther - lvlDim - srchDim + (s===selected?.9:0), 0.06, 1.35), .09);
    if(d < bestD && d < 24/cam.z){ bestD = d; hovered = s; }
  }

  /* ---- Illuminated Clusters: Local Aura + Hierarchical Anchor/Subordinate Filaments ---- */
  for (const c of CLUSTERS) {
    if (!c.stars.length) continue;
    const litStars = c.stars.filter(st => {
      const m = metaCache[st.data.id];
      return m.state === 'supernova' || m.state === 'brillante';
    });
    const litCount = litStars.length;
    const litRatio = litCount / c.stars.length;
    const freshAvg = litCount ? (litStars.reduce((acc, st) => acc + metaCache[st.data.id].fresh, 0) / litCount) : 0;

    // 1. Progressive Cluster Illumination Nebula (grows as subordinate stars in the cluster ignite)
    if (litCount >= 2 || (litCount === 1 && c.stars.length <= 5)) {
      const auraR = (c.radius || 95) * (0.72 + 0.55 * litRatio);
      const auraAlpha = clamp((0.06 + 0.18 * litRatio) * freshAvg, 0, 0.26) * lerp(1, 0.4, dawn);
      const ag = ctx.createRadialGradient(c.cx, c.cy, 0, c.cx, c.cy, auraR);
      ag.addColorStop(0, `rgba(242, 193, 78, ${auraAlpha})`);
      ag.addColorStop(0.52, `rgba(45, 212, 191, ${(auraAlpha * 0.55).toFixed(3)})`);
      ag.addColorStop(1, 'rgba(45, 212, 191, 0)');
      ctx.save();
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, auraR, 0, 6.28);
      ctx.fill();
      if (litCount === c.stars.length) {
        ctx.strokeStyle = `rgba(242, 193, 78, ${(0.38 * freshAvg * lerp(1, .4, dawn)).toFixed(3)})`;
        ctx.lineWidth = 1.4 / cam.z;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(c.cx, c.cy, (c.radius || 95) * 1.16, 0, 6.28);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // 2. Subordinate orbital rings + spokes to cluster anchor
    const anchor = c.anchorStar;
    const drawRing = (ring) => {
      if (!ring || ring.length < 2) return;
      ctx.beginPath();
      ctx.setLineDash([4, 9]);
      ctx.lineDashOffset = -t * 4;
      ring.forEach((st, idx) => idx ? ctx.lineTo(st.wx, st.wy) : ctx.moveTo(st.wx, st.wy));
      ctx.closePath();
      ctx.strokeStyle = `rgba(145, 210, 230, ${(0.11 + 0.14 * litRatio) * lerp(1, .45, dawn)})`;
      ctx.lineWidth = 1.0 / cam.z;
      ctx.stroke();
      ctx.setLineDash([]);

      // Energized golden/teal arc between adjacent lit subordinates
      for (let i = 0; i < ring.length; i++) {
        const aSt = ring[i];
        const bSt = ring[(i + 1) % ring.length];
        const mA = metaCache[aSt.data.id], mB = metaCache[bSt.data.id];
        const lA = mA.state === 'supernova' || mA.state === 'brillante';
        const lB = mB.state === 'supernova' || mB.state === 'brillante';
        if (lA && lB) {
          const fAB = Math.min(mA.fresh, mB.fresh);
          ctx.beginPath();
          ctx.moveTo(aSt.wx, aSt.wy);
          ctx.lineTo(bSt.wx, bSt.wy);
          ctx.strokeStyle = `rgba(242, 193, 78, ${(0.62 * fAB * lerp(1, .45, dawn)).toFixed(3)})`;
          ctx.lineWidth = 1.85 / cam.z;
          ctx.stroke();
        }
      }
    };
    drawRing(c.ring1);
    drawRing(c.ring2);

    if (anchor) {
      const mAnchor = metaCache[anchor.data.id];
      const anchorLit = mAnchor.state === 'supernova' || mAnchor.state === 'brillante';
      for (const st of c.stars) {
        if (st === anchor) continue;
        const mSub = metaCache[st.data.id];
        const subLit = mSub.state === 'supernova' || mSub.state === 'brillante';
        ctx.beginPath();
        ctx.moveTo(anchor.wx, anchor.wy);
        ctx.lineTo(st.wx, st.wy);
        if (subLit && anchorLit) {
          const fBoth = Math.min(mSub.fresh, mAnchor.fresh);
          ctx.strokeStyle = `rgba(242, 193, 78, ${(0.68 * fBoth * lerp(1, .45, dawn)).toFixed(3)})`;
          ctx.lineWidth = 1.9 / cam.z;
        } else if (subLit) {
          // Guiding spark filament from a lit subordinate star toward its cluster anchor
          ctx.setLineDash([3, 6]);
          ctx.strokeStyle = `rgba(45, 212, 191, ${(0.36 * mSub.fresh * lerp(1, .45, dawn)).toFixed(3)})`;
          ctx.lineWidth = 1.25 / cam.z;
        } else {
          ctx.strokeStyle = `rgba(140, 200, 222, ${0.085 * lerp(1, .4, dawn)})`;
          ctx.lineWidth = 0.85 / cam.z;
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  // 3. Faint level capstone bridges
  for (const [idA, idB] of CAPSTONE_LINKS) {
    const sA = starById[idA], sB = starById[idB];
    if (!sA || !sB) continue;
    const mA = metaCache[idA], mB = metaCache[idB];
    const bothLit = (mA.state === 'supernova' || mA.state === 'brillante') && (mB.state === 'supernova' || mB.state === 'brillante');
    ctx.beginPath();
    ctx.setLineDash(bothLit ? [] : [6, 12]);
    ctx.moveTo(sA.wx, sA.wy);
    ctx.lineTo(sB.wx, sB.wy);
    ctx.strokeStyle = bothLit
      ? `rgba(242, 193, 78, ${0.55 * Math.min(mA.fresh, mB.fresh) * lerp(1, .45, dawn)})`
      : `rgba(140, 200, 222, ${0.09 * lerp(1, .4, dawn)})`;
    ctx.lineWidth = (bothLit ? 1.8 : 0.95) / cam.z;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const showNotableLabels = notableCount > 0 && notableCount <= 16;

  /* ---- Render the 88 Unique Stars ---- */
  for(const s of stars){
    const meta = metaCache[s.data.id];
    const isSupernova = meta.state === 'supernova';
    const isBrillante = meta.state === 'brillante';
    const isTenue = meta.state === 'tenue';
    const isRefuerzo = meta.state === 'refuerzo';
    const isLitStar = isSupernova || isBrillante;
    const fresh = meta.fresh;

    const tw = .9 + .1*Math.sin(t*2.4 + s.phase);
    const a = clamp(s.lit*tw, 0, 1) * lerp(1,.72,dawn);
    const gs = s.size * (isLitStar ? ((13 + s.lit*17) * (0.45 + 0.55*fresh)) : (7.5 + s.lit*9.5));
    ctx.globalAlpha = clamp(a*1.12,0,1)*(isLitStar ? (0.45 + 0.55*fresh) : .76);
    ctx.drawImage(glow, s.wx-gs/2, s.wy-gs/2, gs, gs);

    let starColor = LVL_COLOR[s.lv] || '#FFF';
    if (isStudentMode) {
      if (isSupernova) starColor = '#FFD166';
      else if (isBrillante) starColor = '#2DD4BF';
      else if (isTenue) starColor = '#E07A5F';
      else if (isRefuerzo) starColor = '#6C7A8E'; // Extinguished core waiting for reinforcement
      else starColor = '#566A82';
    } else if (meta.state && meta.state !== 'apagada') {
      if (isSupernova) starColor = '#FFD166';
      else if (isBrillante) starColor = '#2DD4BF';
      else if (isTenue) starColor = '#F4A261';
    }

    // Prominent beacon corona + 4-point flare ONLY for actively lit stars (dims with freshFactor, off when reinforcementDue!)
    if (isLitStar || isTenue) {
      const pulse = 1 + 0.14 * Math.sin(t * 3.1 + s.phase);
      const scaleFresh = isLitStar ? (0.42 + 0.58 * fresh) : 1;
      const haloR = Math.max(s.size * (isSupernova ? 12 : isBrillante ? 9.8 : 6.2) * pulse * scaleFresh, (isLitStar ? 18 * scaleFresh : 10) / cam.z);
      const corona = ctx.createRadialGradient(s.wx, s.wy, 0, s.wx, s.wy, haloR);
      if (isSupernova) {
        corona.addColorStop(0, `rgba(255, 248, 214, ${(0.96 * fresh).toFixed(3)})`);
        corona.addColorStop(0.28, `rgba(242, 193, 78, ${(0.60 * fresh).toFixed(3)})`);
        corona.addColorStop(0.65, `rgba(242, 193, 78, ${(0.19 * fresh).toFixed(3)})`);
        corona.addColorStop(1, 'rgba(242, 193, 78, 0)');
      } else if (isBrillante) {
        corona.addColorStop(0, `rgba(230, 255, 250, ${(0.94 * fresh).toFixed(3)})`);
        corona.addColorStop(0.3, `rgba(45, 212, 191, ${(0.54 * fresh).toFixed(3)})`);
        corona.addColorStop(0.68, `rgba(45, 212, 191, ${(0.17 * fresh).toFixed(3)})`);
        corona.addColorStop(1, 'rgba(45, 212, 191, 0)');
      } else {
        corona.addColorStop(0, 'rgba(255, 214, 180, 0.70)');
        corona.addColorStop(0.42, 'rgba(224, 122, 95, 0.30)');
        corona.addColorStop(1, 'rgba(224, 122, 95, 0)');
      }
      ctx.save();
      ctx.globalAlpha = lerp(1, 0.65, dawn);
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(s.wx, s.wy, haloR, 0, 6.28);
      ctx.fill();

      if (isLitStar && fresh > 0.32) {
        const ray = Math.max(s.size * (isSupernova ? 8.6 : 6.6) * pulse * scaleFresh, (13.5 * scaleFresh) / cam.z);
        ctx.strokeStyle = isSupernova
          ? `rgba(255, 226, 138, ${(0.88 * fresh).toFixed(3)})`
          : `rgba(130, 248, 232, ${(0.82 * fresh).toFixed(3)})`;
        ctx.lineWidth = 1.4 / cam.z;
        ctx.beginPath();
        ctx.moveTo(s.wx - ray, s.wy); ctx.lineTo(s.wx + ray, s.wy);
        ctx.moveTo(s.wx, s.wy - ray); ctx.lineTo(s.wx, s.wy + ray);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Expanding golden ripple wave when newly ignited today (<24h)
    if (meta.justLit) {
      const wavePhase = ((t * 0.55 + s.phase * 0.15) % 1);
      const waveR = Math.max(s.size * (4 + wavePhase * 13), (7 + wavePhase * 22) / cam.z);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 215, 110, ${((1 - wavePhase) * 0.85 * lerp(1, .5, dawn)).toFixed(3)})`;
      ctx.lineWidth = 1.6 / cam.z;
      ctx.beginPath();
      ctx.arc(s.wx, s.wy, waveR, 0, 6.28);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle anchor diamond cue for cluster capstone/review stars
    if (s.isAnchor && !isLitStar) {
      ctx.save();
      ctx.strokeStyle = `rgba(210, 228, 245, ${0.24 * lerp(1, .4, dawn)})`;
      ctx.lineWidth = 0.9 / cam.z;
      ctx.beginPath();
      ctx.arc(s.wx, s.wy, Math.max(s.size * 2.1, 4.2 / cam.z), 0, 6.28);
      ctx.stroke();
      ctx.restore();
    }

    ctx.globalAlpha = isLitStar ? (0.45 + 0.55 * fresh) : clamp(a+.24,0,1);
    ctx.fillStyle = starColor;
    const coreR = Math.max(s.size*(1 + s.lit*(isLitStar ? .85 : .44)), (isLitStar ? 3.3 : 1.8)/cam.z);
    ctx.beginPath(); ctx.arc(s.wx, s.wy, coreR, 0, 6.28); ctx.fill();

    if (isLitStar) {
      ctx.globalAlpha = (0.4 + 0.6 * fresh);
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath(); ctx.arc(s.wx, s.wy, coreR * 0.52, 0, 6.28); ctx.fill();
    }

    // Pulsing ring for pending quest OR extinguished star due for reinforcement
    if (meta.isPending || isRefuerzo) {
      const pulse = 1 + 0.30 * Math.sin(t * 3.5 + s.phase);
      ctx.save();
      ctx.strokeStyle = isRefuerzo
        ? `rgba(244, 162, 97, ${clamp(0.68 + 0.32*Math.sin(t*3.5), 0, 1)})`
        : `rgba(242, 193, 78, ${clamp(0.65 + 0.35*Math.sin(t*3.5), 0, 1)})`;
      ctx.lineWidth = 1.75 / cam.z;
      if (isRefuerzo) ctx.setLineDash([4 / cam.z, 3 / cam.z]);
      ctx.beginPath();
      ctx.arc(s.wx, s.wy, Math.max(s.size * 4.0 * pulse, 7.5/cam.z), 0, 6.28);
      ctx.stroke();
      ctx.restore();
    }
    if (meta.reviewed) {
      ctx.strokeStyle = isSupernova ? 'rgba(242,193,78,0.68)' : 'rgba(45,212,191,0.65)';
      ctx.lineWidth = 1.2 / cam.z;
      ctx.beginPath();
      ctx.arc(s.wx, s.wy, Math.max(s.size * 3.2, 5.5/cam.z), 0, 6.28);
      ctx.stroke();
    }

    // Clean floating badge ONLY on the student's actual lit / reinforcement / pending stars
    const shouldLabel = showNotableLabels && (isLitStar || isRefuerzo || (isStudentMode && (meta.isPending || isTenue)));
    if (shouldLabel) {
      const shortTitle = String(s.data.title || '').split('—')[0].trim();
      let tag = '';
      let tagColor = '#FFE082';
      if (isSupernova) {
        tag = `✦ ${shortTitle}${meta.score != null ? ` · ${meta.score}%` : ''}`;
        tagColor = '#FFE082';
      } else if (isBrillante) {
        tag = `★ ${shortTitle}${meta.score != null && !meta.isCompletedOnly ? ` · ${meta.score}%` : ''}`;
        tagColor = '#7CF5E4';
      } else if (isRefuerzo) {
        tag = `⟳ ${shortTitle} · Reinforce`;
        tagColor = '#F4A261';
      } else if (isTenue) {
        tag = `◐ ${shortTitle}${meta.score != null ? ` · ${meta.score}%` : ''}`;
        tagColor = '#F4A261';
      } else if (meta.isPending) {
        tag = `◎ ${shortTitle}`;
        tagColor = '#F2C14E';
      }
      if (tag) {
        ctx.save();
        ctx.globalAlpha = 0.95 * lerp(1, 0.35, dawn);
        ctx.font = `600 ${10.5/cam.z}px 'IBM Plex Mono',monospace`;
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(3,7,15,0.96)';
        ctx.shadowBlur = 8 / cam.z;
        ctx.fillStyle = tagColor;
        ctx.fillText(tag, s.wx, s.wy - Math.max(coreR + 9/cam.z, 13.5/cam.z));
        ctx.restore();
      }
    }
  }

  /* ---- Cluster & CEFR Sector Titles ---- */
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(3,7,16,0.96)';
  ctx.shadowBlur = 10 / cam.z;

  // Sub-cluster labels beneath each cluster
  try{ ctx.letterSpacing = '2.5px'; }catch(e){}
  for (const c of CLUSTERS) {
    if (!c.stars.length) continue;
    const bottomY = Math.max.apply(null, c.stars.map(st => st.wy)) + 30;
    let litInCluster = 0;
    for (const st of c.stars) {
      const m = metaCache[st.data.id];
      if (m.state === 'supernova' || m.state === 'brillante') litInCluster++;
    }
    const dimLvl = activeLevel && activeLevel !== c.level ? 0.24 : 1;
    ctx.globalAlpha = (litInCluster > 0 ? 0.94 : 0.62) * dimLvl * lerp(1, .16, dawn);
    ctx.font = `600 ${10.2/cam.z}px 'IBM Plex Mono',monospace`;
    ctx.fillStyle = litInCluster === c.stars.length ? '#F2C14E' : c.hue;
    const statusSuffix = litInCluster > 0 ? ` · ★ ${litInCluster}/${c.stars.length}` : '';
    ctx.fillText(c.label.toUpperCase() + statusSuffix, c.cx, bottomY);
  }

  // Top CEFR sector headers (A1 .. C1)
  try{ ctx.letterSpacing = '5px'; }catch(e){}
  for (const lv of LEVELS) {
    const sec = LEVEL_SECTORS[lv];
    if (!sec) continue;
    const lvStars = stars.filter(st => st.lv === lv);
    let litInLv = 0;
    for (const st of lvStars) {
      const m = metaCache[st.data.id];
      if (m.state === 'supernova' || m.state === 'brillante') litInLv++;
    }
    const isOn = activeLevel === lv;
    ctx.globalAlpha = (isOn ? 1 : activeLevel ? 0.25 : 0.86) * lerp(1, .14, dawn);
    ctx.font = `700 ${14.5/cam.z}px 'IBM Plex Mono',monospace`;
    ctx.fillStyle = sec.hue;
    ctx.fillText(sec.label.toUpperCase(), sec.cx, 305);
    ctx.globalAlpha *= 0.88;
    ctx.font = `500 ${10.2/cam.z}px 'IBM Plex Mono',monospace`;
    ctx.fillStyle = litInLv > 0 ? '#F2C14E' : sec.hue;
    ctx.fillText(litInLv > 0 ? `★ ${litInLv} / ${lvStars.length} LIT` : `${lvStars.length} STARS`, sec.cx, 305 + 18/cam.z);
  }
  try{ ctx.letterSpacing = '0px'; }catch(e){}
  ctx.restore();

  ctx.restore();
  ctx.globalAlpha = 1;

  if(hovered && !selected){
    cv.style.cursor='pointer';
    tip.style.opacity=1;
    tip.style.left = mouse.x+'px'; tip.style.top = mouse.y+'px';
    const meta = metaCache[hovered.data.id] || getStarMeta(hovered.data.id);
    const clName = hovered.cluster ? ` · ${hovered.cluster.label}` : '';
    if (isStudentMode) {
      const fTxt = meta.days != null ? ` (${freshLabelEn(meta.days)})` : '';
      let statusTxt = '';
      if (meta.state === 'refuerzo') statusTxt = ` · <span style="color:#F4A261;">⟳ REINFORCEMENT DUE · prev ${meta.score}%${fTxt}</span>`;
      else if (meta.state === 'supernova') statusTxt = ` · <span style="color:var(--gold);">✦ SUPERNOVA ${meta.score}%${fTxt}</span>`;
      else if (meta.state === 'brillante') statusTxt = ` · <span style="color:var(--teal);">★ LIT${meta.isCompletedOnly ? '' : (' ' + meta.score + '%')}${fTxt}</span>`;
      else if (meta.state === 'tenue') statusTxt = ` · <span style="color:#E07A5F;">◐ IN PROGRESS ${meta.score}%</span>${meta.isPending ? ' · 📌 Quest' : ''}`;
      else if (meta.isPending) statusTxt = ' · <span style="color:var(--gold);">◎ PENDING QUEST</span>';
      else statusTxt = ' · <span style="color:var(--muted);">○ Not attempted</span>';
      tip.innerHTML = `<b>✦</b> ${hovered.data.title} · ${hovered.data.level}${clName}${statusTxt}`;
    } else {
      let localTag = '';
      if (window.EAAuroraMethod) {
        const lp = window.EAAuroraMethod.getTopicProgress(hovered.data.id);
        if (lp.supernova) localTag = ' · <span style="color:var(--gold);">✦ SUPERNOVA 5/5</span>';
        else if (lp.lit) localTag = ` · <span style="color:var(--teal);">★ LIT ${lp.completedCount}/5</span>`;
        else if (lp.completedCount > 0) localTag = ` · <span style="color:var(--gold);">◐ IN PROGRESS ${lp.completedCount}/5</span>`;
      }
      tip.innerHTML = `<b>✦</b> ${hovered.data.title} · ${hovered.data.level}${clName}${localTag}`;
    }
  } else {
    cv.style.cursor = selected ? 'default' : (drag ? 'grabbing' : 'grab');
    tip.style.opacity=0;
  }

  scheduleFrame();
}

/* ---------- Student Mode Initialization (Firebase Firestore) ---------- */
const FALLBACK_STUDENT_PROFILES = {
  "hDvw4pjkFyrCS6jQYPf7pY": {
    nombre: "Mariana Muñoz Morales",
    nivel: "A1",
    best: { "a1-articles-01": 95, "a1-family-possessive-s-01": 92, "b1-present-perfect-ever-experiences-01": 58 },
    completed: ["a1-articles-01"],
    pending: ["a1-adjectives-people-things-01"]
  },
  "UAFxr6SWGQBN5SYBarq3td": {
    nombre: "Doc",
    nivel: "B1",
    best: { "b1-present-perfect-ever-experiences-01": 88 },
    completed: ["b1-present-perfect-ever-experiences-01"],
    pending: []
  }
};

async function initStudentMode() {
  const params = new URLSearchParams(window.location.search);
  const TOKEN_ALIASES = {
    "TUAFxr6SWGQBN5SYBarq3td2": "UAFxr6SWGQBN5SYBarq3td",
    "ThDvw4pjkFyrCS6jQYPf7pY": "hDvw4pjkFyrCS6jQYPf7pY"
  };
  let token = params.get('t') || params.get('token') || params.get('student');
  if (!token) {
    try { token = localStorage.getItem('ea_student_token'); } catch(e){}
  }

  const backAulaBtn = $('btn-back-aula');
  if (backAulaBtn && !backAulaBtn._boundClick) {
    backAulaBtn._boundClick = true;
    backAulaBtn.addEventListener('click', (e) => {
      let t = studentToken;
      if (!t) {
        try { t = localStorage.getItem('ea_student_token'); } catch(err){}
      }
      if (t) {
        backAulaBtn.href = `${ROOT_PREFIX}aula/estudiante.html?t=${encodeURIComponent(t)}`;
        return;
      }
      e.preventDefault();
      const input = prompt('Enter your personal student code or link provided by your teacher:');
      if (input) {
        let clean = input.trim();
        if (clean.includes('t=')) {
          try {
            const u = new URL(clean, window.location.href);
            clean = u.searchParams.get('t') || clean;
          } catch(err){
            clean = clean.replace(/^.*[?&]t=/, '').replace(/&.*$/, '');
          }
        }
        clean = clean.replace(/^.*[?&]t=/, '').replace(/&.*$/, '').trim();
        if (clean) {
          try { localStorage.setItem('ea_student_token', clean); } catch(err){}
          window.location.href = `${ROOT_PREFIX}aula/estudiante.html?t=${encodeURIComponent(clean)}`;
        }
      }
    });
  }

  if (!token) return;
  token = decodeURIComponent(token).trim();
  if (TOKEN_ALIASES[token]) token = TOKEN_ALIASES[token];
  studentToken = token;
  try { localStorage.setItem('ea_student_token', studentToken); } catch(e){}
  isStudentMode = true;

  if (backAulaBtn) {
    backAulaBtn.href = `${ROOT_PREFIX}aula/estudiante.html?t=${encodeURIComponent(studentToken)}`;
    backAulaBtn.innerHTML = `👤 My Personal Link`;
    backAulaBtn.title = `Go to your personal student portal and link`;
    backAulaBtn.style.display = 'inline-block';
  }

  // Pre-seed immediately with fallback profile if available so student view NEVER hangs
  if (FALLBACK_STUDENT_PROFILES[studentToken]) {
    const fProfile = FALLBACK_STUDENT_PROFILES[studentToken];
    studentData = { nombre: fProfile.nombre, nivel: fProfile.nivel };
    Object.assign(studentBest, fProfile.best);
    fProfile.completed.forEach(id => studentCompleted.add(id));
    fProfile.pending.forEach(id => studentPending.add(id));
    isStudentMode = true;
    try { applyStudentUI(); } catch(e){}
  }

  const fbKey = 'AIzaSyB3-Zld9m5cskqIj1h3Dmf4qfy52rVtEqM';
  try {
    const cfg = (typeof firebaseConfig !== 'undefined') ? firebaseConfig : {
      apiKey: fbKey,
      authDomain: "sanguine-fusion-403621.firebaseapp.com",
      projectId: "sanguine-fusion-403621",
      storageBucket: "sanguine-fusion-403621.firebasestorage.app",
      messagingSenderId: "1048421550101",
      appId: "1:1048421550101:web:c068b31ef9873cd525a61c"
    };

    if (typeof firebase !== 'undefined' && !firebase.apps.length) {
      firebase.initializeApp(cfg);
    }
    const db = (typeof firebase !== 'undefined') ? firebase.firestore() : null;
    const docRef = db ? db.collection('estudiantes').doc(studentToken) : null;

      async function loadStudentCloudData() {
        let snap = null;
        if (docRef) {
          try {
            const timeoutDoc = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500));
            snap = await Promise.race([docRef.get(), timeoutDoc]);
          } catch(e) {}
        }
        if (!snap || !snap.exists) {
          // Direct REST fallback for root doc
          try {
            const res = await fetch(`https://firestore.googleapis.com/v1/projects/sanguine-fusion-403621/databases/(default)/documents/estudiantes/${encodeURIComponent(studentToken)}?key=${fbKey}`);
            if (res.ok) {
              const data = await res.json();
              if (data && data.fields) {
                studentData = {
                  nombre: data.fields.nombre?.stringValue || studentData?.nombre,
                  nivel: data.fields.nivel?.stringValue || studentData?.nivel
                };
                isStudentMode = true;
              }
            }
          } catch(restErr){}
        } else {
          studentData = snap.data();
          isStudentMode = true;
        }

        // Query subcollections with timeout & REST fallback (pageSize=300 prevents 20-doc truncation)
        const fetchResultsPromise = (async () => {
          if (docRef) {
            try {
              const t = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500));
              return await Promise.race([docRef.collection('resultados').get(), t]);
            } catch(e) {}
          }
          try {
            const r = await fetch(`https://firestore.googleapis.com/v1/projects/sanguine-fusion-403621/databases/(default)/documents/estudiantes/${encodeURIComponent(studentToken)}/resultados?pageSize=300&key=${fbKey}`);
            if (r.ok) {
              const resJson = await r.json();
              return {
                docs: (resJson.documents || []).map(d => ({
                  id: String(d.name || '').split('/').pop(),
                  data: () => ({
                    temaId: d.fields?.temaId?.stringValue,
                    score: Number(d.fields?.score?.doubleValue ?? d.fields?.score?.integerValue ?? d.fields?.score?.stringValue ?? 0),
                    fecha: d.fields?.fecha?.timestampValue || d.createTime
                  })
                }))
              };
            }
          } catch(err){}
          return null;
        })();

        const fetchTasksPromise = (async () => {
          if (docRef) {
            try {
              const t = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500));
              return await Promise.race([docRef.collection('tareas').get(), t]);
            } catch(e) {}
          }
          try {
            const r = await fetch(`https://firestore.googleapis.com/v1/projects/sanguine-fusion-403621/databases/(default)/documents/estudiantes/${encodeURIComponent(studentToken)}/tareas?pageSize=300&key=${fbKey}`);
            if (r.ok) {
              const resJson = await r.json();
              return {
                docs: (resJson.documents || []).map(d => ({
                  id: String(d.name || '').split('/').pop(),
                  data: () => ({
                    temaId: d.fields?.temaId?.stringValue,
                    estado: d.fields?.estado?.stringValue || 'pendiente',
                    fecha: d.fields?.fecha?.timestampValue || d.createTime
                  })
                }))
              };
            }
          } catch(err){}
          return null;
        })();

        const [rq, tq] = await Promise.all([fetchResultsPromise, fetchTasksPromise]);

        if (rq && rq.docs) {
          for (const k of Object.keys(studentCounts)) delete studentCounts[k];
          rq.docs.forEach(d => {
            const r = d.data();
            if (!r || !r.temaId) return;
            const s = Number(r.score);
            if (!isNaN(s)) {
              if (!(r.temaId in studentBest) || s > studentBest[r.temaId]) {
                studentBest[r.temaId] = s;
              }
              studentCounts[r.temaId] = (studentCounts[r.temaId] || 0) + 1;
            }
            const f = r.fecha;
            let ms = null;
            if (f) {
              ms = f.toMillis ? f.toMillis() : (f.seconds != null ? f.seconds * 1000 : new Date(f).getTime());
            }
            if (ms != null && !isNaN(ms)) {
              if (!(r.temaId in studentLast) || ms > studentLast[r.temaId]) {
                studentLast[r.temaId] = ms;
              }
            }
          });
        }

        if (tq && tq.docs) {
          studentPending.clear();
          for (const k of Object.keys(studentPendingTaskId)) delete studentPendingTaskId[k];
          const latestPendingMs = {};
          const latestPendingId = {};
          const latestDoneMs = {};
          tq.docs.forEach(d => {
            const tr = d.data();
            if (!tr || !tr.temaId) return;
            const f = tr.fecha;
            let ms = 0;
            if (f) {
              const parsed = f.toMillis ? f.toMillis() : (f.seconds != null ? f.seconds * 1000 : new Date(f).getTime());
              if (!isNaN(parsed)) ms = parsed;
            }
            if (tr.estado === 'hecha') {
              studentCompleted.add(tr.temaId);
              if (!latestDoneMs[tr.temaId] || ms > latestDoneMs[tr.temaId]) latestDoneMs[tr.temaId] = ms;
              if (ms > 0 && !(tr.temaId in studentLast)) {
                studentLast[tr.temaId] = ms;
              }
            } else {
              if (!latestPendingMs[tr.temaId] || ms >= latestPendingMs[tr.temaId]) {
                latestPendingMs[tr.temaId] = ms;
                if (d.id) latestPendingId[tr.temaId] = d.id;
              }
            }
          });
          for (const tId of Object.keys(latestPendingMs)) {
            const pendMs = latestPendingMs[tId] || 0;
            const doneMs = Math.max(latestDoneMs[tId] || 0, studentLast[tId] || 0);
            // Pending task stays active if never completed, or if assigned MORE recently than the last score/completion (reinforcement!)
            if (doneMs === 0 || (pendMs > 0 && pendMs > doneMs)) {
              studentPending.add(tId);
              if (latestPendingId[tId]) studentPendingTaskId[tId] = latestPendingId[tId];
            } else {
              studentPending.delete(tId);
            }
          }
        }

        if (isStudentMode && studentData) {
          applyStudentUI();
          if (selected) openStar(selected, panelWave);
        }
      }

      await loadStudentCloudData();

      // Auto-refresh student stars when returning from an exercise tab or browser Back (bfcache)
      let lastCloudRefresh = Date.now();
      const triggerRefresh = (force) => {
        const now = Date.now();
        if (!force && now - lastCloudRefresh < 2500) return;
        lastCloudRefresh = now;
        loadStudentCloudData().catch(() => {});
      };
      window.addEventListener('pageshow', (ev) => { if (ev.persisted) triggerRefresh(true); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) triggerRefresh(false); });
  } catch (err) {
    console.warn('Student cloud load deferred:', err);
  }

  // STRICT ISOLATION: Do NOT merge generic device localStorage ('ea_progreso') into studentBest.
  // Each student's galaxy reflects strictly their own Firestore records.

  if (isStudentMode && studentData) {
    applyStudentUI();
  }
}

function applyStudentUI() {
  if (!isStudentMode || !studentData) return;
  document.body.classList.add('student-mode');
  const firstName = (studentData.nombre || '').split(' ')[0] || 'Student';

  const taglineEl = $('hud-tagline');
  if (taglineEl) {
    taglineEl.innerHTML = `✦ <b style="color:var(--gold);">${studentData.nombre}</b>'s Sky · Level ${studentData.nivel || '—'} · ${TEMAS.length} Unique Stars`;
  }

  const backAulaBtn = $('btn-back-aula');
  if (backAulaBtn) {
    backAulaBtn.href = `${ROOT_PREFIX}aula/estudiante.html?t=${encodeURIComponent(studentToken)}`;
    backAulaBtn.innerHTML = `👤 My Personal Link`;
    backAulaBtn.title = `Go to ${studentData.nombre || 'student'}'s personal portal`;
    backAulaBtn.style.display = 'inline-block';
  }

  let supernovas = 0, brillantes = 0, tenues = 0, reinforceCount = 0, questCount = 0;
  for (const t of TEMAS) {
    const m = getStarMeta(t.id);
    if (m.state === 'supernova') supernovas++;
    else if (m.state === 'brillante') brillantes++;
    else if (m.state === 'tenue') tenues++;
    else if (m.state === 'refuerzo') reinforceCount++;
    if (m.isPending && m.state !== 'refuerzo') questCount++;
  }
  const activeLitTotal = supernovas + brillantes;
  const totalEssence = (supernovas * 100) + (brillantes * 60) + (tenues * 25);
  $('esencia').textContent = `★ ${activeLitTotal}/${TEMAS.length} LIT  ·  ✦ ${totalEssence} ESSENCE`;

  const heroTitle = $('hero-title');
  if (heroTitle) {
    heroTitle.style.display = 'none';
  }
  const heroSub = $('hero-sub');
  if (heroSub) {
    const parts = [
      `<b style="color:var(--gold);">✦ ${supernovas}</b> Supernova${supernovas !== 1 ? 's' : ''} (≥85%)`,
      `<b style="color:var(--teal);">★ ${brillantes}</b> Lit (75–84%)`,
      `<b style="color:#E07A5F;">◐ ${tenues}</b> In Progress`
    ];
    if (reinforceCount > 0) {
      parts.push(`<b style="color:#F4A261;">⟳ ${reinforceCount}</b> Reinforcement Due`);
    }
    if (questCount > 0) {
      parts.push(`<b style="color:var(--gold);">◎ ${questCount}</b> Pending Quest${questCount !== 1 ? 's' : ''}`);
    }
    heroSub.innerHTML = parts.join(' &nbsp;·&nbsp; ');
  }

  if (reinforceCount > 0) {
    setAurora('corrigiendo');
    say(`Welcome back, <b>${firstName}</b>! ⟳ You have <b>${reinforceCount} star${reinforceCount !== 1 ? 's' : ''}</b> due for reinforcement. Tap the pulsing amber ring to reignite it!`);
  } else if (activeLitTotal > 0) {
    setAurora('celebrando');
    say(`Welcome back, <b>${firstName}</b>! ✨ You have <b>${activeLitTotal} lit star${activeLitTotal !== 1 ? 's' : ''}</b> shining in your sky${questCount ? ` and <b>${questCount} assigned quest</b> ready` : ''}.`);
  } else if (questCount > 0) {
    setAurora('explicando');
    say(`Welcome back, <b>${firstName}</b>! ✨ You have <b>${questCount} assigned quest${questCount !== 1 ? 's' : ''}</b> pulsing with a golden ring. Tap it to ignite your first star!`);
  } else {
    setAurora('saludo');
    say(`Welcome to your sky, <b>${firstName}</b>! ✨ Drift toward your <b>${studentData.nivel || 'A1'}</b> clusters to ignite your first star.`);
  }

  $('btn-ignite').textContent = `✨ ${firstName}'s Galaxy`;
  $('btn-ignite').onclick = () => {
    setAurora('celebrando');
    say(`<b>${firstName}'s Mastery Sky:</b><br>✦ <b>${supernovas}</b> Supernovas (≥85%)<br>★ <b>${brillantes}</b> Lit (75–84%)<br>◐ <b>${tenues}</b> In Progress${reinforceCount ? `<br>⟳ <b>${reinforceCount}</b> Reinforcement Due` : ''}<br>◎ <b>${questCount}</b> Pending Quests<br><br><a href="${ROOT_PREFIX}aula/estudiante.html?t=${encodeURIComponent(studentToken)}" style="color:var(--gold); text-decoration:underline; font-weight:600;">👤 Go to My Personal Link</a>`);
  };
}

/* ---------- boot ---------- */
skillDesc.textContent = `${TEMAS.length} unique stars across 5 CEFR sectors. Filter by skill below or touch any star.`;
say('Hi, I\'m <b>Aurora</b> ✨ This sky is asleep… <b>drift toward a star</b> and watch it wake up.');
initStudentMode();
scheduleFrame();

/* ---------- URL Deep-Linking (Search Engines & Teacher's Hub) ---------- */
(function handleUrlDeepLink(){
  try {
    const params = new URLSearchParams(window.location.search);
    const topicParam = params.get('topic') || params.get('tema') || params.get('star') || params.get('id');
    const waveParam = params.get('wave') || params.get('w');
    if (topicParam) {
      setTimeout(() => {
        const star = stars.find(s => s.data.id === topicParam || s.data.base === topicParam || s.data.id.includes(topicParam));
        if (star) {
          openStar(star, waveParam);
        }
      }, 650);
    }
  } catch(e) {}
})();

