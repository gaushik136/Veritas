import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search, Trash2, ArrowRight, FileText, Link2, Image as ImageIcon, AudioLines, History } from 'lucide-react'
import AppShell from '../components/AppShell.jsx'
import WorkspaceHero from '../components/WorkspaceHero.jsx'
import { useLanguage } from '../contexts/LanguageContext.jsx'
import { useToast } from '../contexts/ToastContext.jsx'
import { getHistory, clearHistory } from '../services/history.js'
import { evidenceScore } from '../services/reportData.js'
import { t } from '../services/i18n.js'

export default function HistoryPage() {
  const { lang } = useLanguage()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [items, setItems] = useState(() => getHistory())
  const query = searchParams.get('q') || ''
  const [dateFilter, setDateFilter] = useState('all') // 'all' | 'today' | '7d' | '30d'
  const [verdictFilter, setVerdictFilter] = useState('all') // 'all' | 'verified' | 'mixed' | 'flagged'
  const [typeFilter, setTypeFilter] = useState('all')
  const [confirmClear, setConfirmClear] = useState(false)

  const filtered = useMemo(() => {
    const now = Date.now()
    const today = new Date(now).toDateString()
    return items.filter((item) => {
      if (query.trim()) {
        const q = query.trim().toLowerCase()
        const haystack = `${item.transcript || item.inputPreview || ''} ${item.summary || ''} ${item.audio?.filename || ''}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (typeFilter !== 'all' && item.inputType !== typeFilter) return false

      if (verdictFilter !== 'all') {
        const score = evidenceScore(item)
        if (verdictFilter === 'uncertain' ? score !== null : score === null) return false
        if (verdictFilter === 'verified' && !(score >= 0.65)) return false
        if (verdictFilter === 'mixed' && !(score >= 0.35 && score < 0.65)) return false
        if (verdictFilter === 'flagged' && !(score !== null && score < 0.35)) return false
      }

      if (dateFilter !== 'all') {
        const date = new Date(item.timestamp)
        const ts = date.getTime()
        if (!Number.isFinite(ts) || ts > now) return false
        const diffDays = (now - ts) / (1000 * 60 * 60 * 24)
        if (dateFilter === 'today' && date.toDateString() !== today) return false
        if (dateFilter === '7d' && diffDays > 7) return false
        if (dateFilter === '30d' && diffDays > 30) return false
      }

      return true
    })
  }, [items, query, dateFilter, verdictFilter, typeFilter])

  function setQuery(query) {
    const next = new URLSearchParams(searchParams)
    if (query) next.set('q', query)
    else next.delete('q')
    setSearchParams(next, { replace: true })
  }

  function handleClear() {
    try {
      clearHistory()
    } catch {
      addToast('This browser could not clear investigation history.', 'error')
      return
    }
    setItems([])
    setConfirmClear(false)
    addToast('Investigation history cleared.', 'info')
  }

  function verdictBadge(score) {
    if (score === null || score === undefined) return <span className="badge badge--slate">Uncertain</span>
    if (score >= 0.65) return <span className="badge badge--green">{t('verdict_mostly_verified', lang)}</span>
    if (score >= 0.35) return <span className="badge badge--amber">{t('verdict_mixed', lang)}</span>
    return <span className="badge badge--red">{t('verdict_flagged', lang)}</span>
  }

  function typeIcon(type) {
    if (type === 'url') return <Link2 size={14} />
    if (type === 'image') return <ImageIcon size={14} />
    if (type === 'audio') return <AudioLines size={14} />
    return <FileText size={14} />
  }

  return (
    <AppShell>
      <div className="frost-workspace frost-history">
      <WorkspaceHero title={t('history_title', lang)} subtitle={t('history_sub', lang)} icon={History} />
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="history-filters" style={{ marginBottom: 0 }}>
          <div className="input-icon-wrap" style={{ flex: '1 1 240px' }}>
            <Search size={15} className="input-icon-wrap__left" />
            <input
              type="search"
              className="input-field input-icon-wrap__input"
              placeholder={t('search_placeholder', lang)}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="select-field"
            style={{ width: 'auto', minWidth: 130 }}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Date filter"
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          <select
            className="select-field"
            style={{ width: 'auto', minWidth: 140 }}
            value={verdictFilter}
            onChange={(e) => setVerdictFilter(e.target.value)}
            aria-label="Verdict filter"
          >
            <option value="all">All Verdicts</option>
            <option value="uncertain">Uncertain</option>
            <option value="verified">Verified</option>
            <option value="mixed">Unverified / Mixed</option>
            <option value="flagged">Flagged</option>
          </select>

          <select
            className="select-field"
            style={{ width: 'auto', minWidth: 120 }}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Input type filter"
          >
            <option value="all">All Types</option>
            <option value="text">Text</option>
            <option value="url">URL</option>
            <option value="image">Image</option>
            <option value="audio">{t('input_audio', lang)}</option>
          </select>

          {items.length > 0 && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setConfirmClear(true)}>
              <Trash2 size={14} />
              <span>{t('btn_clear_history', lang)}</span>
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '44px 24px' }}>
          <h3 style={{ margin: '0 0 6px' }}>No matching investigations</h3>
          <p style={{ margin: '0 0 18px', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
            {items.length === 0
              ? 'Your local investigation history is empty.'
              : 'Try adjusting your search query or filters.'}
          </p>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => navigate('/investigate/text')}>
            {t('start_investigation', lang)}
          </button>
        </div>
      ) : (
        <div className="history-list">
          {filtered.map((item) => (
            <div key={item.id} className="card history-item">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <span className="badge badge--slate">
                    {typeIcon(item.inputType)}
                    <span style={{ textTransform: 'uppercase' }}>{item.inputType || 'text'}</span>
                  </span>
                  {item.gemini?.evidence_report ? verdictBadge(evidenceScore(item)) : <span className="badge badge--slate">Historical assessment</span>}
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {new Date(item.timestamp).toLocaleString()}
                  </span>
                </div>
                <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: 4 }}>
                  {item.inputPreview || 'Untitled Investigation'}
                </div>
                {item.summary && (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.summary}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => navigate(`/results/${item.id}`)}
              >
                <span>{t('btn_view_report', lang)}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {confirmClear && (
        <div className="modal-backdrop" onClick={() => setConfirmClear(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px' }}>{t('btn_clear_history', lang)}</h3>
            <p style={{ margin: '0 0 18px', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              Remove all locally stored investigation records from this browser? This cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn--primary btn--sm" onClick={handleClear}>
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </AppShell>
  )
}
