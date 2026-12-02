export function percentage(value) {
  return Number.isFinite(value) && value >= 0 && value <= 1 ? Math.round(value * 100) : null;
}

const VERDICTS = new Set(['supported', 'refuted', 'fake', 'unverified', 'insufficient_evidence', 'misleading']);
export const RELATIONSHIPS = {
  supports: { label: 'Supports', name: 'Supporting evidence', color: 'var(--report-supported)' },
  contradicts: { label: 'Contradicts', name: 'Contradicting evidence', color: 'var(--report-refuted)' },
  neutral: { label: 'Neutral context', name: 'Neutral context', color: 'var(--report-accent)' },
  insufficient: { label: 'Insufficient', name: 'Insufficient evidence', color: 'var(--report-neutral)' },
};

export const EVIDENCE_STATES = {
  retrieved: 'Decisive evidence retrieved',
  limited: 'Limited evidence',
  conflicting: 'Conflicting evidence',
  no_evidence: 'No evidence found',
  no_support: 'No supporting evidence',
  retrieval_failed: 'Retrieval failed',
  unavailable: 'Search unavailable',
};

export const EVIDENCE_PROVIDERS = { brave: 'Brave Search', wikipedia: 'Wikipedia' };
export const REVIEW_STATES = {
  complete: 'Review complete', partial: 'Partial review', no_evidence: 'No passages found',
  retrieval_failed: 'Search failed', unavailable: 'Search unavailable', no_claims: 'No claims extracted',
};

export const EVIDENCE_ISSUES = {
  search_rate_limited: 'The search provider rate-limited retrieval.',
  search_access_denied: 'The search provider rejected access. Check the server configuration.',
  search_failed: 'The search provider could not complete the lookup.',
  search_invalid_response: 'The search provider returned an unreadable response.',
  assessment_failed: 'The chat provider could not assess the retrieved passages.',
  assessment_rate_limited: 'The chat provider rate-limited the evidence assessment.',
  assessment_incomplete: 'Some retrieved passages could not be assessed.',
};

export function chatModelLabels(operations) {
  if (!Array.isArray(operations)) return [];
  return [...new Set(operations
    .filter(operation => operation && !operation.error_code && operation.model_used)
    .map(operation => `${operation.provider_used === 'gemini' ? 'Gemini' : 'Groq'} · ${operation.model_used}`))];
}

export function sourceUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? value : null;
  } catch {
    return null;
  }
}

export function evidenceScore(entry) {
  const analysis = entry.gemini;
  if (!analysis?.evidence_report || analysis.credibility_score_available !== true) return null;
  return Number.isFinite(analysis.credibility_score) ? analysis.credibility_score : null;
}

export function normalizeClaim(claim) {
  const verdict = VERDICTS.has(claim.verdict) ? claim.verdict : 'unknown';
  const items = Array.isArray(claim.evidence_items) ? claim.evidence_items : [];
  const evidenceItems = items.filter(item => item && typeof item.excerpt === 'string' && item.excerpt.trim()
    && Object.hasOwn(RELATIONSHIPS, item.relationship) && sourceUrl(item.url));
  const evidenceStatus = Object.hasOwn(EVIDENCE_STATES, claim.evidence_status) ? claim.evidence_status : null;
  const decisiveRelationship = { supported: 'supports', refuted: 'contradicts' }[verdict];
  const answerSource = evidenceStatus === 'retrieved' && decisiveRelationship
    ? evidenceItems.find(item => item.relationship === decisiveRelationship && item.directness === 'strong'
      && (claim.evidence_source_id ? item.id === claim.evidence_source_id
        : item.excerpt === claim.evidence && item.explanation === claim.explanation))
    : null;
  return {
    text: claim.text || claim.claim,
    language: claim.language,
    verdict,
    confidence: claim.confidence_available === true ? percentage(claim.confidence) : null,
    explanation: claim.explanation,
    reason: claim.why_fake || claim.refutation_reason,
    evidenceStatus,
    evidenceIssue: EVIDENCE_ISSUES[claim.evidence_issue],
    evidenceItems,
    answerSource,
  };
}

export function countBy(items, field) {
  const counts = new Map();
  for (const item of items) {
    counts.set(item[field], (counts.get(item[field]) ?? 0) + 1);
  }
  return counts;
}

export function summarizeEvidence(claims) {
  const items = claims.flatMap(claim => claim.evidenceItems);
  const rows = claims.map(claim => ({
    total: claim.evidenceItems.length,
    counts: countBy(claim.evidenceItems, 'relationship'),
  }));
  const roles = countBy(items, 'source_role');
  const primary = roles.get('primary') ?? 0;
  const secondary = roles.get('secondary') ?? 0;
  return {
    rows,
    total: items.length,
    covered: rows.filter(row => row.total > 0).length,
    provenance: { primary, secondary, unclear: items.length - primary - secondary },
  };
}
