import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Layers,
  FileCheck2,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Link2,
  Image as ImageIcon,
  AudioLines,
  History,
  ScanLine,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import AppShell from '../components/AppShell.jsx'
import InvestigationTools, { OriginTool } from '../components/InvestigationTools.jsx'
import { EvidencePhoto } from '../components/WorkspaceHero.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useLanguage } from '../contexts/LanguageContext.jsx'
import { useScrollReveal } from '../contexts/useScrollReveal.js'
import { getHistory } from '../services/history.js'
import { t } from '../services/i18n.js'

export default function OverviewPage() {
  const { lang } = useLanguage()
  const { user } = useAuth()
  const [daysWindow, setDaysWindow] = useState(30)
  const activityRef = useScrollReveal()
  const coverageRef = useScrollReveal()

  const history = useMemo(() => getHistory(), [])

  const stats = useMemo(() => {
    const totalInvestigations = history.length
    let claimsInvestigated = 0
    let verifiedClaims = 0
    let refutedClaims = 0
    let fakeClaims = 0
    let unverifiedClaims = 0

    const byType = { text: 0, url: 0, image: 0, audio: 0 }
    const byLang = { en: 0, ta: 0, hi: 0 }

    const now = Date.now()
    const cutoff = now - daysWindow * 24 * 60 * 60 * 1000
    const dailyMap = new Map()

    for (const item of history) {
      const itype = item.inputType || 'text'
      if (byType[itype] !== undefined) byType[itype] += 1

      const ilang = item.language || item.output_lang || 'en'
      if (byLang[ilang] !== undefined) byLang[ilang] += 1
      else byLang.en += 1

      const claims = item.gemini?.claims || []
      claimsInvestigated += claims.length
      for (const c of claims) {
        if (c.evidence_status === 'retrieved' && c.verdict === 'supported') verifiedClaims += 1
        else if (c.evidence_status === 'retrieved' && c.verdict === 'refuted') refutedClaims += 1
        else if (c.verdict === 'fake') fakeClaims += 1
        else unverifiedClaims += 1
      }

      const ts = new Date(item.timestamp).getTime()
      if (!Number.isNaN(ts) && ts >= cutoff) {
        const label = new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        dailyMap.set(label, (dailyMap.get(label) || 0) + 1)
      }
    }

    const activityData = Array.from(dailyMap.entries())
      .map(([date, count]) => ({ date, count }))
      .reverse()

    const verdictData = [
      { name: t('claim_supported', lang), value: verifiedClaims, color: 'var(--verification)' },
      { name: t('claim_refuted', lang), value: refutedClaims, color: 'var(--danger)' },
      { name: t('claim_fake', lang), value: fakeClaims, color: 'var(--amber)' },
      { name: t('claim_unverified', lang), value: unverifiedClaims, color: 'var(--chart-neutral)' },
    ].filter((d) => d.value > 0)

    const pct = (n, total) => (total > 0 ? ((n / total) * 100).toFixed(1) : '0.0')

    return {
      totalInvestigations,
      claimsInvestigated,
      verifiedClaims,
      flaggedClaims: refutedClaims + fakeClaims,
      unverifiedClaims,
      byType,
      byLang,
      activityData,
      verdictData,
      pct,
    }
  }, [history, daysWindow, lang])

  return (
    <AppShell>
    <div className="frost-workspace frost-dashboard">
      <header className="evidence-cover dashboard-banner">
        <div className="dashboard-banner__copy">
          <h1>Welcome, {user?.name || 'Investigator'}.</h1>
          <p>Check a new source or return to your reports.</p>
          <a className="btn btn--primary" href="#investigation-tools">Start an investigation</a>
        </div>
        <EvidencePhoto />
      </header>

      <section id="investigation-tools" aria-labelledby="dashboard-tools-title">
        <header className="frost-section-heading"><h2 id="dashboard-tools-title">Investigation tools</h2><p>Choose a source to get started.</p></header>
        <InvestigationTools lang={lang} />
      </section>

      <div className="dashboard-secondary">
        <section className="frost-panel dashboard-recent" aria-labelledby="recent-investigations-title">
          <header className="dashboard-recent__heading">
            <div><h2 id="recent-investigations-title">Recent investigations</h2><p>Reports saved in this browser</p></div>
            <Link to="/history" className="btn btn--secondary btn--sm">View history</Link>
          </header>
          {history.length ? (
            <ul>
              {history.slice(0, 3).map(item => (
                <li key={item.id}>
                  <Link to={`/results/${item.id}`}>
                    <span className="frost-icon"><FileText size={17} /></span>
                    <div><strong>{item.inputPreview || item.summary || 'Investigation report'}</strong>
                      <span>{item.inputType?.toUpperCase()} · {new Date(item.timestamp).toLocaleDateString()}</span></div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <div className="dashboard-recent__empty"><History size={22} /><span>{t('empty_overview_title', lang)}</span></div>}
        </section>
        <OriginTool lang={lang} />
      </div>

      <header className="frost-section-heading"><h2>Investigation activity</h2></header>
      {/* KPI Row */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-card__top">
            <span className="kpi-card__icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              <Layers size={18} />
            </span>
          </div>
          <div className="kpi-card__label">{t('kpi_total', lang)}</div>
          <div className="kpi-card__value">{stats.totalInvestigations}</div>
          <div className="kpi-card__sub">Recorded in local workspace</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card__top">
            <span className="kpi-card__icon" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}>
              <FileCheck2 size={18} />
            </span>
          </div>
          <div className="kpi-card__label">{t('kpi_claims', lang)}</div>
          <div className="kpi-card__value">{stats.claimsInvestigated}</div>
          <div className="kpi-card__sub">Extracted across all reports</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card__top">
            <span className="kpi-card__icon" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}>
              <ShieldCheck size={18} />
            </span>
          </div>
          <div className="kpi-card__label">{t('kpi_verified', lang)}</div>
          <div className="kpi-card__value">{stats.verifiedClaims}</div>
          <div className="kpi-card__sub">
            {stats.claimsInvestigated ? `${stats.pct(stats.verifiedClaims, stats.claimsInvestigated)}% of claims` : 'No claims recorded'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card__top">
            <span className="kpi-card__icon" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
              <AlertTriangle size={18} />
            </span>
          </div>
          <div className="kpi-card__label">{t('kpi_flagged', lang)}</div>
          <div className="kpi-card__value">{stats.flaggedClaims}</div>
          <div className="kpi-card__sub">
            {stats.claimsInvestigated ? `${stats.pct(stats.flaggedClaims, stats.claimsInvestigated)}% of claims` : 'No claims recorded'}
          </div>
        </div>
      </div>

      {history.length > 0 && (
        <>
          {/* Activity + Verdict Distribution */}
          <div className="charts-grid-main dashboard-activity-charts" ref={activityRef}>
            <div className="card">
              <div className="section-header">
                <h2 className="section-title">{t('chart_activity', lang)}</h2>
                <select
                  className="select-field"
                  style={{ width: 'auto', padding: '5px 10px', fontSize: '0.78rem' }}
                  aria-label="Activity date range"
                  value={daysWindow}
                  onChange={(e) => setDaysWindow(Number(e.target.value))}
                >
                  <option value={7}>Last 7 Days</option>
                  <option value={30}>Last 30 Days</option>
                  <option value={90}>Last 90 Days</option>
                </select>
              </div>
              <div style={{ width: '100%', height: 220 }}>
                <ResponsiveContainer>
                  <AreaChart data={stats.activityData}>
                    <defs>
                      <linearGradient id="iceArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.42} />
                        <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="date" stroke="var(--chart-tick)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} stroke="var(--chart-tick)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-strong)',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="count"
                      name="Investigations"
                      stroke="var(--accent)"
                      strokeWidth={2.2}
                      fill="url(#iceArea)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <div className="section-header">
                <h2 className="section-title">{t('chart_verdict_dist', lang)}</h2>
              </div>
              {stats.claimsInvestigated === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', paddingTop: 40, textAlign: 'center' }}>
                  No claims recorded yet.
                </p>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
                  <div style={{ width: 170, height: 170, position: 'relative' }}>
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie
                          data={stats.verdictData}
                          dataKey="value"
                          innerRadius={52}
                          outerRadius={74}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {stats.verdictData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                      }}
                    >
                      <strong style={{ fontSize: '1.2rem' }}>{stats.claimsInvestigated}</strong>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Claims</span>
                    </div>
                  </div>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 140 }}>
                    {stats.verdictData.map((d) => (
                      <div key={d.name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span className="dot" style={{ background: d.color }} />
                          <span>{d.name}</span>
                        </span>
                        <strong>{stats.pct(d.value, stats.claimsInvestigated)}%</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Distribution Row */}
          <div className="charts-grid-bottom dashboard-activity-charts" ref={coverageRef}>
            <div className="card">
              <div className="section-header">
                <h2 className="section-title">{t('chart_input_dist', lang)}</h2>
              </div>
              <div className="input-dist-grid">
                <div className="input-dist-tile">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent)' }}>
                    <FileText size={16} />
                    <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>Text</span>
                  </div>
                  <div className="input-dist-tile__val">{stats.pct(stats.byType.text, stats.totalInvestigations)}%</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{stats.byType.text} runs</div>
                </div>
                <div className="input-dist-tile">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--blue)' }}>
                    <Link2 size={16} />
                    <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>URL</span>
                  </div>
                  <div className="input-dist-tile__val">{stats.pct(stats.byType.url, stats.totalInvestigations)}%</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{stats.byType.url} runs</div>
                </div>
                <div className="input-dist-tile">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--amber)' }}>
                    <ImageIcon size={16} />
                    <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>Image</span>
                  </div>
                  <div className="input-dist-tile__val">{stats.pct(stats.byType.image, stats.totalInvestigations)}%</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{stats.byType.image} runs</div>
                </div>
                <div className="input-dist-tile">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent)' }}>
                    <AudioLines size={16} />
                    <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>{t('input_audio', lang)}</span>
                  </div>
                  <div className="input-dist-tile__val">{stats.pct(stats.byType.audio, stats.totalInvestigations)}%</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{stats.byType.audio} runs</div>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="section-header">
                <h2 className="section-title">{t('chart_lang_dist', lang)}</h2>
              </div>
              <div className="lang-bar">
                <div style={{ width: `${stats.pct(stats.byLang.en, stats.totalInvestigations)}%`, background: 'var(--accent)' }} />
                <div style={{ width: `${stats.pct(stats.byLang.ta, stats.totalInvestigations)}%`, background: 'var(--chart-neutral)' }} />
                <div style={{ width: `${stats.pct(stats.byLang.hi, stats.totalInvestigations)}%`, background: 'var(--ice)' }} />
              </div>
              <div className="lang-legend">
                <span className="lang-legend__item">
                  <span className="dot" style={{ background: 'var(--accent)' }} />
                  <span>English</span>
                  <strong>{stats.pct(stats.byLang.en, stats.totalInvestigations)}%</strong>
                </span>
                <span className="lang-legend__item">
                  <span className="dot" style={{ background: 'var(--chart-neutral)' }} />
                  <span>தமிழ்</span>
                  <strong>{stats.pct(stats.byLang.ta, stats.totalInvestigations)}%</strong>
                </span>
                <span className="lang-legend__item">
                  <span className="dot" style={{ background: 'var(--danger)' }} />
                  <span>हिन्दी</span>
                  <strong>{stats.pct(stats.byLang.hi, stats.totalInvestigations)}%</strong>
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
    </AppShell>
  )
}
