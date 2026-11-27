import { useState } from 'react';
import { ArrowUpRight, BookOpen, CircleHelp, FileSearch, GitFork, Layers3, Quote } from 'lucide-react';
import { EVIDENCE_ISSUES, EVIDENCE_STATES, RELATIONSHIPS, countBy, sourceUrl } from '../services/reportData.js';
import '../styles/evidence.css';

const PROVIDERS = { brave: 'Brave Search', wikipedia: 'Wikipedia' };
const LANGUAGE = { en: 'English', ta: 'Tamil', hi: 'Hindi' };
const REPORT_MESSAGES = {
  unavailable: 'A search provider is required to retrieve evidence. The claim verdicts remain uncertain.',
  retrieval_failed: 'The configured search provider could not complete the lookups.',
  no_evidence: 'The search completed without returning usable passages.',
  no_claims: 'No verifiable claims were extracted for retrieval.',
  partial: 'Some searches or assessments could not be completed.',
};

function dateLabel(value, dateOnly = false) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, dateOnly ? { dateStyle: 'medium', timeZone: 'UTC' } : { dateStyle: 'medium', timeStyle: 'short' });
}

export function EvidenceStatus({ claim }) {
  const label = EVIDENCE_STATES[claim.evidenceStatus] || 'Historical model assessment';
  return <span className="evidence-status" data-state={claim.evidenceStatus || 'archive'}>{label}</span>;
}

function Relationship({ relation }) {
  const meta = RELATIONSHIPS[relation];
  return <span className="evidence-relationship" style={{ '--relationship': meta.color }}>{meta.label}</span>;
}

export function EvidenceSourceCard({ item }) {
  const published = dateLabel(item.publication_date, true);
  const retrieved = dateLabel(item.retrieved_at);
  return (
    <article className="evidence-source-card">
      <header>
        <div>
          <span className="evidence-source-card__publisher">{item.publisher || item.domain}{item.publisher && item.domain && ` · ${item.domain}`}</span>
          <h3 lang={item.language || undefined}>{item.title}</h3>
        </div>
        <Relationship relation={item.relationship} />
      </header>
      <dl className="evidence-source-card__facts">
        <div><dt>Language</dt><dd>{LANGUAGE[item.language] || item.language || 'Unknown'}</dd></div>
        {published && <div><dt>Published</dt><dd><time dateTime={item.publication_date}>{published}</time></dd></div>}
        {retrieved && <div><dt>Retrieved</dt><dd><time dateTime={item.retrieved_at}>{retrieved}</time></dd></div>}
        <div><dt>Provenance assessment</dt><dd>{item.source_role === 'primary' ? 'First-hand' : item.source_role === 'secondary' ? 'Secondary' : 'Undetermined'}</dd></div>
      </dl>
      <div className="evidence-quotation">
        <span><Quote size={15} aria-hidden="true" /> Retrieved passage</span>
        <blockquote lang={item.language || undefined}>{item.excerpt}</blockquote>
      </div>
      <div className="evidence-relevance">
        <h4>How it relates to the claim</h4>
        <p>{item.explanation}</p>
        {item.shared_origin && <p className="evidence-attribution">Possible shared origin with another retrieved source.</p>}
      </div>
      <footer>
        <small>{item.attribution}</small>
        {sourceUrl(item.url) && <a className="btn btn--secondary btn--sm" href={item.url} target="_blank" rel="noopener noreferrer">Open original <ArrowUpRight size={15} /></a>}
      </footer>
    </article>
  );
}

function Distribution({ items }) {
  const counts = countBy(items, 'relationship');
  return (
    <section className="report-panel evidence-distribution" aria-labelledby="evidence-distribution-heading">
      <div>
        <h2 id="evidence-distribution-heading"><Layers3 size={19} /> Evidence distribution</h2>
        <p>One count per retrieved source and claim relationship.</p>
      </div>
      <div className="evidence-distribution__track" aria-hidden="true">
        {items.length > 0 && Object.entries(RELATIONSHIPS).map(([key, meta]) => {
          const count = counts.get(key) || 0;
          return count ? <span key={key} title={`${meta.name} · ${count}`} style={{ flexGrow: count, background: meta.color }} /> : null;
        })}
      </div>
      <ul className="evidence-distribution__legend">
        {Object.entries(RELATIONSHIPS).map(([key, meta]) => (
          <li key={key} style={{ '--relationship': meta.color }}><span /><span>{meta.name}</span><strong>{counts.get(key) || 0}</strong></li>
        ))}
      </ul>
    </section>
  );
}

export default function EvidenceExplorer({ claims, report }) {
  const firstAvailable = claims.findIndex(claim => claim.evidenceItems.length > 0);
  const [claimIndex, selectClaim] = useState(Math.max(firstAvailable, 0));
  const [sourceId, selectSource] = useState(null);
  const claim = claims[claimIndex];
  const selected = claim?.evidenceItems.find(item => item.id === sourceId) || claim?.evidenceItems[0];
  const items = claims.flatMap(item => item.evidenceItems);
  const issues = report.issues?.map(code => EVIDENCE_ISSUES[code]).filter(Boolean) || [];
  return (
    <div className="evidence-explorer">
      <header className="evidence-explorer__header">
        <span className="frost-icon"><GitFork size={22} /></span>
        <div><h2>Evidence Explorer</h2>
          <p>{report.provider ? PROVIDERS[report.provider] : 'Search unavailable'} · {report.retrieved_sources} distinct source URLs</p>
        </div>
      </header>
      {(REPORT_MESSAGES[report.status] || issues.length > 0) && (
        <div className="alert-banner alert-banner--info"><CircleHelp size={17} />
          <div>{REPORT_MESSAGES[report.status]}{issues.length > 0 && <p>{issues.join(' ')}</p>}</div>
        </div>
      )}
      <Distribution items={items} />
      {claim && (
        <section className="report-panel evidence-graph" aria-labelledby="evidence-graph-heading">
          <h2 id="evidence-graph-heading"><GitFork size={19} /> Claim-to-source graph</h2>
          <div className="evidence-graph__layout">
            <div className="evidence-graph__claims" role="group" aria-label="Select a claim">
              {claims.map((item, index) => (
                <button key={index} type="button" aria-pressed={index === claimIndex} aria-controls="evidence-map"
                  onClick={() => { selectClaim(index); selectSource(null); }}>
                  <span className="evidence-graph__claim-number">Claim {index + 1}</span>
                  <span className="evidence-graph__claim-text" lang={item.language || undefined}>{item.text}</span>
                  <small>{item.evidenceItems.length} {item.evidenceItems.length === 1 ? 'source' : 'sources'}</small>
                </button>
              ))}
            </div>
            <div className="evidence-graph__map" id="evidence-map">
              <div className="evidence-graph__root">
                <FileSearch size={20} /><strong>Claim {claimIndex + 1}</strong><p lang={claim.language || undefined}>{claim.text}</p><EvidenceStatus claim={claim} />
              </div>
              {claim.evidenceItems.length ? (
                <ul className="evidence-graph__nodes" aria-label="Sources for selected claim">
                  {claim.evidenceItems.map(item => (
                    <li key={item.id} style={{ '--relationship': RELATIONSHIPS[item.relationship].color }}>
                      <button type="button" aria-pressed={selected?.id === item.id} aria-controls="evidence-source-detail" onClick={() => selectSource(item.id)}>
                        <BookOpen size={16} aria-hidden="true" />
                        <span><strong>{item.title}</strong><small>{item.publisher || item.domain}</small></span>
                        <Relationship relation={item.relationship} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="evidence-graph__empty">{claim.explanation || 'No sources are available for this claim.'}</p>}
            </div>
          </div>
          {selected && <div id="evidence-source-detail" aria-live="polite"><EvidenceSourceCard key={selected.id} item={selected} /></div>}
        </section>
      )}
    </div>
  );
}
