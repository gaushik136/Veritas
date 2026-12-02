/* api.js — VERITAS API client */

const BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request(path, options = {}) {
  const url = `${BASE}${path}`;
  const { headers: customHeaders, ...init } = options;
  const headers = new Headers(customHeaders);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  let res;
  try {
    res = await fetch(url, { ...init, headers });
  } catch (err) {
    if (init.signal?.aborted) throw err;
    throw { code: 'network_error', message: 'Cannot connect to VERITAS backend. Is it running on port 8000?', status: 0 };
  }

  const data = await res.json().catch(error => {
    if (init.signal?.aborted) throw error;
    return null;
  });

  if (!res.ok) {
    const err = data?.error || {};
    throw {
      code: err.code || 'api_error',
      message: err.message || `Server error ${res.status}`,
      status: res.status,
      ...(data?.tanglish ? { tanglish: data.tanglish } : {}),
    };
  }
  if (data === null) {
    throw { code: 'invalid_response', message: 'VERITAS backend returned an unreadable response.', status: res.status };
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
export async function predict(task, text, signal) {
  return request('/api/v1/predict', {
    method: 'POST',
    signal,
    body: JSON.stringify({ task, text }),
  });
}

/** POST /api/v1/extract-url — Fetch article from URL */
export async function extractUrl(url, signal) {
  return request('/api/v1/extract-url', {
    method: 'POST',
    signal,
    body: JSON.stringify({ url }),
  });
}

/** POST /api/v1/extract-image — OCR image */
export async function extractImage(file, signal) {
  const formData = new FormData();
  formData.append('file', file);
  return request('/api/v1/extract-image', { method: 'POST', body: formData, signal });
}

/** GET /ready — Backend + model readiness */
export async function checkReady() {
  return request('/ready');
}

/** POST /api/v1/detect-ai — AI vs human origin detection */
export async function detectAI(text, signal) {
  return request('/api/v1/detect-ai', {
    method: 'POST',
    signal,
    body: JSON.stringify({ text }),
  });
}

/** GET /health — Liveness ping */
export async function checkHealth() {
  return request('/health');
}
