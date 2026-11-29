/* api.js — VERITAS API client */

const BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request(path, options = {}) {
  const url = `${BASE}${path}`;
  let res;
  try {
    res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });
  } catch (err) {
    throw { code: 'network_error', message: 'Cannot connect to VERITAS backend. Is it running on port 8000?', status: 0 };
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = data?.error || {};
    throw {
      code: err.code || 'api_error',
      message: err.message || `Server error ${res.status}`,
      status: res.status,
      ...(data?.tanglish ? { tanglish: data.tanglish } : {}),
    };
  }

  return data;
}

/** POST /api/v1/analyze-text — AI fact-checking analysis (Groq) */
export async function analyzeText(text, outputLang = null, signal, inputLang = 'auto') {
  return request('/api/v1/analyze-text', {
    method: 'POST',
    signal,
    body: JSON.stringify({
      text,
      ...(outputLang ? { output_lang: outputLang } : {}),
      ...(inputLang !== 'auto' ? { input_lang: inputLang } : {}),
    }),
  });
}

export function evaluateClasp(input, signal) {
  return request('/api/v1/clasp/evaluate', { method: 'POST', body: JSON.stringify(input), signal });
}

/** POST /api/v1/transcribe-audio — speech-to-text */
export async function transcribeAudio(file, format, language, signal) {
  const params = new URLSearchParams({ format, language });
  return request(`/api/v1/transcribe-audio?${params}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
    signal,
  });
}

/** POST /api/v1/predict — ML classification */
export async function predict(task, text) {
  return request('/api/v1/predict', {
    method: 'POST',
    body: JSON.stringify({ task, text }),
  });
}

/** POST /api/v1/extract-url — Fetch article from URL */
export async function extractUrl(url) {
  return request('/api/v1/extract-url', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
}

/** POST /api/v1/extract-image — OCR image */
export async function extractImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  const url = `${BASE}/api/v1/extract-image`;
  let res;
  try {
    res = await fetch(url, { method: 'POST', body: formData });
  } catch (err) {
    throw { code: 'network_error', message: 'Cannot connect to VERITAS backend.', status: 0 };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data?.error || {};
    throw { code: err.code || 'api_error', message: err.message || `Server error ${res.status}`, status: res.status };
  }
  return data;
}

/** GET /ready — Backend + model readiness */
export async function checkReady() {
  return request('/ready');
}

/** POST /api/v1/detect-ai — AI vs human origin detection */
export async function detectAI(text) {
  return request('/api/v1/detect-ai', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

/** GET /health — Liveness ping */
export async function checkHealth() {
  return request('/health');
}
