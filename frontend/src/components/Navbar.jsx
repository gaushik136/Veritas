import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { checkHealth } from '../services/api.js'
import { useLanguage } from '../contexts/LanguageContext.jsx'
import { t } from '../services/i18n.js'
import LanguageSelector from './LanguageSelector.jsx'

export default function Navbar() {
  const location = useLocation()
  const { lang } = useLanguage()
  const [online, setOnline] = useState(null) // null=checking, true=online, false=offline

  useEffect(() => {
    let mounted = true
    async function ping() {
      try {
        await checkHealth()
        if (mounted) setOnline(true)
      } catch {
        if (mounted) setOnline(false)
      }
    }
    ping()
    const interval = setInterval(ping, 30_000)
    return () => { mounted = false; clearInterval(interval) }
  }, [])

  const isActive = (path) => location.pathname === path

  return (
    <header className="header">
      <div className="container">
        <div className="header__inner">
          <Link to="/" className="header__logo">
            <span className="header__logo-mark">V</span>
            VERITAS
          </Link>

          <nav className="header__nav" aria-label="Main navigation">
            <Link
              to="/"
              className={`header__nav-link ${isActive('/') ? 'active' : ''}`}
            >
              {t('nav_analyze', lang)}
            </Link>
            <Link
              to="/history"
              className={`header__nav-link ${isActive('/history') ? 'active' : ''}`}
            >
              {t('nav_history', lang)}
            </Link>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <LanguageSelector />
            <div className="header__status" aria-live="polite">
              <span
                className={`status-dot ${
                  online === null ? '' :
                  online ? 'status-dot--online' : 'status-dot--offline'
                }`}
                aria-hidden="true"
              />
              {online === null ? t('api_connecting', lang) :
               online ? t('api_online', lang) : t('api_offline', lang)}
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
