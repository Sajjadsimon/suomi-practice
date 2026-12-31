import {
  getTheme,
  setTheme,
  loadProgress,
  saveProgress,
  clearProgress,
  loadContentData,
  saveCustomContent,
  clearCustomContent,
  buildIndexes,
} from './storage.js';

const SUBJECT_BLOCK_SIZE = 3;

const state = {
  tab: 'practice', // 'practice' | 'browse' | 'points' | 'settings'
  data: null,
  dataSource: 'bundled',
  indexes: null,
  progress: loadProgress(),

  // Practice setup
  selectedMode: 'en-to-fi', // 'en-to-fi' | 'fi-partner' | 'situation'
  scopeType: 'subject', // 'subject' | 'category' | 'random'
  selectedCategory: '',
  selectedSubjectKey: '', // `${category}|||${subject}`

  // Active session
  session: null,

  // Browse & Points filters
  browseQuery: '',
  browseCategory: 'all',
  pointsQuery: '',
};

const els = {
  main: document.getElementById('main-content'),
  headerTitle: document.getElementById('header-title'),
  btnBack: document.getElementById('btn-back'),
  btnTheme: document.getElementById('btn-theme'),
  bottomNav: document.getElementById('bottom-nav'),
  navTabs: document.querySelectorAll('.nav-tab'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalTitle: document.getElementById('modal-title'),
  modalBody: document.getElementById('modal-body'),
  btnCloseModal: document.getElementById('btn-close-modal'),
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

async function init() {
  setTheme(getTheme());
  registerServiceWorker();
  bindGlobalEvents();
  await reloadData();
  render();
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function reloadData() {
  const { data, source } = await loadContentData();
  state.data = data;
  state.dataSource = source;
  state.indexes = buildIndexes(data);

  if (state.indexes.categories.length > 0 && !state.selectedCategory) {
    state.selectedCategory = state.indexes.categories[0];
  }
  if (state.indexes.subjects.length > 0 && !state.selectedSubjectKey) {
    const first = state.indexes.subjects[0];
    state.selectedSubjectKey = `${first.category}|||${first.subject}`;
  }
}

function bindGlobalEvents() {
  els.navTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.session = null;
      state.tab = btn.dataset.tab;
      render();
    });
  });

  els.btnBack.addEventListener('click', () => {
    state.session = null;
    render();
  });

  els.btnTheme.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const isDark =
      current === 'dark' ||
      (!current && window.matchMedia('(prefers-color-scheme: dark)').matches);
    setTheme(isDark ? 'light' : 'dark');
  });

  els.btnCloseModal.addEventListener('click', closeModal);
  els.modalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.modalBackdrop) closeModal();
  });
}

function openModal(title, html) {
  els.modalTitle.textContent = title;
  els.modalBody.innerHTML = html;
  els.modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  els.modalBackdrop.classList.add('hidden');
}

function render() {
  // Update nav visibility
  const inSession = Boolean(state.session);
  els.bottomNav.classList.toggle('hidden', inSession);
  els.btnBack.classList.toggle('hidden', !inSession);

  els.navTabs.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === state.tab);
  });

  if (inSession) {
    els.headerTitle.textContent = modeLabel(state.session.mode);
    renderSession();
    return;
  }

  const titles = {
    practice: 'Suomi Practice',
    browse: 'Browse Exchanges',
    points: 'Key Points',
    settings: 'Offline Data',
  };
  els.headerTitle.textContent = titles[state.tab] || 'Suomi Practice';

  if (state.tab === 'practice') renderPracticeHome();
  else if (state.tab === 'browse') renderBrowse();
  else if (state.tab === 'points') renderPointsLibrary();
  else if (state.tab === 'settings') renderSettings();
}

function modeLabel(mode) {
  if (mode === 'en-to-fi') return 'EN → FI Recall';
  if (mode === 'fi-partner') return 'FI Partner Recall';
  return 'Situation Roleplay';
}

/* ==================== PRACTICE HOME ==================== */

function renderPracticeHome() {
  const { categories, subjects } = state.indexes;

  const modes = [
    {
      id: 'en-to-fi',
      num: '1',
      name: 'EN → FI Recall',
      desc: 'See English Question → reveal Finnish → see English Answer → reveal Finnish.',
    },
    {
      id: 'fi-partner',
      num: '2',
      name: 'FI → Partner Recall',
      desc: 'See one part in Finnish (randomly Q or A), recall the other. Check English anytime.',
    },
    {
      id: 'situation',
      num: '3',
      name: 'Situation Roleplay',
      desc: 'Read the situation in English, build the full exchange, then check.',
    },
  ];

  let scopeControlHtml = '';
  if (state.scopeType === 'subject') {
    scopeControlHtml = `
      <select id="select-subject" class="select-input">
        ${subjects
          .map((s) => {
            const key = `${s.category}|||${s.subject}`;
            const sel = key === state.selectedSubjectKey ? 'selected' : '';
            return `<option value="${escapeHtml(key)}" ${sel}>${escapeHtml(s.category)} — ${escapeHtml(s.subject)} (${s.count})</option>`;
          })
          .join('')}
      </select>
    `;
  } else if (state.scopeType === 'category') {
    scopeControlHtml = `
      <select id="select-category" class="select-input">
        ${categories
          .map((c) => {
            const sel = c === state.selectedCategory ? 'selected' : '';
            const count = Array.from(state.indexes.categoriesMap.get(c).values()).reduce(
              (acc, list) => acc + list.length,
              0
            );
            return `<option value="${escapeHtml(c)}" ${sel}>${escapeHtml(c)} (${count} exchanges)</option>`;
          })
          .join('')}
      </select>
    `;
  } else {
    scopeControlHtml = `
      <p class="card-sub">Picks a random category and subject, completes 3 exchanges, then switches to another subject in the same category.</p>
    `;
  }

  els.main.innerHTML = `
    <div class="stat-grid">
      <div class="stat-box">
        <div class="stat-num">${state.data.exchanges.length}</div>
        <div class="stat-label">Exchanges</div>
      </div>
      <div class="stat-box">
        <div class="stat-num">${subjects.length}</div>
        <div class="stat-label">Subjects</div>
      </div>
      <div class="stat-box">
        <div class="stat-num">${state.progress.totalCompleted}</div>
        <div class="stat-label">Practiced</div>
      </div>
    </div>

    <div class="section-label">1. Choose Practice Mode</div>
    <div class="mode-list">
      ${modes
        .map(
          (m) => `
        <button class="mode-option ${state.selectedMode === m.id ? 'selected' : ''}" data-mode="${m.id}">
          <div class="mode-icon">${m.num}</div>
          <div>
            <div class="mode-name">${m.name}</div>
            <div class="mode-desc">${m.desc}</div>
          </div>
        </button>
      `
        )
        .join('')}
    </div>

    <div class="section-label">2. Pick Starting Topic</div>
    <div class="card">
      <div class="segmented">
        <button class="segmented-btn ${state.scopeType === 'subject' ? 'active' : ''}" data-scope="subject">Subject</button>
        <button class="segmented-btn ${state.scopeType === 'category' ? 'active' : ''}" data-scope="category">Category</button>
        <button class="segmented-btn ${state.scopeType === 'random' ? 'active' : ''}" data-scope="random">Random</button>
      </div>
      ${scopeControlHtml}
    </div>

    <button id="btn-start-session" class="btn btn-primary">Start Practice</button>
  `;

  els.main.querySelectorAll('.mode-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedMode = btn.dataset.mode;
      renderPracticeHome();
    });
  });

  els.main.querySelectorAll('.segmented-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.scopeType = btn.dataset.scope;
      renderPracticeHome();
    });
  });

  const selSubj = document.getElementById('select-subject');
  if (selSubj) {
    selSubj.addEventListener('change', (e) => {
      state.selectedSubjectKey = e.target.value;
    });
  }

  const selCat = document.getElementById('select-category');
  if (selCat) {
    selCat.addEventListener('change', (e) => {
      state.selectedCategory = e.target.value;
    });
  }

  document.getElementById('btn-start-session').addEventListener('click', startSession);
}

/* ==================== SESSION ENGINE ==================== */

function startSession() {
  const { categories, categoriesMap } = state.indexes;
  let category = '';
  let subject = '';

  if (state.scopeType === 'subject') {
    const [c, s] = state.selectedSubjectKey.split('|||');
    category = c;
    subject = s;
  } else if (state.scopeType === 'category') {
    category = state.selectedCategory;
    const subjList = Array.from(categoriesMap.get(category).keys());
    subject = pickRandom(subjList);
  } else {
    category = pickRandom(categories);
    const subjList = Array.from(categoriesMap.get(category).keys());
    subject = pickRandom(subjList);
  }

  state.session = {
    mode: state.selectedMode,
    category,
    subject,
    subjectStreak: 0, // 0..2; after 3rd completed exchange, switch to another subject in same category
    usedInSession: new Set(),
    currentExchange: null,
    step: '',
    partnerPromptSide: 'question', // for mode 2
    showEnglishPrompt: false,
    showEnglishRevealed: false,
  };

  loadNextExchange(false);
  render();
}

function loadNextExchange(advanceStreak = true) {
  const s = state.session;
  if (!s) return;

  if (advanceStreak) {
    s.subjectStreak += 1;
    // After 3 exchanges in the same subject, switch to another random subject in the same category
    if (s.subjectStreak >= SUBJECT_BLOCK_SIZE) {
      switchToAnotherSubjectInCategory();
    }
  }

  const subjMap = state.indexes.categoriesMap.get(s.category);
  let pool = subjMap.get(s.subject) || [];
  let candidates = pool.filter((ex) => !s.usedInSession.has(ex.id));

  // If all exchanges in this subject were already used in this session,
  // try switching to another subject in the same category before repeating
  if (candidates.length === 0) {
    const switched = switchToAnotherSubjectInCategory(true);
    if (switched) {
      pool = state.indexes.categoriesMap.get(s.category).get(s.subject) || [];
      candidates = pool.filter((ex) => !s.usedInSession.has(ex.id));
    }
  }

  // If still empty (e.g. entire category exhausted), reset used set for this pool
  if (candidates.length === 0) {
    pool.forEach((ex) => s.usedInSession.delete(ex.id));
    candidates = pool;
  }

  const nextEx = pickRandom(candidates);
  s.usedInSession.add(nextEx.id);
  s.currentExchange = nextEx;
  s.showEnglishPrompt = false;
  s.showEnglishRevealed = false;

  if (s.mode === 'en-to-fi') {
    s.step = 'q-prompt';
  } else if (s.mode === 'fi-partner') {
    s.partnerPromptSide = Math.random() < 0.5 ? 'question' : 'answer';
    s.step = 'partner-prompt';
  } else {
    s.step = 'sit-prompt';
  }
}

function switchToAnotherSubjectInCategory(onlyWithUnused = false) {
  const s = state.session;
  const subjMap = state.indexes.categoriesMap.get(s.category);
  const allSubjects = Array.from(subjMap.keys()).filter((name) => name !== s.subject);

  let eligible = allSubjects;
  if (onlyWithUnused) {
    eligible = allSubjects.filter((name) =>
      subjMap.get(name).some((ex) => !s.usedInSession.has(ex.id))
    );
  }

  if (eligible.length > 0) {
    s.subject = pickRandom(eligible);
    s.subjectStreak = 0;
    return true;
  }
  s.subjectStreak = 0;
  return false;
}

function markExchangeCompleted(exId) {
  if (!state.progress.seenIds.includes(exId)) {
    state.progress.seenIds.push(exId);
  }
  state.progress.totalCompleted += 1;
  saveProgress(state.progress);
}

function renderSession() {
  const s = state.session;
  const ex = s.currentExchange;
  const streakDisplay = s.subjectStreak + 1;

  const dotsHtml = Array.from({ length: SUBJECT_BLOCK_SIZE }, (_, i) => {
    const filled = i < streakDisplay ? 'filled' : '';
    return `<span class="dot ${filled}"></span>`;
  }).join('');

  let cardHtml = '';
  let actionHtml = '';
  let isExchangeComplete = false;

  if (s.mode === 'en-to-fi') {
    const showQFi = s.step !== 'q-prompt';
    const showA = s.step === 'a-prompt' || s.step === 'a-revealed';
    const showAFi = s.step === 'a-revealed';
    isExchangeComplete = s.step === 'a-revealed';

    cardHtml = `
      <div class="turn-block ${showQFi ? 'revealed' : ''}">
        <div class="turn-label"><span>Question</span></div>
        <p class="en-prompt">${escapeHtml(ex.question.en)}</p>
        ${showQFi ? `<p class="fi-text" style="margin-top:8px;">${escapeHtml(ex.question.fi)}</p>` : ''}
      </div>
      ${
        showA
          ? `
        <div class="turn-block ${showAFi ? 'revealed' : ''}">
          <div class="turn-label"><span>Answer</span></div>
          <p class="en-prompt">${escapeHtml(ex.answer.en)}</p>
          ${showAFi ? `<p class="fi-text" style="margin-top:8px;">${escapeHtml(ex.answer.fi)}</p>` : ''}
        </div>
      `
          : ''
      }
    `;

    if (s.step === 'q-prompt') {
      actionHtml = `<button id="btn-step" class="btn btn-primary">Show Finnish</button>`;
    } else if (s.step === 'q-revealed') {
      actionHtml = `<button id="btn-step" class="btn btn-primary">Next: Answer</button>`;
    } else if (s.step === 'a-prompt') {
      actionHtml = `<button id="btn-step" class="btn btn-primary">Show Finnish</button>`;
    } else {
      actionHtml = `<button id="btn-next-ex" class="btn btn-success">Next Exchange →</button>`;
    }
  } else if (s.mode === 'fi-partner') {
    const promptKey = s.partnerPromptSide;
    const targetKey = promptKey === 'question' ? 'answer' : 'question';
    const promptLabel = promptKey === 'question' ? 'Question (Prompt)' : 'Answer (Prompt)';
    const targetLabel = targetKey === 'question' ? 'Question (Recall)' : 'Answer (Recall)';
    const revealed = s.step === 'partner-revealed';
    isExchangeComplete = revealed;

    cardHtml = `
      <div class="turn-block revealed">
        <div class="turn-label">
          <span>${promptLabel}</span>
          <button id="btn-toggle-en-prompt" class="btn btn-secondary btn-sm">
            ${s.showEnglishPrompt ? 'Hide English' : 'Show English'}
          </button>
        </div>
        <p class="fi-text">${escapeHtml(ex[promptKey].fi)}</p>
        ${s.showEnglishPrompt ? `<p class="en-text">${escapeHtml(ex[promptKey].en)}</p>` : ''}
      </div>

      ${
        revealed
          ? `
        <div class="turn-block revealed">
          <div class="turn-label">
            <span>${targetLabel}</span>
            <button id="btn-toggle-en-revealed" class="btn btn-secondary btn-sm">
              ${s.showEnglishRevealed ? 'Hide English' : 'Show English'}
            </button>
          </div>
          <p class="fi-text">${escapeHtml(ex[targetKey].fi)}</p>
          ${s.showEnglishRevealed ? `<p class="en-text">${escapeHtml(ex[targetKey].en)}</p>` : ''}
        </div>
      `
          : `
        <div class="turn-block">
          <div class="turn-label"><span>${targetLabel}</span></div>
          <p class="card-sub">Try to recall the other part in Finnish, then tap below.</p>
        </div>
      `
      }
    `;

    if (!revealed) {
      actionHtml = `<button id="btn-step" class="btn btn-primary">Show Other Part</button>`;
    } else {
      actionHtml = `<button id="btn-next-ex" class="btn btn-success">Next Exchange →</button>`;
    }
  } else {
    // Mode 3: Situation Roleplay
    const revealed = s.step === 'sit-revealed';
    isExchangeComplete = revealed;

    cardHtml = `
      <div class="situation-box">
        <div class="situation-title">Situation</div>
        <p class="situation-text">${escapeHtml(ex.situation || `${ex.category} — ${ex.subject}`)}</p>
      </div>
      ${
        revealed
          ? `
        <div class="turn-block revealed">
          <div class="turn-label"><span>Question</span></div>
          <p class="fi-text">${escapeHtml(ex.question.fi)}</p>
          <p class="en-text">${escapeHtml(ex.question.en)}</p>
        </div>
        <div class="turn-block revealed">
          <div class="turn-label"><span>Answer</span></div>
          <p class="fi-text">${escapeHtml(ex.answer.fi)}</p>
          <p class="en-text">${escapeHtml(ex.answer.en)}</p>
        </div>
      `
          : `<p class="card-sub">Imagine both parts of the exchange in Finnish, then tap Show Exchange.</p>`
      }
    `;

    if (!revealed) {
      actionHtml = `<button id="btn-step" class="btn btn-primary">Show Exchange</button>`;
    } else {
      actionHtml = `<button id="btn-next-ex" class="btn btn-success">Next Exchange →</button>`;
    }
  }

  const pointsHtml =
    isExchangeComplete && Array.isArray(ex.pointIds) && ex.pointIds.length > 0
      ? `
      <div class="section-label">Important Points</div>
      <div class="points-strip">
        ${ex.pointIds
          .map((pid) => {
            const pt = state.indexes.pointsById.get(pid);
            if (!pt) return '';
            return `<button class="point-chip" data-point-id="${escapeHtml(pid)}">★ ${escapeHtml(pt.title)}</button>`;
          })
          .join('')}
      </div>
    `
      : '';

  els.main.innerHTML = `
    <div class="session-meta">
      <div class="meta-crumbs">
        ${escapeHtml(s.category)} • <strong>${escapeHtml(s.subject)}</strong>
      </div>
      <div class="streak-dots" title="3 exchanges per subject before switching">
        ${dotsHtml}
        <span>${streakDisplay}/${SUBJECT_BLOCK_SIZE}</span>
      </div>
    </div>

    <div class="exchange-card">
      ${cardHtml}
      ${pointsHtml}
    </div>

    ${actionHtml}
  `;

  // Wire session buttons
  const btnStep = document.getElementById('btn-step');
  if (btnStep) {
    btnStep.addEventListener('click', () => {
      if (s.mode === 'en-to-fi') {
        if (s.step === 'q-prompt') s.step = 'q-revealed';
        else if (s.step === 'q-revealed') s.step = 'a-prompt';
        else if (s.step === 'a-prompt') {
          s.step = 'a-revealed';
          markExchangeCompleted(ex.id);
        }
      } else if (s.mode === 'fi-partner') {
        s.step = 'partner-revealed';
        markExchangeCompleted(ex.id);
      } else {
        s.step = 'sit-revealed';
        markExchangeCompleted(ex.id);
      }
      renderSession();
    });
  }

  const btnNext = document.getElementById('btn-next-ex');
  if (btnNext) {
    btnNext.addEventListener('click', () => {
      loadNextExchange(true);
      renderSession();
    });
  }

  const btnEnPrompt = document.getElementById('btn-toggle-en-prompt');
  if (btnEnPrompt) {
    btnEnPrompt.addEventListener('click', () => {
      s.showEnglishPrompt = !s.showEnglishPrompt;
      renderSession();
    });
  }

  const btnEnRevealed = document.getElementById('btn-toggle-en-revealed');
  if (btnEnRevealed) {
    btnEnRevealed.addEventListener('click', () => {
      s.showEnglishRevealed = !s.showEnglishRevealed;
      renderSession();
    });
  }

  els.main.querySelectorAll('.point-chip').forEach((chip) => {
    chip.addEventListener('click', () => showPointModal(chip.dataset.pointId));
  });
}

/* ==================== KEY POINTS MODAL ==================== */

function showPointModal(pointId) {
  const pt = state.indexes.pointsById.get(pointId);
  if (!pt) return;
  const linkedExchanges = state.indexes.exchangesByPointId.get(pointId) || [];

  const examplesHtml =
    Array.isArray(pt.examples) && pt.examples.length > 0
      ? `
      <div class="section-label">Examples</div>
      ${pt.examples
        .map(
          (eg) => `
        <div class="turn-block">
          <p class="fi-text" style="font-size:16px;">${escapeHtml(eg.fi)}</p>
          <p class="en-text" style="font-size:14px;">${escapeHtml(eg.en)}</p>
        </div>
      `
        )
        .join('')}
    `
      : '';

  const linkedHtml =
    linkedExchanges.length > 0
      ? `
      <div class="section-label">Used in ${linkedExchanges.length} Exchange${linkedExchanges.length > 1 ? 's' : ''}</div>
      ${linkedExchanges
        .map(
          (ex) => `
        <div class="card" style="padding:12px;">
          <div class="card-sub" style="margin-bottom:4px;">${escapeHtml(ex.category)} • ${escapeHtml(ex.subject)}</div>
          <div style="font-weight:700;font-size:14px;">${escapeHtml(ex.question.fi)}</div>
          <div style="color:var(--text-muted);font-size:13px;">${escapeHtml(ex.answer.fi)}</div>
        </div>
      `
        )
        .join('')}
    `
      : '';

  openModal(
    pt.title,
    `
    ${pt.type ? `<span class="badge badge-accent" style="margin-bottom:10px;">${escapeHtml(pt.type)}</span>` : ''}
    <p style="margin-top:4px;">${escapeHtml(pt.explanation)}</p>
    ${examplesHtml}
    ${linkedHtml}
  `
  );
}

/* ==================== BROWSE TAB ==================== */

function renderBrowse() {
  const q = state.browseQuery.trim().toLowerCase();
  const filtered = state.data.exchanges.filter((ex) => {
    if (state.browseCategory !== 'all' && ex.category !== state.browseCategory) return false;
    if (!q) return true;
    return (
      ex.question.fi.toLowerCase().includes(q) ||
      ex.question.en.toLowerCase().includes(q) ||
      ex.answer.fi.toLowerCase().includes(q) ||
      ex.answer.en.toLowerCase().includes(q) ||
      ex.subject.toLowerCase().includes(q) ||
      ex.category.toLowerCase().includes(q)
    );
  });

  els.main.innerHTML = `
    <input id="browse-search" class="search-input" type="search" placeholder="Search Finnish, English, or subject..." value="${escapeHtml(state.browseQuery)}" />
    <div style="margin:10px 0 14px;">
      <select id="browse-cat" class="select-input">
        <option value="all">All Categories (${state.data.exchanges.length})</option>
        ${state.indexes.categories
          .map(
            (c) =>
              `<option value="${escapeHtml(c)}" ${state.browseCategory === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
          )
          .join('')}
      </select>
    </div>
    ${
      filtered.length === 0
        ? `<p class="card-sub">No matching exchanges found.</p>`
        : filtered
            .slice(0, 100)
            .map(
              (ex) => `
          <div class="list-item" data-ex-id="${escapeHtml(ex.id)}">
            <div class="list-item-top">
              <span class="badge badge-accent">${escapeHtml(ex.subject)}</span>
              <span class="card-sub">${escapeHtml(ex.category)}</span>
            </div>
            <div class="list-item-title">${escapeHtml(ex.question.fi)}</div>
            <div class="card-sub">${escapeHtml(ex.answer.fi)}</div>
          </div>
        `
            )
            .join('')
    }
    ${filtered.length > 100 ? `<p class="card-sub">Showing first 100 of ${filtered.length} matches. Narrow your search to see more.</p>` : ''}
  `;

  document.getElementById('browse-search').addEventListener('input', (e) => {
    state.browseQuery = e.target.value;
    renderBrowse();
    const input = document.getElementById('browse-search');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  document.getElementById('browse-cat').addEventListener('change', (e) => {
    state.browseCategory = e.target.value;
    renderBrowse();
  });

  els.main.querySelectorAll('.list-item[data-ex-id]').forEach((item) => {
    item.addEventListener('click', () => {
      const ex = state.data.exchanges.find((x) => x.id === item.dataset.exId);
      if (!ex) return;
      const pts = (ex.pointIds || [])
        .map((pid) => state.indexes.pointsById.get(pid))
        .filter(Boolean);

      openModal(
        `${ex.category} — ${ex.subject}`,
        `
        ${ex.situation ? `<div class="situation-box"><div class="situation-title">Situation</div><p class="situation-text">${escapeHtml(ex.situation)}</p></div>` : ''}
        <div class="turn-block revealed">
          <div class="turn-label"><span>Question</span></div>
          <p class="fi-text">${escapeHtml(ex.question.fi)}</p>
          <p class="en-text">${escapeHtml(ex.question.en)}</p>
        </div>
        <div class="turn-block revealed">
          <div class="turn-label"><span>Answer</span></div>
          <p class="fi-text">${escapeHtml(ex.answer.fi)}</p>
          <p class="en-text">${escapeHtml(ex.answer.en)}</p>
        </div>
        ${
          pts.length > 0
            ? `<div class="section-label">Key Points</div>
               <div class="points-strip">
                 ${pts.map((pt) => `<button class="point-chip modal-point-btn" data-point-id="${escapeHtml(pt.id)}">★ ${escapeHtml(pt.title)}</button>`).join('')}
               </div>`
            : ''
        }
      `
      );

      els.modalBody.querySelectorAll('.modal-point-btn').forEach((btn) => {
        btn.addEventListener('click', () => showPointModal(btn.dataset.pointId));
      });
    });
  });
}

/* ==================== KEY POINTS TAB ==================== */

function renderPointsLibrary() {
  const q = state.pointsQuery.trim().toLowerCase();
  const filtered = state.data.points.filter((pt) => {
    if (!q) return true;
    return (
      pt.title.toLowerCase().includes(q) ||
      pt.explanation.toLowerCase().includes(q) ||
      (pt.type && pt.type.toLowerCase().includes(q))
    );
  });

  els.main.innerHTML = `
    <input id="points-search" class="search-input" type="search" placeholder="Search grammar patterns & expressions..." value="${escapeHtml(state.pointsQuery)}" style="margin-bottom:14px;" />
    ${
      filtered.length === 0
        ? `<p class="card-sub">No matching key points found.</p>`
        : filtered
            .map((pt) => {
              const count = (state.indexes.exchangesByPointId.get(pt.id) || []).length;
              return `
          <div class="list-item" data-point-id="${escapeHtml(pt.id)}">
            <div class="list-item-top">
              <span class="list-item-title">${escapeHtml(pt.title)}</span>
              <span class="badge badge-accent">${count} ex.</span>
            </div>
            <div class="card-sub">${escapeHtml(pt.explanation)}</div>
          </div>
        `;
            })
            .join('')
    }
  `;

  document.getElementById('points-search').addEventListener('input', (e) => {
    state.pointsQuery = e.target.value;
    renderPointsLibrary();
    const input = document.getElementById('points-search');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  els.main.querySelectorAll('.list-item[data-point-id]').forEach((item) => {
    item.addEventListener('click', () => showPointModal(item.dataset.pointId));
  });
}

/* ==================== SETTINGS / DATA TAB ==================== */

function renderSettings() {
  els.main.innerHTML = `
    <div class="card">
      <div class="card-title">Content Source</div>
      <p class="card-sub" style="margin-bottom:12px;">
        Currently using: <strong>${state.dataSource === 'custom' ? 'Imported Custom JSON' : 'Bundled Offline Data'}</strong>
        (${state.data.exchanges.length} exchanges, ${state.data.points.length} key points).
      </p>
      <label class="btn btn-primary" style="cursor:pointer;">
        Import content.json from Files
        <input id="file-import" type="file" accept=".json,application/json" class="hidden" />
      </label>
      ${
        state.dataSource === 'custom'
          ? `<button id="btn-reset-data" class="btn btn-secondary" style="margin-top:10px;">Restore Bundled Content</button>`
          : ''
      }
    </div>

    <div class="card">
      <div class="card-title">Study Progress</div>
      <p class="card-sub" style="margin-bottom:12px;">
        Unique exchanges practiced: <strong>${state.progress.seenIds.length}</strong> / ${state.data.exchanges.length}<br/>
        Total completions: <strong>${state.progress.totalCompleted}</strong>
      </p>
      <button id="btn-reset-progress" class="btn btn-secondary">Reset Progress</button>
    </div>

    <div class="card">
      <div class="card-title">iPhone Offline Tip</div>
      <p class="card-sub">
        In Safari, tap <strong>Share → Add to Home Screen</strong>. Once added, this app and all your exchanges are cached locally and work 100% without internet.
      </p>
    </div>
  `;

  document.getElementById('file-import').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      saveCustomContent(parsed);
      state.selectedCategory = '';
      state.selectedSubjectKey = '';
      await reloadData();
      alert(`Imported ${parsed.exchanges.length} exchanges successfully!`);
      render();
    } catch (err) {
      alert(`Import failed: ${err.message}`);
    }
  });

  const btnResetData = document.getElementById('btn-reset-data');
  if (btnResetData) {
    btnResetData.addEventListener('click', async () => {
      clearCustomContent();
      state.selectedCategory = '';
      state.selectedSubjectKey = '';
      await reloadData();
      render();
    });
  }

  document.getElementById('btn-reset-progress').addEventListener('click', () => {
    clearProgress();
    state.progress = loadProgress();
    renderSettings();
  });
}

init();
