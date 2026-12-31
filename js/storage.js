const PROGRESS_KEY = 'suomi_progress_v1';
const CUSTOM_DATA_KEY = 'suomi_custom_data_v1';
const THEME_KEY = 'suomi_theme_v1';

export function getTheme() {
  return localStorage.getItem(THEME_KEY) || 'auto';
}

export function setTheme(theme) {
  localStorage.setItem(THEME_KEY, theme);
  if (theme === 'auto') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { seenIds: [], totalCompleted: 0 };
    const parsed = JSON.parse(raw);
    return {
      seenIds: Array.isArray(parsed.seenIds) ? parsed.seenIds : [],
      totalCompleted: Number(parsed.totalCompleted) || 0,
    };
  } catch {
    return { seenIds: [], totalCompleted: 0 };
  }
}

export function saveProgress(progress) {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
}

export function clearProgress() {
  localStorage.removeItem(PROGRESS_KEY);
}

export async function loadContentData() {
  const customRaw = localStorage.getItem(CUSTOM_DATA_KEY);
  if (customRaw) {
    try {
      const parsed = JSON.parse(customRaw);
      if (validateContentSchema(parsed)) {
        return { data: parsed, source: 'custom' };
      }
    } catch {
      // Fallback to bundled content
    }
  }

  const res = await fetch('./data/content.json');
  if (!res.ok) throw new Error('Failed to load bundled content.json');
  const data = await res.json();
  return { data, source: 'bundled' };
}

export function saveCustomContent(data) {
  if (!validateContentSchema(data)) {
    throw new Error('Invalid JSON schema: expected "exchanges" array and "points" array.');
  }
  localStorage.setItem(CUSTOM_DATA_KEY, JSON.stringify(data));
}

export function clearCustomContent() {
  localStorage.removeItem(CUSTOM_DATA_KEY);
}

export function validateContentSchema(data) {
  if (!data || typeof data !== 'object') return false;
  if (!Array.isArray(data.exchanges) || data.exchanges.length === 0) return false;
  if (!Array.isArray(data.points)) return false;
  const sample = data.exchanges[0];
  return (
    typeof sample.id === 'string' &&
    typeof sample.category === 'string' &&
    typeof sample.subject === 'string' &&
    sample.question &&
    typeof sample.question.fi === 'string' &&
    typeof sample.question.en === 'string' &&
    sample.answer &&
    typeof sample.answer.fi === 'string' &&
    typeof sample.answer.en === 'string'
  );
}

export function buildIndexes(data) {
  const pointsById = new Map();
  for (const pt of data.points) {
    pointsById.set(pt.id, pt);
  }

  const exchangesByPointId = new Map();
  const categoriesMap = new Map(); // category -> Map(subject -> exchange[])

  for (const ex of data.exchanges) {
    if (Array.isArray(ex.pointIds)) {
      for (const pid of ex.pointIds) {
        if (!exchangesByPointId.has(pid)) exchangesByPointId.set(pid, []);
        exchangesByPointId.get(pid).push(ex);
      }
    }

    if (!categoriesMap.has(ex.category)) {
      categoriesMap.set(ex.category, new Map());
    }
    const subjMap = categoriesMap.get(ex.category);
    if (!subjMap.has(ex.subject)) {
      subjMap.set(ex.subject, []);
    }
    subjMap.get(ex.subject).push(ex);
  }

  const categories = Array.from(categoriesMap.keys()).sort();
  const subjects = [];
  for (const [cat, subjMap] of categoriesMap.entries()) {
    for (const subj of subjMap.keys()) {
      subjects.push({ category: cat, subject: subj, count: subjMap.get(subj).length });
    }
  }
  subjects.sort((a, b) => a.category.localeCompare(b.category) || a.subject.localeCompare(b.subject));

  return {
    pointsById,
    exchangesByPointId,
    categoriesMap,
    categories,
    subjects,
  };
}
