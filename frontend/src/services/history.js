/* history.js — localStorage analysis history */

const KEY = 'veritas:history';
const MAX_ITEMS = 50;

export function saveAnalysis(entry) {
  const history = getHistory();
  const item = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2),
    timestamp: new Date().toISOString(),
    inputType: entry.inputType || 'text',
    inputPreview: (entry.inputPreview || entry.text || entry.url || entry.filename || '').slice(0, 200),
    credibility_score: entry.credibility_score ?? entry.gemini?.credibility_score ?? null,
    summary: entry.summary ?? entry.gemini?.summary ?? '',
    language: entry.language ?? entry.gemini?.language ?? 'en',
    output_lang: entry.output_lang ?? null,
    provider_used: entry.gemini?.provider_used ?? null,
    gemini: entry.gemini ?? null,
    ml: entry.ml ?? null,
    ai_detection: entry.ai_detection ?? null,
    errors: entry.errors ?? {},
    ...(entry.transcript != null && { transcript: entry.transcript }),
    ...(entry.audio && { audio: entry.audio }),
  };
  const updated = [item, ...history].slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(KEY, JSON.stringify(updated));
  } catch {
    throw new Error('This browser could not save the investigation. Check available site storage and try again.');
  }
  return item.id;
}

export function getHistory() {
  try {
    const items = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(items) ? items.filter(item => typeof item?.id === 'string') : [];
  } catch {
    return [];
  }
}

export function getAnalysis(id) {
  return getHistory().find(h => h.id === id) || null;
}

export function clearHistory() {
  localStorage.removeItem(KEY);
}
