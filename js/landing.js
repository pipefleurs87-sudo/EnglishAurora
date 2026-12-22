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

/* ---------- student telemetry state (Firebase) ---------- */
let studentToken = null;
let studentData = null;
const studentBest = {};
const studentLast = {};
const studentCounts = {};
const studentPending = new Set();
const studentCompleted = new Set();
let isStudentMode = false;

function getStarState(tId){
  if (isStudentMode) {
    const isCompletedOnly = !(tId in studentBest) && studentCompleted.has(tId);
    const score = (tId in studentBest) ? studentBest[tId] : (isCompletedOnly ? 75 : null);
    if (score != null) {
      if (score >= 85) return 'supernova';
      if (score >= 75) return 'brillante';
      return 'tenue';
    }
  }
  if (window.EAAuroraMethod) {
    return window.EAAuroraMethod.getStarVisualState(tId);
  }
  return isStudentMode ? 'apagada' : null;
}

/* ---------- utilities ---------- */
function rnd(seed){ const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
const lerp = (a,b,t)=>a+(b-a)*t;
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------- communicative skills (constellations) ---------- */
const SKILLS = [
  { key:'speaking',   label:'Speaking',   cx:520,  cy:760,  hue:'#8FF2D2',
    desc:'Speaking: producing the language out loud — fluency, pronunciation and real conversation.' },
  { key:'listening',  label:'Listening',  cx:960,  cy:520,  hue:'#9DF2DF',
    desc:'Listening: understanding English as it truly sounds — accents, speed and native nuance.' },
  { key:'reading',    label:'Reading',    cx:1410, cy:790,  hue:'#BFE8FF',
    desc:'Reading: understanding real texts, from the simple notice to the complex article.' },
  { key:'writing',    label:'Writing',    cx:1870, cy:530,  hue:'#FFE9B0',
    desc:'Writing: building sentences and texts others understand — precision and style.' },
  { key:'grammar',    label:'Grammar',    cx:2320, cy:780,  hue:'#E3C8FF',
    desc:'Grammar: the invisible architecture of the language — the structures that hold everything.' },
  { key:'vocabulary', label:'Vocabulary', cx:2750, cy:560,  hue:'#FFC9D9',
    desc:'Vocabulary: words as tools — the more you have, the more worlds you can describe.' },
];
const LVL_COLOR = {A1:'#BFE8FF',A2:'#9DF2DF',B1:'#FFE9B0',B2:'#E3C8FF',C1:'#FFC9D9'};

/* ---------- world: stars per skill ---------- */
const stars = [];
SKILLS.forEach((sk, si) => {
  const list = TEMAS.filter(t => (t.chips||[]).map(c=>c.trim()).includes(sk.key));
  sk.count = list.length;
  list.forEach((t, i) => {
    const a = i * 2.39996 + rnd(i*7+si*101)*0.5;
    const r = 40 + 26*Math.sqrt(i) + rnd(i*13+si)*22;
    stars.push({ data:t, skill:sk.key, lv:t.level,
      wx: sk.cx + Math.cos(a)*r*1.3,
      wy: sk.cy + Math.sin(a)*r*0.75,
      size: 1.9 + rnd(i*31+si)*1.5,
      phase: rnd(i*47+si)*6.28, lit: 0 });
  });
});
const WORLD = { w: 3100, h: 1500, cx: 1600, cy: 685 };

/* constellations: nearest-neighbour chain */
SKILLS.forEach(sk => {
  const group = stars.filter(s=>s.skill===sk.key);
  if(!group.length){ sk.path=[]; return; }
  const rest = new Set(group);
  let cur = group.reduce((a,b)=> a.wy < b.wy ? a : b);
  const path = [cur]; rest.delete(cur);
  while(rest.size){
    let best=null, bd=1e18;
    for(const s of rest){ const d=(s.wx-cur.wx)**2+(s.wy-cur.wy)**2; if(d<bd){bd=d;best=s;} }
    path.push(best); rest.delete(best); cur = best;
  }
  sk.path = path;
});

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
    skillDesc.textContent = `Level ${lv}: ${n} topics lit in the sky. The others await their turn.`;
    say(`<b>Level ${lv}</b>: ${n} clustered stars. Combine it with a skill from the carousel to find your exact topic.`);
  } else {
    skillDesc.textContent = 'Six skills. One sky. Pick a constellation or touch a star.';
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
    activeSkill = null; cam.tx=WORLD.cx; cam.ty=WORLD.cy; cam.tz=fitZoom();
    skillDesc.textContent = 'Six skills. One sky. Pick a constellation or touch a star.';
    document.querySelectorAll('.skill-item').forEach(e=>e.classList.remove('on'));
    return;
  }
  const sk = SKILLS.find(s=>s.key===key);
  activeSkill = sk;
  cam.tx = sk.cx; cam.ty = sk.cy; cam.tz = fitZoom()*3.1;
  skillDesc.textContent = sk.desc;
  document.querySelectorAll('.skill-item').forEach(e=>e.classList.toggle('on', e.dataset.skill===key));
  say(`<b>${sk.label}</b>: ${sk.count} stars in this constellation. Touch one to open its lesson.`);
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
    $('btn-practice').href = `${ROOT_PREFIX}aula/ejercicio.html?t=${encodeURIComponent(studentToken)}&tema=${encodeURIComponent(topicId)}`;
    $('btn-practice').innerHTML = '✎&nbsp;&nbsp;Practice (Record Score)';
    $('btn-lesson').href   = isWaveB ? `${ROOT_PREFIX}leccion/${topicId}-wave-b.html?t=${encodeURIComponent(studentToken)}` : `${ROOT_PREFIX}leccion/${topicId}.html?t=${encodeURIComponent(studentToken)}`;
    $('btn-lesson').innerHTML = isWaveB ? '▶&nbsp;&nbsp;Lesson (Wave B Masterclass)' : '▶&nbsp;&nbsp;Lesson';
    $('btn-test').href     = `${ROOT_PREFIX}evaluacion/${topicId}.html?t=${encodeURIComponent(studentToken)}`;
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
  $('p-area').textContent = `${s.data.area} · ${s.data.level} · ${SKILLS.find(k=>k.key===s.skill).label}`;
  $('p-title').textContent = s.data.title;
  $('p-meta').textContent = String(s.data.meta || '')
    .replace(/senda completa/gi, 'full sequence')
    .replace(/duelo final/gi, 'final test')
    .replace(/práctica guiada/gi, 'guided practice');
  $('p-chips').innerHTML = (s.data.chips||[]).map(c=>`<span class="chip">${c}</span>`).join('');

  // Render live 5-step Aurora Method checklist inside star panel (English UI)
  const routeBox = $('p-aurora-route');
  if (routeBox && window.EAAuroraMethod) {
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

  const sBox = $('p-student-box');
  if (sBox) {
    if (isStudentMode) {
      sBox.style.display = 'block';
      const tId = s.data.id;
      const score = (tId in studentBest) ? studentBest[tId] : null;
      const isCompletedOnly = !(tId in studentBest) && studentCompleted.has(tId);
      const isPending = studentPending.has(tId);
      const attempts = studentCounts[tId] || 0;
      const badgeEl = $('p-student-badge');
      const scoreEl = $('p-student-score');
      const pendEl = $('p-student-pend');

      if (pendEl) pendEl.style.display = isPending ? 'block' : 'none';

      if (isCompletedOnly) {
        badgeEl.textContent = 'TASK DONE';
        badgeEl.style.background = 'rgba(45,212,191,.2)';
        badgeEl.style.color = '#0F6B5C';
        scoreEl.innerHTML = `✓ Completed task (no numeric score recorded)`;
      } else if (score != null) {
        if (score >= 85) {
          badgeEl.textContent = 'SUPERNOVA ✦';
          badgeEl.style.background = 'rgba(242,193,78,.25)';
          badgeEl.style.color = '#B45309';
        } else if (score >= 75) {
          badgeEl.textContent = 'PASSED ★';
          badgeEl.style.background = 'rgba(45,212,191,.2)';
          badgeEl.style.color = '#0F6B5C';
        } else {
          badgeEl.textContent = 'IN PROGRESS ⟳';
          badgeEl.style.background = 'rgba(224,106,92,.2)';
          badgeEl.style.color = '#B23A2E';
        }
        scoreEl.innerHTML = `Best Score: <b>${score}%</b> ${attempts > 1 ? `· ${attempts} attempts` : ''}`;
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
    const tId = s.data.id;
    const score = studentBest[tId];
    const isPending = studentPending.has(tId);
    if (score >= 85) {
      setAurora('celebrando');
      say(`Radiant! You've already mastered this star with <b>${score}% Supernova</b>! ${isPending ? 'Your next challenge is the Wave B Masterclass!' : 'Ready to review with the Wave B Masterclass?'}`);
    } else if (isPending) {
      setAurora('explicando');
      say(`This star is an <b>assigned quest</b> from Felipe! Practice it now to submit your score.`);
    } else if (score != null) {
      setAurora('explicando');
      say(`You scored <b>${score}%</b> here. A quick practice run will push it into a <b>Supernova (≥85%)</b>!`);
    } else {
      setAurora('saludo');
      say(`A fresh star in your sky! Start with the Lesson to master the rule, then ignite it in Practice.`);
    }
  } else {
    setAurora('explicando');
    const extra = (s.data.waves||[]).includes('b') ? ' Select <b>Wave B</b> for the 100% English Masterclass with Aurora!' : '';
    say('Good choice. <b>Every star is a complete lesson</b> — and once you finish it, it stays lit forever.' + extra);
  }
}
function closeStar(){
  selected = null; dawnT = 0;
  if(activeSkill){ cam.tx=activeSkill.cx; cam.ty=activeSkill.cy; cam.tz=fitZoom()*3.1; }
  else { cam.tx=WORLD.cx; cam.ty=WORLD.cy; cam.tz=fitZoom(); }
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
  for(const s of stars){
    const d = Math.hypot(s.wx-mouse.wx, s.wy-mouse.wy);
    const prox = clamp(1 - d/160, 0, 1);
    const skillBoost = activeSkill && s.skill===activeSkill.key ? .25 : 0;
    const dimOther  = activeSkill && s.skill!==activeSkill.key ? .12 : 0;
    const lvlBoost  = activeLevel && s.lv===activeLevel ? .30 : 0;
    const lvlDim    = activeLevel && s.lv!==activeLevel ? .16 : 0;
    const srchBoost = hasSearch && searchMatches.has(s.data.id) ? .45 : 0;
    const srchDim   = hasSearch && !searchMatches.has(s.data.id) ? .20 : 0;

    let baseLit = 0.34;
    const st = getStarState(s.data.id);
    if (isStudentMode) {
      if (st === 'supernova') baseLit = 0.96;
      else if (st === 'brillante') baseLit = 0.84;
      else if (st === 'tenue') baseLit = 0.56;
      else baseLit = 0.15;
    } else if (st && st !== 'apagada') {
      if (st === 'supernova') baseLit = 0.96;
      else if (st === 'brillante') baseLit = 0.84;
      else if (st === 'tenue') baseLit = 0.58;
    }
    s.lit = lerp(s.lit, baseLit + prox*.7 + skillBoost + lvlBoost + srchBoost - dimOther - lvlDim - srchDim + (s===selected?.9:0), .09);
    if(d < bestD && d < 22/cam.z){ bestD = d; hovered = s; }
  }

  for(const sk of SKILLS){
    const group = sk.path && sk.path.length ? sk.path : stars.filter(s=>s.skill===sk.key);
    if(group.length<2) continue;
    const g = group.reduce((a,s)=>a+s.lit,0)/group.length;
    ctx.beginPath();
    ctx.setLineDash([5, 10]);
    ctx.lineDashOffset = -t*6;
    group.forEach((s,i)=> i? ctx.lineTo(s.wx,s.wy) : ctx.moveTo(s.wx,s.wy));
    ctx.strokeStyle = `rgba(150,215,230,${clamp(lerp(.15,.38,g),0,.52)*lerp(1,.5,dawn)})`;
    ctx.lineWidth = 1.2/cam.z;
    ctx.stroke();
    ctx.setLineDash([]);

    // Illuminated golden-teal filaments between consecutive lit stars
    for (let i = 1; i < group.length; i++) {
      const stA = getStarState(group[i - 1].data.id);
      const stB = getStarState(group[i].data.id);
      const litA = stA === 'brillante' || stA === 'supernova';
      const litB = stB === 'brillante' || stB === 'supernova';
      if (litA && litB) {
        ctx.beginPath();
        ctx.moveTo(group[i - 1].wx, group[i - 1].wy);
        ctx.lineTo(group[i].wx, group[i].wy);
        ctx.strokeStyle = `rgba(242,193,78,${0.68 * lerp(1, .45, dawn)})`;
        ctx.lineWidth = 2.0 / cam.z;
        ctx.stroke();
      }
    }
  }

  const litTopicIds = new Set();
  for (const s of stars) {
    const stCheck = getStarState(s.data.id);
    if (stCheck === 'supernova' || stCheck === 'brillante' || stCheck === 'tenue') {
      litTopicIds.add(s.data.id);
    }
  }
  const showLitLabels = litTopicIds.size > 0 && litTopicIds.size <= 14;
  const labeledTopicsThisFrame = new Set();

  for(const s of stars){
    const stNow = getStarState(s.data.id);
    const isSupernova = stNow === 'supernova';
    const isBrillante = stNow === 'brillante';
    const isTenue = stNow === 'tenue';
    const isLitStar = isSupernova || isBrillante;

    const tw = .9 + .1*Math.sin(t*2.4 + s.phase);
    const a = clamp(s.lit*tw, 0, 1) * lerp(1,.72,dawn);
    const gs = s.size * (isLitStar ? (14 + s.lit*18) : (8 + s.lit*11));
    ctx.globalAlpha = clamp(a*1.15,0,1)*(isLitStar ? 1 : .82);
    ctx.drawImage(glow, s.wx-gs/2, s.wy-gs/2, gs, gs);

    let starColor = LVL_COLOR[s.lv] || '#FFF';
    let isPending = false;
    let isReviewed = false;
    if (isStudentMode) {
      if (isSupernova) starColor = '#FFD166';
      else if (isBrillante) starColor = '#2DD4BF';
      else if (isTenue) starColor = '#F4A261';
      else starColor = '#5B708A';
      isPending = studentPending.has(s.data.id);
      isReviewed = (studentCounts[s.data.id] || 0) > 1 && (studentBest[s.data.id] >= 75);
    } else if (stNow && stNow !== 'apagada') {
      if (isSupernova) { starColor = '#FFD166'; isReviewed = true; }
      else if (isBrillante) { starColor = '#2DD4BF'; isReviewed = true; }
      else if (isTenue) { starColor = '#F4A261'; }
    }

    // Prominent beacon corona + 4-point celestial flare for ignited stars
    if (isLitStar || isTenue) {
      const pulse = 1 + 0.14 * Math.sin(t * 3.1 + s.phase);
      const haloR = Math.max(s.size * (isSupernova ? 11.5 : isBrillante ? 9.5 : 6.8) * pulse, (isLitStar ? 18 : 11) / cam.z);
      const corona = ctx.createRadialGradient(s.wx, s.wy, 0, s.wx, s.wy, haloR);
      if (isSupernova) {
        corona.addColorStop(0, 'rgba(255, 248, 214, 0.95)');
        corona.addColorStop(0.28, 'rgba(242, 193, 78, 0.58)');
        corona.addColorStop(0.65, 'rgba(242, 193, 78, 0.18)');
        corona.addColorStop(1, 'rgba(242, 193, 78, 0)');
      } else if (isBrillante) {
        corona.addColorStop(0, 'rgba(230, 255, 250, 0.92)');
        corona.addColorStop(0.3, 'rgba(45, 212, 191, 0.52)');
        corona.addColorStop(0.68, 'rgba(45, 212, 191, 0.16)');
        corona.addColorStop(1, 'rgba(45, 212, 191, 0)');
      } else {
        corona.addColorStop(0, 'rgba(255, 224, 186, 0.78)');
        corona.addColorStop(0.4, 'rgba(244, 162, 97, 0.34)');
        corona.addColorStop(1, 'rgba(244, 162, 97, 0)');
      }
      ctx.save();
      ctx.globalAlpha = lerp(1, 0.65, dawn);
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(s.wx, s.wy, haloR, 0, 6.28);
      ctx.fill();

      if (isLitStar) {
        const ray = Math.max(s.size * (isSupernova ? 8.2 : 6.4) * pulse, 13 / cam.z);
        ctx.strokeStyle = isSupernova ? 'rgba(255, 226, 138, 0.85)' : 'rgba(130, 248, 232, 0.8)';
        ctx.lineWidth = 1.35 / cam.z;
        ctx.beginPath();
        ctx.moveTo(s.wx - ray, s.wy); ctx.lineTo(s.wx + ray, s.wy);
        ctx.moveTo(s.wx, s.wy - ray); ctx.lineTo(s.wx, s.wy + ray);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.globalAlpha = isLitStar ? 1 : clamp(a+.24,0,1);
    ctx.fillStyle = starColor;
    const coreR = Math.max(s.size*(1 + s.lit*(isLitStar ? .85 : .48)), (isLitStar ? 3.2 : 1.75)/cam.z);
    ctx.beginPath(); ctx.arc(s.wx, s.wy, coreR, 0, 6.28); ctx.fill();

    if (isLitStar) {
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath(); ctx.arc(s.wx, s.wy, coreR * 0.52, 0, 6.28); ctx.fill();
    }

    if (isPending) {
      const pulse = 1 + 0.32 * Math.sin(t * 3.6 + s.phase);
      ctx.strokeStyle = `rgba(242,193,78,${clamp(0.65 + 0.35*Math.sin(t*3.6), 0, 1)})`;
      ctx.lineWidth = 1.7 / cam.z;
      ctx.beginPath();
      ctx.arc(s.wx, s.wy, Math.max(s.size * 3.9 * pulse, 7/cam.z), 0, 6.28);
      ctx.stroke();
    }
    if (isReviewed) {
      ctx.strokeStyle = isSupernova ? 'rgba(242,193,78,0.65)' : 'rgba(45,212,191,0.6)';
      ctx.lineWidth = 1.15 / cam.z;
      ctx.beginPath();
      ctx.arc(s.wx, s.wy, Math.max(s.size * 3.1, 5.2/cam.z), 0, 6.28);
      ctx.stroke();
    }

    if (showLitLabels && (isLitStar || (isStudentMode && isTenue)) && !labeledTopicsThisFrame.has(s.data.id)) {
      labeledTopicsThisFrame.add(s.data.id);
      const shortTitle = String(s.data.title || '').split('—')[0].trim();
      const scr = isStudentMode && (s.data.id in studentBest) ? ` · ${studentBest[s.data.id]}%` : '';
      const tag = `${isSupernova ? '✦' : isBrillante ? '★' : '◐'} ${shortTitle}${scr}`;
      ctx.save();
      ctx.globalAlpha = 0.94 * lerp(1, 0.35, dawn);
      ctx.font = `600 ${10.5/cam.z}px 'IBM Plex Mono',monospace`;
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(3,7,15,0.96)';
      ctx.shadowBlur = 8 / cam.z;
      ctx.fillStyle = isSupernova ? '#FFE082' : isBrillante ? '#7CF5E4' : '#F8C291';
      ctx.fillText(tag, s.wx, s.wy - Math.max(coreR + 9/cam.z, 13/cam.z));
      ctx.restore();
    }
  }
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(3,7,16,0.96)';
  ctx.shadowBlur = 10 / cam.z;
  try{ ctx.letterSpacing = '6px'; }catch(e){}
  for(const sk of SKILLS){
    if(!sk.path || !sk.path.length) continue;
    const topY = Math.max.apply(null, sk.path.map(s=>s.wy)) + 56;
    const isOn = activeSkill && activeSkill.key===sk.key;
    ctx.globalAlpha = (isOn ? 1 : activeSkill ? .26 : .88) * lerp(1,.16,dawn);
    ctx.font = `600 ${15/cam.z}px 'IBM Plex Mono',monospace`;
    ctx.fillStyle = sk.hue;
    ctx.fillText(sk.label.toUpperCase(), sk.cx, topY);

    let litInSkill = 0;
    for (const stStar of sk.path) {
      const stS = getStarState(stStar.data.id);
      if (stS === 'supernova' || stS === 'brillante') litInSkill++;
    }
    ctx.globalAlpha *= .88;
    ctx.font = `500 ${10.5/cam.z}px 'IBM Plex Mono',monospace`;
    if (litInSkill > 0) {
      ctx.fillStyle = '#F2C14E';
      ctx.fillText(`★ ${litInSkill} / ${sk.count} LIT`, sk.cx, topY + 20/cam.z);
    } else {
      ctx.fillStyle = sk.hue;
      ctx.fillText(sk.count + ' STARS', sk.cx, topY + 20/cam.z);
    }
  }
  try{ ctx.letterSpacing = '0px'; }catch(e){}
  ctx.restore();

  ctx.restore();
  ctx.globalAlpha = 1;

  if(hovered && !selected){
    cv.style.cursor='pointer';
    tip.style.opacity=1;
    tip.style.left = mouse.x+'px'; tip.style.top = mouse.y+'px';
    if (isStudentMode) {
      const st = getStarState(hovered.data.id);
      const isPend = studentPending.has(hovered.data.id);
      const scr = studentBest[hovered.data.id];
      let statusTxt = '';
      if (st === 'supernova') statusTxt = ` · <span style="color:var(--gold);">✦ SUPERNOVA ${scr}%</span>${isPend ? ' · 📌 Quest Assigned' : ''}`;
      else if (st === 'brillante') statusTxt = ` · <span style="color:var(--teal);">★ PASSED ${scr}%</span>${isPend ? ' · 📌 Quest Assigned' : ''}`;
      else if (st === 'tenue') statusTxt = ` · <span style="color:#E06A5C;">⟳ IN PROGRESS ${scr}%</span>${isPend ? ' · 📌 Quest Assigned' : ''}`;
      else if (isPend) statusTxt = ' · <span style="color:var(--gold);">◎ PENDING QUEST</span>';
      else statusTxt = ' · <span style="color:var(--muted);">○ Not attempted</span>';
      tip.innerHTML = `<b>✦</b> ${hovered.data.title} · ${hovered.data.level}${statusTxt}`;
    } else {
      let localTag = '';
      if (window.EAAuroraMethod) {
        const lp = window.EAAuroraMethod.getTopicProgress(hovered.data.id);
        if (lp.supernova) localTag = ' · <span style="color:var(--gold);">✦ SUPERNOVA 5/5</span>';
        else if (lp.lit) localTag = ` · <span style="color:var(--teal);">★ LIT ${lp.completedCount}/5</span>`;
        else if (lp.completedCount > 0) localTag = ` · <span style="color:var(--gold);">◐ IN PROGRESS ${lp.completedCount}/5</span>`;
      }
      tip.innerHTML = `<b>✦</b> ${hovered.data.title} · ${hovered.data.level}${localTag}`;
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
    if (typeof firebase !== 'undefined') {
      const cfg = (typeof firebaseConfig !== 'undefined') ? firebaseConfig : {
        apiKey: fbKey,
        authDomain: "sanguine-fusion-403621.firebaseapp.com",
        projectId: "sanguine-fusion-403621",
        storageBucket: "sanguine-fusion-403621.firebasestorage.app",
        messagingSenderId: "1048421550101",
        appId: "1:1048421550101:web:c068b31ef9873cd525a61c"
      };

      if (!firebase.apps.length) {
        firebase.initializeApp(cfg);
      }
      const db = firebase.firestore();
      const docRef = db.collection('estudiantes').doc(studentToken);

      let snap = null;
      try {
        const timeoutDoc = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500));
        snap = await Promise.race([docRef.get(), timeoutDoc]);
      } catch(e) {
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
      }

      if (snap && snap.exists) {
        studentData = snap.data();
        isStudentMode = true;
      }

      // Query subcollections with timeout & REST fallback
      const fetchResultsPromise = (async () => {
        try {
          const t = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500));
          return await Promise.race([docRef.collection('resultados').get(), t]);
        } catch(e) {
          try {
            const r = await fetch(`https://firestore.googleapis.com/v1/projects/sanguine-fusion-403621/databases/(default)/documents/estudiantes/${encodeURIComponent(studentToken)}/resultados?key=${fbKey}`);
            if (r.ok) {
              const resJson = await r.json();
              return {
                docs: (resJson.documents || []).map(d => ({
                  data: () => ({
                    temaId: d.fields?.temaId?.stringValue,
                    score: Number(d.fields?.score?.integerValue || d.fields?.score?.stringValue || 0),
                    fecha: d.fields?.fecha?.timestampValue || d.createTime
                  })
                }))
              };
            }
          } catch(err){}
          return { docs: [] };
        }
      })();

      const fetchTasksPromise = (async () => {
        try {
          const t = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500));
          return await Promise.race([docRef.collection('tareas').get(), t]);
        } catch(e) {
          try {
            const r = await fetch(`https://firestore.googleapis.com/v1/projects/sanguine-fusion-403621/databases/(default)/documents/estudiantes/${encodeURIComponent(studentToken)}/tareas?key=${fbKey}`);
            if (r.ok) {
              const resJson = await r.json();
              return {
                docs: (resJson.documents || []).map(d => ({
                  data: () => ({
                    temaId: d.fields?.temaId?.stringValue,
                    estado: d.fields?.estado?.stringValue || 'pendiente'
                  })
                }))
              };
            }
          } catch(err){}
          return { docs: [] };
        }
      })();

      const [rq, tq] = await Promise.all([fetchResultsPromise, fetchTasksPromise]);

      if (rq && rq.docs) {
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
        tq.docs.forEach(d => {
          const tr = d.data();
          if (!tr || !tr.temaId) return;
          if (tr.estado === 'hecha') {
            studentCompleted.add(tr.temaId);
            studentPending.delete(tr.temaId);
          } else {
            studentPending.add(tr.temaId);
          }
        });
      }
    }
  } catch (err) {
    console.warn('Student cloud load deferred:', err);
  }

  // Also read and incorporate local progress from exercises/exams completed on this device
  try {
    const localP = JSON.parse(localStorage.getItem('ea_progreso') || '{}');
    for (const tId of Object.keys(localP)) {
      const item = localP[tId];
      const s = Number(item.pct != null ? item.pct : item.score);
      if (!isNaN(s) && s >= 0) {
        const prev = studentBest[tId] || 0;
        if (!(tId in studentBest) || s > prev) {
          studentBest[tId] = s;
          studentCounts[tId] = (studentCounts[tId] || 0) + 1;
        }
      }
    }
  } catch(e) {}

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
    taglineEl.innerHTML = `✦ <b style="color:var(--gold);">${studentData.nombre}</b>'s Sky · Level ${studentData.nivel || '—'}`;
  }

  const backAulaBtn = $('btn-back-aula');
  if (backAulaBtn) {
    backAulaBtn.href = `${ROOT_PREFIX}aula/estudiante.html?t=${encodeURIComponent(studentToken)}`;
    backAulaBtn.innerHTML = `👤 My Personal Link`;
    backAulaBtn.title = `Go to ${studentData.nombre || 'student'}'s personal portal`;
    backAulaBtn.style.display = 'inline-block';
  }

  const supernovas = Object.values(studentBest).filter(s => s >= 85).length;
  const brillantes = Object.values(studentBest).filter(s => s >= 75 && s < 85).length;
  const tenues = Object.values(studentBest).filter(s => s < 75).length;
  const pendingCount = studentPending.size;

  const totalEssence = (supernovas * 100) + (brillantes * 60) + (tenues * 25) + (studentCompleted.size * 50);
  $('esencia').textContent = `✦ ${totalEssence} ESSENCE`;

  const heroTitle = $('hero-title');
  if (heroTitle) {
    heroTitle.style.display = 'none';
  }
  const heroSub = $('hero-sub');
  if (heroSub) {
    heroSub.innerHTML = `<b style="color:var(--gold);">${supernovas}</b> Supernovas (≥85%) · <b style="color:var(--teal);">${brillantes}</b> Passed · <b style="color:#E06A5C;">${tenues}</b> In Progress${pendingCount ? ` · <b style="color:var(--gold);">◎ ${pendingCount}</b> Pending Assignment${pendingCount !== 1 ? 's' : ''}` : ''}`;
  }

  if (pendingCount > 0) {
    setAurora('explicando');
    say(`Welcome back, <b>${firstName}</b>! ✨ You have <b>${pendingCount} assigned quest(s)</b> pulsing with a golden ring in your sky. Tap one to begin!`);
  } else if (supernovas > 0) {
    setAurora('celebrando');
    say(`Welcome back, <b>${firstName}</b>! ✨ Your sky is radiant with <b>${supernovas} mastered supernovas</b>. Ready to ignite more?`);
  } else {
    setAurora('saludo');
    say(`Welcome to your sky, <b>${firstName}</b>! ✨ Drift toward any constellation to start your path.`);
  }

  $('btn-ignite').textContent = `✨ ${firstName}'s Galaxy`;
  $('btn-ignite').onclick = () => {
    setAurora('celebrando');
    say(`<b>${firstName}'s Mastery Sky:</b><br>✦ <b>${supernovas}</b> Supernovas (≥85%)<br>★ <b>${brillantes}</b> Proficient (75–84%)<br>⟳ <b>${tenues}</b> In Progress<br>◎ <b>${pendingCount}</b> Pending Quests<br><br><a href="${ROOT_PREFIX}aula/estudiante.html?t=${encodeURIComponent(studentToken)}" style="color:var(--gold); text-decoration:underline; font-weight:600;">👤 Go to My Personal Link</a>`);
  };
}

/* ---------- boot ---------- */
skillDesc.textContent = 'Six skills. One sky. Pick a constellation or touch a star.';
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

