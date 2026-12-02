import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, Bot, Download, ExternalLink, FileText,
  HelpCircle, Info, Share2, ShieldCheck,
} from 'lucide-react';
import AppShell from '../components/AppShell.jsx';
import WorkspaceHero from '../components/WorkspaceHero.jsx';
import { ClaimVerdict, ReportClaim, ReportMeter, VerdictDistribution } from '../components/InvestigationResults.jsx';
import EvidenceExplorer from '../components/EvidenceExplorer.jsx';
import ReportInsights, { ReportFacts, reportRunDetails } from '../components/ReportInsights.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { getAnalysis } from '../services/history.js';
import { formatAudioTime } from '../services/audio.js';
import { EVIDENCE_STATES, REVIEW_STATES, evidenceScore, normalizeClaim, percentage, sourceUrl, summarizeEvidence } from '../services/reportData.js';
import '../styles/report.css';

const INPUT_TYPES = { text: 'Text', url: 'URL', image: 'Image', audio: 'Audio' };

function reportVerdict(score, archived, claims) {
  if (archived) return { label: 'Historical model assessment', color: 'var(--report-neutral)' };
  if (score === null) return { label: 'Uncertain claims remain', color: 'var(--report-neutral)' };
  if (score === 100) return { label: 'All claims supported', color: 'var(--report-supported)' };
  if (score === 0) {
    if (claims.every(claim => claim.verdict === 'fake')) return { label: 'Fake (no supporting evidence)', color: 'var(--report-amber)' };
    if (claims.some(claim => claim.verdict === 'fake')) return { label: 'No claims supported', color: 'var(--report-amber)' };
    return { label: 'All claims contradicted', color: 'var(--report-refuted)' };
  }
  return { label: 'Mixed claim verdicts', color: 'var(--report-amber)' };
}

export default function ResultsPage() {
  const { id } = useParams();
  const entry = getAnalysis(id);

  return (
    <AppShell title="Investigation Report">
      {entry ? <InvestigationReport key={id} entry={entry} /> : (
        <div className="report-not-found">
          <AlertTriangle size={36} style={{ color: 'var(--accent)' }} />
          <h2>Investigation not found</h2>
          <p>This report may have been cleared from history.</p>
          <Link className="btn btn--primary" to="/history">View History</Link>
        </div>
      )}
    </AppShell>
  );
}

function InvestigationReport({ entry }) {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const analysis = entry.gemini || {};
  const tanglish = analysis.tanglish;
  const evidenceReport = analysis.evidence_report;
  const archived = !evidenceReport;
  const [tab, setTab] = useState(archived ? 'claims' : 'analysis');
  const [filter, setFilter] = useState('all');
  const [evidenceClaimIndex, setEvidenceClaimIndex] = useState(undefined);
  const sectionRef = useRef(null);
  const claims = (analysis.claims || []).map(normalizeClaim);
  const evidence = summarizeEvidence(claims);
  const runDetails = evidenceReport ? reportRunDetails(analysis, evidenceReport) : [];
  const sources = (analysis.sources || []).filter(source => source && sourceUrl(source.url));
  const score = percentage(evidenceScore(entry));
  const verdict = claims.length ? reportVerdict(score, archived, claims) : { label: 'No claims to assess', color: 'var(--report-neutral)' };
  const summary = analysis.summary || entry.summary;
  const reportLanguage = analysis.language || entry.output_lang;
  const reportDate = new Date(entry.timestamp).toLocaleString();
  const inputType = INPUT_TYPES[entry.inputType] || entry.inputType;
  const aiProbability = percentage(entry.ai_detection?.ai_probability);
  const aiConfidence = percentage(entry.ai_detection?.confidence);
  const shownClaims = claims.map((claim, index) => ({ claim, index }))
    .filter(({ claim }) => filter === 'all' || claim.verdict === filter);

  const tabs = [
    ...(evidenceReport ? [{ key: 'analysis', label: 'Evidence Analysis' }] : []),
    { key: 'claims', label: `Claim Analysis (${claims.length})` },
    { key: 'sources', label: archived ? 'Archived Source Suggestions' : 'Evidence Explorer' },
    ...(entry.transcript ? [{ key: 'transcript', label: 'Transcript' }] : []),
    { key: 'methodology', label: 'Methodology' },
    { key: 'limitations', label: 'Limitations' },
  ];

  function showSection(section) {
    setTab(section);
    requestAnimationFrame(() => {
      sectionRef.current?.focus({ preventScroll: true });
      sectionRef.current?.scrollIntoView({ block: 'start' });
    });
  }

  function inspectEvidence(index) {
    setEvidenceClaimIndex(index);
    showSection('sources');
  }

  async function handleShare() {
    const text = reportContent();
    try {
      if (navigator.share) {
        await navigator.share({ title: 'VERITAS Investigation Report', text });
      } else {
        await navigator.clipboard.writeText(text);
        addToast('Report copied to clipboard.', 'success');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') addToast('Could not share the report. You can export it instead.', 'error');
    }
  }

  function reportContent() {
    return [
      '# VERITAS Investigation Report',
      `Date: ${reportDate}`,
      `Input Type: ${inputType}`,
      `Language: ${entry.output_lang || entry.language}`,
      `Share of claims supported: ${score === null ? 'Unavailable' : `${score}%`}`,
      `Verdict: ${verdict.label}`,
      '',
      '## Summary',
      summary || '',
      ...(evidenceReport ? ['', '## Evidence analysis',
        `Search outcome: ${REVIEW_STATES[evidenceReport.status] || 'Unavailable'}`,
        `Claims with passages: ${evidence.covered} of ${claims.length}`,
        `Distinct source URLs: ${evidenceReport.retrieved_sources ?? 'Unavailable'}`,
        ...runDetails.map(([label, value]) => `${label}: ${value}`),
        ...(claims.length ? ['', '| Claim | Supports | Contradicts | Neutral | Insufficient |', '|---|---:|---:|---:|---:|',
          ...evidence.rows.map(({ counts }, index) => `| ${index + 1} | ${counts.get('supports') ?? 0} | ${counts.get('contradicts') ?? 0} | ${counts.get('neutral') ?? 0} | ${counts.get('insufficient') ?? 0} |`)] : []),
      ] : []),
      ...(tanglish ? ['', '## Original Tanglish input', tanglish.original_text, '',
        '## English interpretation', tanglish.normalized_text] : []),
      ...(entry.transcript ? ['', '## Reviewed Transcript', entry.transcript] : []),
      '',
      '## Claims',
      ...claims.map((claim, i) => [
        `### Claim ${i + 1}: ${claim.text || 'Claim text unavailable'}`,
        `Verdict: ${claim.verdict}`,
        `Evidence status: ${EVIDENCE_STATES[claim.evidenceStatus] || 'Historical model assessment'}`,
        `Confidence: ${claim.confidence === null ? 'N/A' : `${claim.confidence}%`}`,
        `Explanation: ${claim.explanation || ''}`,
        ...(claim.answerSource ? [`Answer source: ${claim.answerSource.title} (${claim.answerSource.url})`] : []),
        ...claim.evidenceItems.flatMap(item => [
          '',
          `- ${item.relationship} · ${item.title} (${item.publisher || item.domain})`,
          `  Original URL: ${item.url}`,
          ...(item.publication_date ? [`  Published: ${item.publication_date}`] : []),
          `  Retrieved: ${item.retrieved_at} · ${item.attribution}`,
          `  Source language: ${item.language || 'Unknown'}`,
          `  > ${item.excerpt}`,
          `  ${item.explanation}`,
        ]),
        '',
      ].join('\n')),
    ].join('\n');
  }

  function handleExport() {
    const url = URL.createObjectURL(new Blob([reportContent()], { type: 'text/markdown' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `veritas-report-${entry.id}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <div className="report-layout investigation-report">
      <WorkspaceHero title="Verification report" subtitle={`${inputType} investigation · ${reportDate}`} icon={ShieldCheck} />
      <header className="report-header-bar">
        <button className="btn btn--ghost btn--sm" onClick={() => navigate(-1)} type="button">
          <ArrowLeft size={14} /> Back to Investigations
        </button>
        <div className="report-header-actions">
          <span className="report-meta-chip">{inputType}</span>
          {tanglish && <span className="report-meta-chip" title="Input language">Tanglish</span>}
          {(entry.output_lang || entry.language) && <span className="report-meta-chip" title="Report language preference">{entry.output_lang || entry.language}</span>}
          <button className="btn btn--secondary btn--sm" onClick={handleShare} type="button"><Share2 size={13} /> Share</button>
          <button className="btn btn--secondary btn--sm" onClick={handleExport} type="button"><Download size={13} /> Export</button>
        </div>
      </header>

      {archived && <div className="alert-banner alert-banner--info"><Info size={17} /> This report predates live retrieval. Its saved verdicts and source suggestions are historical model output.</div>}
      <div className="report-overview">
        <section className="report-panel report-overview__assessment" aria-labelledby="report-answer">
          <h2 id="report-answer">{archived ? 'Credibility assessment' : 'Evidence-based answer'}</h2>
          {!archived && claims.length > 0 ? (
            <ul className="report-answers">
              {claims.map((claim, index) => (
                <li key={index}>
                  <div className="report-answers__claim">
                    <ClaimVerdict verdict={claim.verdict} />
                    <span lang={claim.language || undefined}>{claim.text}</span>
                  </div>
                  <p lang={reportLanguage}>{claim.explanation || 'No explanation was returned.'}</p>
                  {claim.answerSource && (
                    <a href={claim.answerSource.url} target="_blank" rel="noopener noreferrer">
                      {claim.answerSource.title} · {claim.answerSource.publisher || claim.answerSource.domain}
                      <ExternalLink size={13} aria-hidden="true" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <>
              <span className="report-overview__verdict" style={{ '--assessment-color': verdict.color }}><ShieldCheck size={17} /> {verdict.label}</span>
              {summary && <p className="report-overview__summary" lang={reportLanguage}>{summary}</p>}
            </>
          )}
          {score !== null && <ReportMeter label="Share of claims supported" value={score} color={verdict.color} />}
          {!archived && claims.length > 0 && score === null && <p className="frost-note">An overall score requires a decisive verdict on every claim.</p>}
        </section>
        <VerdictDistribution claims={claims} archived={archived} filter={filter} onFilter={nextFilter => { setFilter(nextFilter); showSection('claims'); }} />
      </div>

      {evidenceReport && <ReportFacts report={evidenceReport} evidence={evidence} count={claims.length} />}

      {tanglish && (
        <section className="report-panel report-transcript" aria-labelledby="tanglish-interpretation-heading">
          <h2 id="tanglish-interpretation-heading">Tanglish interpretation</h2>
          <h3>Original input</h3>
          <p className="report-overview__summary" lang="ta-Latn">{tanglish.original_text}</p>
          <h3>English interpretation</h3>
          <p className="report-overview__summary" lang="en">{tanglish.normalized_text}</p>
        </section>
      )}

      <nav className="report-tabs-row" aria-label="Report sections">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            className={`report-tab${tab === key ? ' report-tab--active' : ''}`}
            aria-current={tab === key ? 'true' : undefined}
            onClick={() => setTab(key)}
            type="button"
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="report-tab-content" key={tab} ref={sectionRef} tabIndex={-1} role="region" aria-label={tabs.find(item => item.key === tab).label}>
        {tab === 'analysis' && evidenceReport && <ReportInsights claims={claims} evidence={evidence} details={runDetails} report={evidenceReport} onInspect={inspectEvidence} />}
        {tab === 'transcript' && (
          <section className="report-panel report-transcript">
            <h2><FileText size={18} /> Reviewed transcript</h2>
            {entry.audio && (
              <p className="report-overview__timestamp">
                {entry.audio.filename}
                {Number.isFinite(entry.audio.duration_seconds) && ` · ${formatAudioTime(entry.audio.duration_seconds)}`}
              </p>
            )}
            <p className="report-overview__summary" lang={entry.language}>{entry.transcript}</p>
          </section>
        )}
        {tab === 'claims' && (
          <section className="claims-list" aria-label="Claim assessments">
            {filter !== 'all' && (
              <div className="report-filter">
                <span role="status">Showing {shownClaims.length} of {claims.length} claims</span>
                <button className="btn btn--secondary btn--sm" type="button" onClick={() => setFilter('all')}>Show all claims</button>
              </div>
            )}
            {claims.length === 0 && <div className="report-empty">No claims extracted.</div>}
            {shownClaims.map(({ claim, index }) => <ReportClaim key={index} claim={claim} index={index} />)}
          </section>
        )}

        {tab === 'sources' && evidenceReport && <EvidenceExplorer claims={claims} report={evidenceReport} initialClaimIndex={evidenceClaimIndex} />}

        {tab === 'sources' && archived && (
          <div className="sources-list">
            <div className="alert-banner alert-banner--info"><Info size={17} /> Archived links are preserved as suggestions from the original report.</div>
            {sources.length === 0 && <div className="report-empty">No sources were cited for this investigation.</div>}
            {sources.map((src, i) => (
              <div key={i} className="source-card">
                <div className="source-card-header">
                  <FileText size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <span className="source-title">{src.title || src.url || `Source ${i + 1}`}</span>
                  {src.url && (
                    <a href={src.url} target="_blank" rel="noopener noreferrer" className="source-link" aria-label={`Open ${src.title || "cited source"}`}>
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
                {src.relevance && <p className="source-relevance">{src.relevance}</p>}
                {src.url && <div className="source-url">{src.url}</div>}
              </div>
            ))}
          </div>
        )}

        {tab === 'methodology' && (
          <div className="methodology-section">
            <div className="card">
              <div className="card-body methodology-body">
                <h3>VERITAS Intelligence Pipeline</h3>
                <p>VERITAS processes submitted content through a multi-stage intelligence pipeline designed to systematically evaluate the credibility of claims.</p>
                <div className="methodology-steps">
                  {[
                    { n: '01', title: 'Content Ingestion', desc: 'Submitted text, extracted articles, image text and reviewed audio transcripts are prepared for analysis.' },
                    { n: '02', title: 'Claim Extraction', desc: 'Key factual assertions are identified and isolated from the content using large language model analysis.' },
                    { n: '03', title: 'Evidence Retrieval and Review', desc: 'The configured search provider returns original passages. The chat model assesses each passage against its specific claim.' },
                    { n: '04', title: 'Verdict and Coverage', desc: 'Direct evidence can support or refute a claim. When a completed review finds no supporting evidence, the claim is marked Fake. Conflicting evidence, weak support, or incomplete checks leave the claim uncertain.' },
                    { n: '05', title: 'Report Generation', desc: 'A structured investigation report is generated summarizing findings, verdict distribution and source citations.' },
                  ].map(({ n, title, desc }) => (
                    <div key={n} className="methodology-step">
                      <div className="methodology-step-num">{n}</div>
                      <div>
                        <div className="methodology-step-title">{title}</div>
                        <div className="methodology-step-desc">{desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'limitations' && (
          <div className="limitations-section">
            <div className="card">
              <div className="card-body">
                <div className="alert-banner alert-banner--warning" style={{ marginBottom: '1.25rem' }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                  <span>These limitations are important to understand when interpreting any VERITAS investigation report.</span>
                </div>
                {[
                  { icon: <Info size={16} />, title: 'Search Coverage', desc: 'Results reflect the selected search index and the passages it returned. Check the original source for context and later updates.' },
                  { icon: <AlertTriangle size={16} />, title: 'Rate Limits', desc: 'API rate limits may affect analysis depth during high-load periods. Some claims may receive shorter explanations under rate-limit conditions.' },
                  { icon: <FileText size={16} />, title: 'OCR Accuracy', desc: 'Image-based investigations rely on optical character recognition. Handwritten text, stylized fonts, or poor-quality images may produce inaccurate text extraction.' },
                  { icon: <Bot size={16} />, title: 'AI Detection', desc: 'AI-origin signals are probabilistic. Edited AI text and sophisticated human writing can produce uncertain or incorrect classifications.' },
                  { icon: <HelpCircle size={16} />, title: 'Not Legal Evidence', desc: 'VERITAS reports are analytical assessments intended to inform research and decision-making. They are not legal evidence and should not be treated as such.' },
                  { icon: <ExternalLink size={16} />, title: 'URL Extraction', desc: 'JavaScript-rendered pages, paywalled content, and pages with aggressive bot protection may not extract correctly.' },
                ].map(({ icon, title, desc }, i) => (
                  <div key={i} className="limitation-item">
                    <div className="limitation-icon">{icon}</div>
                    <div>
                      <div className="limitation-title">{title}</div>
                      <div className="limitation-desc">{desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* AI Detection & ML supplementary */}
      {(entry.ai_detection || entry.ml) && (
        <div className="report-supplementary">
          {entry.ai_detection && (
            <section className="report-panel report-origin">
              <div className="report-origin__heading">
                <h2><Bot size={18} /> Origin signal assessment</h2>
                <span className={`badge ${entry.ai_detection.verdict === 'likely_ai' ? 'badge--red' : entry.ai_detection.verdict === 'likely_human' ? 'badge--green' : 'badge--slate'}`}>
                  {entry.ai_detection.verdict?.replace(/_/g, ' ') || 'Unknown'}
                </span>
              </div>
              <div className="card-body">
                {entry.ai_detection.explanation && <p>{entry.ai_detection.explanation}</p>}
                {aiProbability !== null && <ReportMeter label="AI likelihood" value={aiProbability} color="var(--report-accent)" />}
                {aiConfidence !== null && <ReportMeter label="Assessment confidence" value={aiConfidence} color="var(--report-neutral)" />}
                <div className="alert-banner alert-banner--info" style={{ marginTop: '0.75rem' }}>
                  <Info size={13} style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: '0.78rem' }}>This is a probabilistic linguistic assessment, not definitive proof of authorship.</span>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
