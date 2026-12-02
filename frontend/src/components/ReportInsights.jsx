import { useState } from 'react';
import { ChartBar, Database, GitFork } from 'lucide-react';
import { useScrollReveal } from '../contexts/useScrollReveal.js';
import { chatModelLabels, EVIDENCE_ISSUES, EVIDENCE_PROVIDERS, RELATIONSHIPS, REVIEW_STATES } from '../services/reportData.js';
import { EvidenceStatus } from './EvidenceExplorer.jsx';
import { ClaimVerdict } from './InvestigationResults.jsx';

const PROVENANCE = [
  { key: 'primary', label: 'First-hand', color: 'var(--report-accent)' },
  { key: 'secondary', label: 'Secondary', color: 'var(--report-glacier)' },
  { key: 'unclear', label: 'Undetermined', color: 'var(--report-neutral)' },
];

function share(part, whole) {
  return whole > 0 ? `${100 * part / whole}%` : '0%';
}

export function ReportFacts({ report, evidence, count }) {
  const facts = [
    ['Claims searched', Number.isInteger(report.attempted_claims) ? report.attempted_claims : '—'],
    ['Claims with passages', `${evidence.covered} / ${count}`],
    ['Distinct source URLs', Number.isInteger(report.retrieved_sources) ? report.retrieved_sources : '—'],
    ['Search outcome', REVIEW_STATES[report.status] || 'Unavailable'],
  ];
  return (
    <dl className="report-facts" aria-label="Evidence coverage">
      {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function reportRunDetails(analysis, report) {
  const models = chatModelLabels(analysis.provider_operations);
  const duration = Number.isFinite(analysis.analysis_time_ms) && analysis.analysis_time_ms > 0
    ? `${(analysis.analysis_time_ms / 1000).toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 })} s`
    : null;
  return [
    ['Search provider', EVIDENCE_PROVIDERS[report.provider] || 'Unavailable'],
    [models.length > 1 ? 'Analysis models' : 'Analysis model', models.join(', ') || analysis.model_used],
    ['Processing time', duration],
    ['Model tokens', Number.isInteger(analysis.tokens_used) && analysis.tokens_used > 0 ? analysis.tokens_used.toLocaleString() : null],
  ].filter(([, value]) => value);
}

function SourceProfile({ evidence, details, report }) {
  const issues = (report.issues || []).map(code => EVIDENCE_ISSUES[code]).filter(Boolean);
  return (
    <section className="report-panel report-source-profile" aria-labelledby="report-profile-title">
      <h2 id="report-profile-title"><Database size={19} /> Source profile</h2>
      {evidence.total ? (
        <>
          <p>Provenance across {evidence.total} source {evidence.total === 1 ? 'assessment' : 'assessments'}.</p>
          <ul className="report-profile-bars">
            {PROVENANCE.map(({ key, label, color }) => (
              <li key={key} style={{ '--insight-color': color, '--insight-share': share(evidence.provenance[key], evidence.total) }}>
                <span>{label}</span><strong>{evidence.provenance[key]}</strong>
                <span className="report-profile-bars__track" aria-hidden="true"><i /></span>
              </li>
            ))}
          </ul>
        </>
      ) : <p>No retrieved passages to profile.</p>}
      <dl className="report-run-details" aria-label="Run details">
        {details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {issues.length > 0 && <ul className="report-run-issues">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
    </section>
  );
}

export default function ReportInsights({ claims, evidence, details, report, onInspect }) {
  const [selectedIndex, selectClaim] = useState(() => Math.max(0, evidence.rows.findIndex(row => row.total > 0)));
  const revealRef = useScrollReveal();
  const relationships = Object.entries(RELATIONSHIPS);
  const max = Math.max(1, ...evidence.rows.map(row => row.total));
  const selected = claims[selectedIndex];
  const selectedRow = evidence.rows[selectedIndex];

  return (
    <div className="report-analysis" ref={revealRef}>
      <section className="report-panel report-claim-chart" aria-labelledby="report-claim-chart-title">
        <h2 id="report-claim-chart-title"><ChartBar size={20} /> Evidence by claim</h2>
        <p>Each bar counts the sources reviewed for a claim. Select a bar to see its verdict and evidence breakdown.</p>
        {claims.length > 0 ? (
          <>
            <ul className="report-chart-key" aria-label="Evidence relationship legend">
              {relationships.map(([key, meta]) => (
                <li key={key} style={{ '--insight-color': meta.color }}><span />{meta.label}</li>
              ))}
            </ul>
            <div className="report-claim-bars" role="group" aria-label="Select a claim" style={{ '--insight-step': share(1, max) }}>
              {claims.map((claim, index) => {
                const row = evidence.rows[index];
                return (
                  <button type="button" className="report-claim-bars__row" key={index} aria-pressed={index === selectedIndex}
                    aria-controls="report-chart-selection" onClick={() => selectClaim(index)}
                    aria-label={`Claim ${index + 1}, ${claim.text || 'Claim text unavailable'}, ${row.total} source assessments`}>
                    <span className="report-claim-bars__label" lang={claim.language || undefined}>{claim.text || `Claim ${index + 1}`}</span>
                    <span className="report-claim-bars__track" aria-hidden="true">
                      {relationships.map(([key, meta]) => {
                        const count = row.counts.get(key) ?? 0;
                        return count > 0 && <i key={key} style={{ '--insight-color': meta.color, '--insight-share': share(count, max) }} />;
                      })}
                    </span>
                    <strong aria-hidden="true">{row.total}</strong>
                  </button>
                );
              })}
            </div>
            <div id="report-chart-selection" className="report-chart-selection" aria-live="polite">
              <div className="report-chart-selection__detail" key={selectedIndex}>
                <div className="report-chart-selection__heading">
                  <h3>Claim {selectedIndex + 1} of {claims.length}</h3>
                  <ClaimVerdict verdict={selected.verdict} />
                </div>
                <p lang={selected.language || undefined}>{selected.text}</p>
                <EvidenceStatus claim={selected} />
                <dl className="report-chart-selection__counts">
                  {relationships.map(([key, meta]) => (
                    <div key={key}><dt>{meta.label}</dt><dd>{selectedRow.counts.get(key) ?? 0}</dd></div>
                  ))}
                </dl>
                {selected.explanation && <p>{selected.explanation}</p>}
                <button className="btn btn--secondary btn--sm" type="button" onClick={() => onInspect(selectedIndex)}><GitFork size={15} /> Open Evidence Explorer</button>
              </div>
            </div>
          </>
        ) : <div className="report-chart-empty">Evidence becomes available after the report extracts a checkable claim.</div>}
      </section>
      <SourceProfile evidence={evidence} details={details} report={report} />
    </div>
  );
}
