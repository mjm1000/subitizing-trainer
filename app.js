// 1. SUPABASE CONFIGURATION
const SUPABASE_URL = "https://lwvgvxnmowpqqeeknfsp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_jeH4XhbKRUZlvrW2QMlxLw_IRN47VlM";
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// State
let currentStudent = null;
let studentProgress = [];
let currentItem = null;
let startTime = 0;
let flashTimeout = null;
let isAnswering = false;

// Mission Tracking
const MISSION_LENGTH = 12;
let missionCount = 0;
let missionCorrect = 0;
let missionInstant = 0;
let missionXP = 0;

// Define the practice deck (types: dots, tenframe, dice, rekenrek, fingers)
const ITEM_DECK = [];
for (let i = 1; i <= 10; i++) {
  ITEM_DECK.push({ type: 'tenframe', value: i, key: `tenframe_${i}` });
  ITEM_DECK.push({ type: 'rekenrek', value: i, key: `rekenrek_${i}` });
  ITEM_DECK.push({ type: 'fingers', value: i, key: `fingers_${i}` });
  if (i <= 6) ITEM_DECK.push({ type: 'dice', value: i, key: `dice_${i}` });
  if (i <= 4) ITEM_DECK.push({ type: 'dots', value: i, key: `dots_${i}` });
}

// DOM Elements
const loginScreen = document.getElementById('login-screen');
const practiceScreen = document.getElementById('practice-screen');
const summaryScreen = document.getElementById('summary-screen');
const statsBar = document.getElementById('stats-bar');
const visualStage = document.getElementById('visual-stage');
const feedbackArea = document.getElementById('feedback-area');
const repLabel = document.getElementById('representation-label');
const progressFill = document.getElementById('mission-progress-fill');

// Build Number Pad (1-10)
const numPad = document.getElementById('number-pad');
for (let i = 1; i <= 10; i++) {
  const btn = document.createElement('button');
  btn.className = 'num-btn';
  btn.textContent = i;
  btn.onclick = () => handleAnswer(i);
  numPad.appendChild(btn);
}

// Event Listeners
document.getElementById('start-btn').onclick = loginStudent;
document.getElementById('flash-btn').onclick = () => flashVisual(currentItem);
document.getElementById('play-again-btn').onclick = startMission;
document.getElementById('done-btn').onclick = () => {
  summaryScreen.classList.add('hidden');
  statsBar.classList.add('hidden');
  loginScreen.classList.remove('hidden');
  document.getElementById('username-input').value = '';
};

// 2. LOGIN & LOAD DATA
async function loginStudent() {
  const name = document.getElementById('username-input').value.trim();
  if (!name) return alert('Please enter a nickname!');

  try {
    let { data: student, error: fetchError } = await supabaseClient
      .from('students')
      .select('*')
      .eq('name', name)
      .maybeSingle();

    if (fetchError) throw fetchError;

    if (!student) {
      const { data: newStudent, error: insertError } = await supabaseClient
        .from('students')
        .insert([{ name }])
        .select()
        .single();

      if (insertError) throw insertError;
      student = newStudent;
    }

    currentStudent = student;

    const { data: prog, error: progError } = await supabaseClient
      .from('progress')
      .select('*')
      .eq('student_id', currentStudent.id);

    if (progError) throw progError;
    studentProgress = prog || [];

    updateStatsUI();
    startMission();
  } catch (err) {
    console.error('Login error:', err);
    alert('Could not start mission: ' + (err.message || err));
  }
}

function updateStatsUI() {
  document.getElementById('student-name').textContent = currentStudent.name;
  document.getElementById('student-level').textContent = currentStudent.level;
  document.getElementById('student-streak').textContent = currentStudent.streak;
  document.getElementById('student-xp').textContent = currentStudent.xp;
}

// 3. MISSION CONTROL
function startMission() {
  missionCount = 0;
  missionCorrect = 0;
  missionInstant = 0;
  missionXP = 0;
  isAnswering = false;
  updateProgressBar();

  summaryScreen.classList.add('hidden');
  loginScreen.classList.add('hidden');
  statsBar.classList.remove('hidden');
  practiceScreen.classList.remove('hidden');

  loadNextItem();
}

function updateProgressBar() {
  if (!progressFill) return;
  const pct = Math.min(100, (missionCount / MISSION_LENGTH) * 100);
  progressFill.style.width = `${pct}%`;
}

function showMissionSummary() {
  clearTimeout(flashTimeout);
  practiceScreen.classList.add('hidden');
  summaryScreen.classList.remove('hidden');

  const accuracy = Math.round((missionCorrect / MISSION_LENGTH) * 100);
  document.getElementById('summary-accuracy').textContent = `${accuracy}%`;
  document.getElementById('summary-instant').textContent = missionInstant;
  document.getElementById('summary-xp').textContent = `+${missionXP}`;

  confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
}

// 4. SPACED REPETITION ENGINE (SM-2)
function loadNextItem() {
  isAnswering = false;
  feedbackArea.textContent = '';
  const now = new Date();

  const dueItems = ITEM_DECK.filter(item => {
    const record = studentProgress.find(p => p.item_key === item.key);
    return !record || new Date(record.next_review) <= now;
  });

  const pool = dueItems.length > 0 ? dueItems : ITEM_DECK;
  currentItem = pool[Math.floor(Math.random() * pool.length)];

  repLabel.textContent = currentItem.type.toUpperCase();
  flashVisual(currentItem);
}

function calculateSM2(record, quality) {
  let rep = record ? record.repetition : 0;
  let interval = record ? record.interval : 1;
  let ease = record ? record.ease_factor : 2.5;

  if (quality >= 3) {
    if (rep === 0) interval = 1;
    else if (rep === 1) interval = 3;
    else interval = Math.round(interval * ease);
    rep++;
  } else {
    rep = 0;
    interval = 1;
  }

  ease = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (ease < 1.3) ease = 1.3;

  const nextReview = new Date();
  nextReview.setDate(nextReview.getDate() + interval);

  return { repetition: rep, interval, ease_factor: ease, next_review: nextReview.toISOString() };
}

async function handleAnswer(guess) {
  if (!currentItem || isAnswering) return;
  isAnswering = true;

  const responseTime = (Date.now() - startTime) / 1000;
  const isCorrect = guess === currentItem.value;

  let quality = 1;
  if (isCorrect) {
    quality = responseTime < 2.5 ? 5 : 3;
    feedbackArea.textContent = responseTime < 2.5 ? '⚡ Instant Subitize! +15 XP' : '✅ Correct! +10 XP';
    feedbackArea.className = 'correct';

    const xpEarned = responseTime < 2.5 ? 15 : 10;
    currentStudent.xp += xpEarned;
    currentStudent.streak += 1;

    missionCorrect += 1;
    if (responseTime < 2.5) missionInstant += 1;
    missionXP += xpEarned;

    const newLevel = Math.floor(currentStudent.xp / 100) + 1;
    if (newLevel > currentStudent.level) {
      currentStudent.level = newLevel;
      confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
      feedbackArea.textContent = `🎉 LEVEL UP! Welcome to Level ${newLevel}!`;
    } else if (currentStudent.streak % 5 === 0) {
      confetti({ particleCount: 60, spread: 50, origin: { y: 0.7 } });
    }
  } else {
    feedbackArea.textContent = `Not quite! That was ${currentItem.value}.`;
    feedbackArea.className = 'incorrect';
    currentStudent.streak = 0;
  }

  // Update UI and progress bar immediately
  updateStatsUI();
  missionCount += 1;
  updateProgressBar();

  // Save to Supabase without blocking the next question or Victory Screen
  try {
    await supabaseClient
      .from('students')
      .update({ xp: currentStudent.xp, level: currentStudent.level, streak: currentStudent.streak })
      .eq('id', currentStudent.id);

    const existingRecord = studentProgress.find(p => p.item_key === currentItem.key);
    const newSM2 = calculateSM2(existingRecord, quality);

    if (existingRecord) {
      await supabaseClient.from('progress').update(newSM2).eq('id', existingRecord.id);
      Object.assign(existingRecord, newSM2);
    } else {
      const { data } = await supabaseClient
        .from('progress')
        .insert([{ student_id: currentStudent.id, item_key: currentItem.key, ...newSM2 }])
        .select()
        .single();
      if (data) studentProgress.push(data);
    }
  } catch (err) {
    console.error('Error saving progress:', err);
  }

  if (missionCount >= MISSION_LENGTH) {
    setTimeout(showMissionSummary, 1000);
  } else {
    setTimeout(loadNextItem, 1200);
  }
}

// 5. FLASH LOGIC & SVG VISUAL RENDERERS
function flashVisual(item) {
  clearTimeout(flashTimeout);
  visualStage.innerHTML = renderSVG(item.type, item.value);
  startTime = Date.now();

  flashTimeout = setTimeout(() => {
    visualStage.innerHTML = '<span style="color:#94a3b8; font-size:24px;">?</span>';
  }, 1500);
}

function renderSVG(type, val) {
  if (type === 'tenframe') return drawTenFrame(val);
  if (type === 'dice') return drawDice(val);
  if (type === 'rekenrek') return drawRekenrek(val);
  if (type === 'fingers') return drawFingers(val);
  return drawDots(val);
}

function drawTenFrame(n) {
  let cells = '';
  for (let i = 0; i < 10; i++) {
    const x = (i % 5) * 50 + 25;
    const y = Math.floor(i / 5) * 50 + 50;
    cells += `<rect x="${x}" y="${y}" width="50" height="50" fill="none" stroke="#334155" stroke-width="3"/>`;
    if (i < n) {
      cells += `<circle cx="${x + 25}" cy="${y + 25}" r="16" fill="#4f46e5"/>`;
    }
  }
  return `<svg width="300" height="200">${cells}</svg>`;
}

function drawRekenrek(n) {
  const topCount = Math.min(n, 5);
  const botCount = Math.max(0, n - 5);
  let svg = `<line x1="20" y1="70" x2="280" y2="70" stroke="#64748b" stroke-width="4"/>`;
  svg += `<line x1="20" y1="130" x2="280" y2="130" stroke="#64748b" stroke-width="4"/>`;

  for (let i = 0; i < topCount; i++) {
    svg += `<circle cx="${40 + i * 32}" cy="70" r="14" fill="#ef4444" stroke="#991b1b" stroke-width="2"/>`;
  }
  for (let i = 0; i < botCount; i++) {
    svg += `<circle cx="${40 + i * 32}" cy="130" r="14" fill="#ffffff" stroke="#334155" stroke-width="2"/>`;
  }
  return `<svg width="300" height="200">${svg}</svg>`;
}

function drawDice(n) {
  const coords = {
    1: [[75, 75]],
    2: [[40, 40], [110, 110]],
    3: [[40, 40], [75, 75], [110, 110]],
    4: [[40, 40], [110, 40], [40, 110], [110, 110]],
    5: [[40, 40], [110, 40], [75, 75], [40, 110], [110, 110]],
    6: [[40, 40], [110, 40], [40, 75], [110, 75], [40, 110], [110, 110]]
  };
  let dots = coords[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="14" fill="#1e293b"/>`).join('');
  return `<svg width="150" height="150"><rect x="5" y="5" width="140" height="140" rx="20" fill="#ffffff" stroke="#1e293b" stroke-width="4"/>${dots}</svg>`;
}

function drawDots(n) {
  let dots = '';
  for (let i = 0; i < n; i++) {
    const cx = 40 + Math.random() * 220;
    const cy = 40 + Math.random() * 120;
    dots += `<circle cx="${cx}" cy="${cy}" r="12" fill="#0ea5e9"/>`;
  }
  return `<svg width="300" height="200">${dots}</svg>`;
}

function drawHand(count, offsetX, mirror = false) {
  // Natural finger order: index, middle, ring, pinky, then thumb
  const fingerDefs = [
    { x: 30, y: 28, h: 62, w: 16, r: 8 },  // index
    { x: 50, y: 18, h: 72, w: 16, r: 8 },  // middle
    { x: 70, y: 26, h: 64, w: 16, r: 8 },  // ring
    { x: 90, y: 40, h: 50, w: 14, r: 7 },  // pinky
    { x: 6,  y: 78, h: 42, w: 16, r: 8, rot: -28 } // thumb
  ];

  const fill = '#fcd34d';
  const stroke = '#b45309';

  let fingers = '';
  for (let i = 0; i < count; i++) {
    const f = fingerDefs[i];
    if (f.rot) {
      fingers += `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="${f.r}" fill="${fill}" stroke="${stroke}" stroke-width="3" transform="rotate(${f.rot} ${f.x + f.w / 2} ${f.y + f.h})"/>`;
    } else {
      fingers += `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="${f.r}" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`;
    }
  }

  // Palm
  const palm = `<rect x="26" y="78" width="80" height="68" rx="22" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`;

  const transform = mirror
    ? `translate(${offsetX + 120}, 10) scale(-1, 1)`
    : `translate(${offsetX}, 10)`;

  return `<g transform="${transform}">${fingers}${palm}</g>`;
}

function drawFingers(n) {
  const leftCount = Math.min(n, 5);
  const rightCount = Math.max(0, n - 5);

  if (rightCount === 0) {
    return `<svg width="300" height="175">${drawHand(leftCount, 90, false)}</svg>`;
  }

  return `<svg width="300" height="175">
    ${drawHand(leftCount, 20, false)}
    ${drawHand(rightCount, 160, true)}
  </svg>`;
}