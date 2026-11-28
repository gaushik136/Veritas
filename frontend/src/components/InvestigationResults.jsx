import { useSyncExternalStore } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ChartPie, ChevronDown, CircleCheck, CircleHelp, CircleX, TriangleAlert } from 'lucide-react';
import { EvidenceSourceCard, EvidenceStatus } from './EvidenceExplorer.jsx';
import { RELATIONSHIPS, countBy } from '../services/reportData.js';

const VERDICTS = {
  supported: { label: 'Supported', color: 'var(--report-supported)', icon: CircleCheck },
  refuted: { label: 'Refuted', color: 'var(--report-refuted)', icon: CircleX },
  fake: { label: 'Fake', color: 'var(--report-amber)', icon: TriangleAlert },
  unverified: { label: 'Unverified', color: 'var(--report-neutral)', icon: CircleHelp },
  insufficient_evidence: { label: 'Insufficient evidence', color: 'var(--report-neutral)', icon: CircleHelp },
  misleading: { label: 'Misleading', color: 'var(--report-amber)', icon: TriangleAlert },
  unknown: { label: 'Unknown', color: 'var(--report-neutral)', icon: CircleHelp },
};

const MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeToMotion(onChange) {
  const media = window.matchMedia(MOTION_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function useChartAnimation() {
  return useSyncExternalStore(subscribeToMotion, () => !window.matchMedia(MOTION_QUERY).matches, () => false);
}

function ChartTooltip({ active, payload }) {
  const data = active && payload?.[0]?.payload;
  if (!data) return null;
  return (
    <div className="report-chart-tooltip">
      <span>{data.name}</span>
      <strong>{data.value} {data.value === 1 ? 'claim' : 'claims'}</strong>
    </div>
  );
}

export function VerdictDistribution({ claims, filter, onFilter, archived }) {
  const animate = useChartAnimation();
  const counts = countBy(claims, 'verdict');
  const data = Object.entries(VERDICTS)
    .filter(([key]) => counts.has(key))
    .map(([key, { label, color }]) => ({ key, name: label, color, value: counts.get(key) }));

  return (
    <section className="report-panel" aria-labelledby="verdict-distribution-title">
      <h2 id="verdict-distribution-title"><ChartPie size={18} /> {archived ? 'Archived verdict distribution' : 'Verdict distribution'}</h2>
      {data.length ? (
        <div className="report-distribution">
          <div className="report-donut">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="67%"
                  outerRadius="93%"
                  startAngle={90}
                  endAngle={-270}
                  paddingAngle={data.length > 1 ? 3 : 0}
                  cornerRadius={3}
                  stroke="none"
                  isAnimationActive={animate}
                  animationDuration={340}
                >
                  {data.map(({ key, color }) => <Cell key={key} fill={color} />)}
                </Pie>
                <Tooltip content={<ChartTooltip />} isAnimationActive={animate} animationDuration={180} />
              </PieChart>
            </ResponsiveContainer>
            <div className="report-donut__label" aria-hidden="true"><strong>{claims.length}</strong><span>{claims.length === 1 ? 'claim' : 'claims'}</span></div>
          </div>
          <ul className="report-distribution__legend">
            {data.map(({ key, name, color, value }) => (
              <li key={key}>
                <button type="button" onClick={() => onFilter(filter === key ? 'all' : key)} aria-pressed={filter === key} aria-label={`Filter claims by ${name}, ${value} ${value === 1 ? 'claim' : 'claims'}`}>
                  <span className="report-distribution__dot" style={{ background: color }} />
                  <span>{name}</span>
                  <strong>{value}</strong>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="report-panel__empty">No claims were returned for this investigation.</p>}
    </section>
  );
}

export function ReportMeter({ label, value, color }) {
  return (
    <div className="report-meter">
      <div><span>{label}</span><strong>{value}%</strong></div>
      <div className="report-meter__track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
        <span style={{ '--meter-value': `${value}%`, '--meter-color': color }} />
      </div>
    </div>
  );
}

export function ClaimVerdict({ verdict }) {
  const { label, color, icon: Icon } = VERDICTS[verdict];
  return <span className="report-claim__verdict" style={{ '--claim-color': color }}><Icon size={15} aria-hidden="true" /> {label}</span>;
}

export function ReportClaim({ claim, index }) {
  const { color } = VERDICTS[claim.verdict];
  const groups = Object.entries(RELATIONSHIPS)
    .map(([key, meta]) => ({ ...meta, items: claim.evidenceItems.filter(item => item.relationship === key) }))
    .filter(group => group.items.length > 0);

  return (
    <details className="report-claim evidence-claim" style={{ '--claim-color': color }} open={index === 0}>
      <summary className="evidence-claim__summary">
        <span className="evidence-claim__heading">
          <span className="report-claim__index">Claim {index + 1}</span>
          <strong lang={claim.language || undefined}>{claim.text || 'Claim text unavailable'}</strong>
        </span>
        <ClaimVerdict verdict={claim.verdict} />
        <ChevronDown size={18} className="evidence-claim__toggle" aria-hidden="true" />
      </summary>
      <div className="evidence-claim__body">
        <EvidenceStatus claim={claim} />
        {claim.confidence !== null && <ReportMeter label="Claim confidence" value={claim.confidence} color={color} />}
        <p>{claim.explanation || 'No explanation was returned.'}</p>
        {claim.evidenceIssue && <p className="evidence-attribution">{claim.evidenceIssue}</p>}
        {groups.map(group => (
          <section key={group.name} className="evidence-claim__group">
            <h4>{group.name} <span>{group.items.length}</span></h4>
            {group.items.map(item => <EvidenceSourceCard key={item.id} item={item} />)}
          </section>
        ))}
      </div>
    </details>
  );
}
