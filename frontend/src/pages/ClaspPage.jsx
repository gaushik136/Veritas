import { useEffect, useRef, useState } from 'react'
import { ArrowRight, FlaskConical, Languages, LoaderCircle, Network, SearchCheck } from 'lucide-react'
import AppShell from '../components/AppShell.jsx'
import { evaluateClasp } from '../services/api.js'
import { chatModelLabels } from '../services/reportData.js'
import '../styles/clasp.css'

const LANGUAGES = { en: 'English', ta: 'Tamil', hi: 'Hindi', tanglish: 'Tanglish' }
const KINDS = { translation: 'Translations', preserving: 'Meaning-preserving', changing: 'Meaning-changing' }
const RELATIONSHIPS = {
  equivalent: 'Equivalent',
  changed: 'Changed',
  ambiguous: 'Inconclusive',
}
const METRICS = {
  cross_lingual_semantic_consistency: 'Cross-lingual semantic consistency',
  meaning_preserving_stability: 'Meaning-preserving stability',
  meaning_changing_sensitivity: 'Meaning-changing sensitivity',
  evidence_alignment_consistency: 'Evidence alignment consistency',
  negation_preservation: 'Negation preservation',
}
const EVIDENCE_METRICS = new Set(['meaning_preserving_stability', 'evidence_alignment_consistency'])
const EVIDENCE_STATES = {
  aligned: 'Shared-source assessments agree',
  drift: 'Shared-source assessments differ',
  no_shared_source: 'No shared source URL',
  inconclusive: 'Evidence comparison inconclusive',
  not_applicable: 'Independent evidence check',
  skipped: 'Evidence retrieval skipped',
}
const ISSUES = {
  variant_missing: 'No variant was generated for this comparison.',
  duplicate_variant: 'This wording duplicated another claim.',
  variant_script_mismatch: 'The wording did not match the expected script.',
  tanglish_clarification_required: 'The Tanglish wording needs clarification.',
  tanglish_input_mismatch: 'The wording was not recognized as Tanglish.',
  semantic_assessment_incomplete: 'The semantic comparison was incomplete.',
  generation_failed: 'The model could not generate this variant.',
  semantic_assessment_failed: 'The model could not complete this comparison.',
  tanglish_invalid_response: 'The model returned an unreadable Tanglish interpretation.',
  generation_rate_limited: 'The model provider rate limit interrupted variant generation.',
  tanglish_rate_limited: 'The model provider rate limit interrupted Tanglish interpretation.',
  semantic_assessment_rate_limited: 'The model provider rate limit interrupted this comparison.',
}

function readable(value) {
  return value?.replaceAll('_', ' ') ?? ''
}

function ClaimEvidence({ claim }) {
  if (!claim.evidence) return null
  const evidence = claim.evidence
  const unsupported = evidence.verdict === 'fake'
  return (
    <details className="clasp-details">
      <summary>Evidence · {unsupported ? 'unresolved' : readable(evidence.verdict)} · {readable(evidence.evidence_status)}</summary>
      {claim.search_query && <p>Search query · {claim.search_query}</p>}
      {claim.english_search_query && <p>English search query · {claim.english_search_query}</p>}
      <p>{unsupported ? 'The search and review yielded no supporting passages.' : evidence.explanation}</p>
      {evidence.evidence_issue && <p>Provider issue · {readable(evidence.evidence_issue)}</p>}
      {evidence.evidence_items.map((item) => (
        <article className="clasp-source" key={item.id}>
          <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
          <p><strong>{item.relationship}</strong> · {item.publisher || item.domain}</p>
          <blockquote>{item.excerpt}</blockquote>
          <p>{item.explanation}</p>
        </article>
      ))}
    </details>
  )
}

function ClaimCard({ claim }) {
  const isVariant = Boolean(claim.id)
  return (
    <article className="clasp-card">
      <div className="clasp-card-header">
        <h4>{isVariant ? LANGUAGES[claim.language] : 'Original claim'}</h4>
        {isVariant && <span className={`clasp-badge is-${claim.relationship}`}>{RELATIONSHIPS[claim.relationship]}</span>}
      </div>
      <p className="clasp-meta">
        {isVariant
          ? [claim.script, claim.origin, claim.target && `Target: ${claim.target}`].filter(Boolean).join(' · ')
          : `${LANGUAGES[claim.language]} · ${claim.script}`}
      </p>
      {claim.text && <p className="clasp-claim-text" lang={claim.language === 'tanglish' ? 'ta-Latn' : claim.language}>{claim.text}</p>}
      {claim.issue && <p className="clasp-meta">{ISSUES[claim.issue] || readable(claim.issue)}</p>}
      {claim.normalized_text && <p className="clasp-meta">English interpretation · {claim.normalized_text}</p>}
      {claim.explanation && <p className="clasp-explanation">{claim.explanation}</p>}
      {!!claim.drift?.length && (
        <ul className="clasp-drift">
          {claim.drift.map(({ slot, explanation }, index) => (
            <li key={`${slot}-${index}`}><strong>{slot}</strong> · {explanation}</li>
          ))}
        </ul>
      )}
      {claim.proposition && (
        <details className="clasp-details">
          <summary>Semantic representation</summary>
          <dl>
            {Object.entries(claim.proposition).map(([slot, value]) => (
              <div key={slot}><dt>{slot}</dt><dd>{value || '—'}</dd></div>
            ))}
          </dl>
        </details>
      )}
      <ClaimEvidence claim={claim} />
      {isVariant && claim.alignment.status !== 'skipped' && (
        <details className="clasp-details">
          <summary>{EVIDENCE_STATES[claim.alignment.status]}</summary>
          {claim.alignment.sources.length ? (
            <ul className="clasp-source-list">
              {claim.alignment.sources.map(({ url, original, variant }) => (
                <li key={url}>
                  <a href={url} target="_blank" rel="noreferrer">{new URL(url).hostname}</a>
                  <span>{original} → {variant}</span>
                </li>
              ))}
            </ul>
          ) : claim.alignment.status === 'not_applicable'
            ? <p>{claim.evidence ? 'See the variant’s evidence review for its assessment.' : 'Evidence could not be assessed for this variant.'}</p>
            : <p>Shared-source comparison requires equivalent claims and usable assessments of a common source.</p>}
        </details>
      )}
    </article>
  )
}

function ComparisonOverview({ report }) {
  const groups = Object.entries(KINDS).map(([kind, label]) => ({
    kind, label, rows: report.variants.filter((row) => row.kind === kind),
  }))
  return (
    <div className="clasp-overview">
      <section className="clasp-panel" aria-labelledby="clasp-graph">
        <h3 id="clasp-graph"><Network size={18} /> Claim relationships</h3>
        <div className="clasp-graph">
          <div className="clasp-graph-origin">Original<span>{LANGUAGES[report.original.language]}</span></div>
          <div className="clasp-graph-branches">
            {Object.entries(RELATIONSHIPS).map(([key, label]) => (
              <div key={key} className="clasp-graph-branch">
                <ArrowRight size={16} aria-hidden="true" />
                <span className={`clasp-badge is-${key}`}>
                  {label} <strong>{report.variants.filter((row) => row.relationship === key).length}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="clasp-panel" aria-labelledby="clasp-chart">
        <h3 id="clasp-chart">Perturbation comparisons</h3>
        {groups.filter(({ rows }) => rows.length).map(({ kind, label, rows }) => {
          const counts = Object.keys(RELATIONSHIPS).map((key) => rows.filter((row) => row.relationship === key).length)
          const description = counts.map((count, i) => `${count} ${Object.values(RELATIONSHIPS)[i].toLowerCase()}`).join(', ')
          return (
            <div className="clasp-chart-row" key={kind}>
              <div><strong>{label}</strong><span>{description}</span></div>
              <div className="clasp-chart-track" aria-hidden="true">
                {Object.keys(RELATIONSHIPS).map((key, i) => (
                  <span className={`is-${key}`} key={key} style={{ flexGrow: counts[i] }} />
                ))}
              </div>
            </div>
          )
        })}
      </section>
    </div>
  )
}

function Results({ report }) {
  const rateLimited = report.issues.some(issue => issue.endsWith('_rate_limited'))
  const evidenceRateLimited = [report.original, ...report.variants].some(
    claim => claim.evidence?.evidence_issue?.endsWith('_rate_limited'),
  )
  return (
    <section className="clasp-results" aria-labelledby="clasp-results">
      <div className="clasp-section-heading">
        <h2 id="clasp-results">Evaluation results</h2>
        <p>{chatModelLabels(report.provider_operations).join(', ') || report.model} · Evidence {report.evidence_enabled ? report.evidence_provider || 'provider unavailable' : 'off'}</p>
      </div>
      {(report.issues.length > 0 || evidenceRateLimited) && (
        <p className="clasp-status" role="status">
          Some checks are incomplete.{rateLimited && ' The chat provider rate-limited some comparisons.'}
          {evidenceRateLimited && ' A provider rate-limited some evidence checks.'} See the affected claim cards for details.
        </p>
      )}
      <div className="clasp-metrics">
        {Object.entries(METRICS).map(([key, label]) => {
          const metric = report.metrics[key]
          const evidenceOff = EVIDENCE_METRICS.has(key) && !report.evidence_enabled
          const evidenceUnavailable = EVIDENCE_METRICS.has(key) && report.evidence_enabled && !report.evidence_provider
          return (
            <article className="clasp-panel clasp-metric" key={key}>
              <h3>{label}</h3>
              <strong>{metric.value === null ? '—' : `${(metric.value * 100).toFixed(1).replace(/\.0$/, '')}%`}</strong>
              <p>{evidenceOff ? 'Evidence retrieval is off' : evidenceUnavailable ? 'Evidence provider unavailable' :
                metric.denominator ? `${metric.numerator} of ${metric.denominator} comparable` : 'No comparable pairs'}</p>
              <p>{metric.eligible - metric.denominator} of {metric.eligible} omitted</p>
            </article>
          )
        })}
      </div>
      <ComparisonOverview report={report} />
      <div className="clasp-section-heading"><h3>Language comparison</h3></div>
      <div className="clasp-grid">
        <ClaimCard claim={report.original} />
        {report.variants.filter((item) => item.kind === 'translation').map((claim) => <ClaimCard key={claim.id} claim={claim} />)}
      </div>
      {Object.entries(KINDS).filter(([kind]) => kind !== 'translation').map(([kind, label]) => {
        const rows = report.variants.filter((claim) => claim.kind === kind)
        return rows.length ? (
          <section className="clasp-result-group" key={kind}>
            <h3>{label} variants</h3>
            <div className="clasp-grid">{rows.map((claim) => <ClaimCard key={claim.id} claim={claim} />)}</div>
          </section>
        ) : null
      })}
    </section>
  )
}

export default function ClaspPage() {
  const [claim, setClaim] = useState('')
  const [language, setLanguage] = useState('auto')
  const [translations, setTranslations] = useState({})
  const [includeEvidence, setIncludeEvidence] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState(null)
  const active = useRef(null)

  useEffect(() => () => active.current?.abort(), [])

  async function run(event) {
    event.preventDefault()
    if (!claim.trim() || active.current) return
    const controller = new AbortController()
    active.current = controller
    setRunning(true)
    setError('')
    setReport(null)
    try {
      const supplied = Object.fromEntries(
        Object.entries(translations).filter(([code, text]) => code !== language && text.trim()),
      )
      const result = await evaluateClasp({
        claim: claim.trim(), input_lang: language, translations: supplied, include_evidence: includeEvidence,
      }, controller.signal)
      if (!controller.signal.aborted) setReport(result)
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message || 'The CLASP evaluation could not be completed.')
    } finally {
      if (active.current === controller) {
        active.current = null
        if (!controller.signal.aborted) setRunning(false)
      }
    }
  }

  return (
    <AppShell title="CLASP Evaluation Lab" subtitle="Cross-Lingual Alignment Stability under Perturbations">
      <div className="clasp">
        <section className="clasp-intro" aria-labelledby="clasp-title">
          <div className="clasp-intro-icon"><FlaskConical size={25} /></div>
          <div>
            <h2 id="clasp-title">Test one claim across four languages</h2>
            <p>See which translations and paraphrases preserve the original meaning, and how controlled changes affect the assessment.</p>
          </div>
        </section>
        <form className="clasp-panel clasp-form" onSubmit={run} aria-busy={running}>
          <div className="clasp-form-heading">
            <div><label htmlFor="clasp-claim">Original claim</label><p>Enter one specific, checkable statement.</p></div>
            <div className="clasp-select">
              <label htmlFor="clasp-language">Input language</label>
              <select id="clasp-language" value={language} disabled={running} onChange={(event) => setLanguage(event.target.value)}>
                <option value="auto">Auto detect</option>
                {Object.entries(LANGUAGES).map(([code, label]) => <option value={code} key={code}>{label}</option>)}
              </select>
            </div>
          </div>
          <textarea id="clasp-claim" value={claim} maxLength={420} required disabled={running}
            placeholder="Chandrayaan-3 soft-landed on the Moon on 23 August 2023."
            onChange={(event) => setClaim(event.target.value)} />
          <p className="clasp-count">{claim.length} / 420</p>
          <details className="clasp-translations">
            <summary><Languages size={17} /> Provide translations <span>Optional</span></summary>
            <p>CLASP generates missing translations. With auto detect, leave the original language field blank.</p>
            <div className="clasp-grid">
              {Object.entries(LANGUAGES).filter(([code]) => code !== language).map(([code, label]) => (
                <label key={code}>{label}
                  <textarea rows={2} maxLength={420} disabled={running} value={translations[code] || ''}
                    onChange={(event) => setTranslations((values) => ({ ...values, [code]: event.target.value }))} />
                </label>
              ))}
            </div>
          </details>
          <div className="clasp-form-actions">
            <label className="clasp-evidence-toggle">
              <input type="checkbox" checked={includeEvidence} disabled={running} onChange={(event) => setIncludeEvidence(event.target.checked)} />
              <span>Retrieve and compare evidence (takes longer)</span>
            </label>
            <button className="clasp-submit" type="submit" disabled={running || !claim.trim()}>
              {running ? <LoaderCircle className="clasp-spinner" size={17} /> : <SearchCheck size={17} />}
              {running ? 'Evaluating…' : 'Run evaluation'}
            </button>
          </div>
        </form>
        {running && <p className="clasp-status" role="status">
          {includeEvidence
            ? 'Comparing claim variants and checking their evidence. This can take over a minute.'
            : 'Comparing claim variants.'}
        </p>}
        {error && <p className="clasp-status clasp-error" role="alert">{error}</p>}
        {report && <Results report={report} />}
      </div>
    </AppShell>
  )
}
