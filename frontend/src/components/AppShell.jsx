import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  PlusSquare,
  FileText,
  Link2,
  Image as ImageIcon,
  AudioLines,
  ScanSearch,
  FlaskConical,
  History,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Globe,
} from 'lucide-react'
import VeritasLogo from './VeritasLogo.jsx'
import { useLanguage } from '../contexts/LanguageContext.jsx'
import { useTheme } from '../contexts/ThemeContext.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useToast } from '../contexts/ToastContext.jsx'
import { SUPPORTED_LANGUAGES, t } from '../services/i18n.js'
import { checkReady } from '../services/api.js'

export default function AppShell({ title, subtitle, children }) {
  const { lang, setLang } = useLanguage()
  const { resolvedTheme, toggleTheme } = useTheme()
  const { user, signOut } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [investigateOpen, setInvestigateOpen] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [langMenuOpen, setLangMenuOpen] = useState(false)
  const [checkingStatus, setCheckingStatus] = useState(false)

  const currentLang = SUPPORTED_LANGUAGES.find((l) => l.code === lang) || SUPPORTED_LANGUAGES[0]

  function handleSearchSubmit(e) {
    e.preventDefault()
    const q = searchQuery.trim()
    navigate(q ? `/history?q=${encodeURIComponent(q)}` : '/history')
    setMobileOpen(false)
  }

  function handleSignOut() {
    signOut()
    addToast('Signed out of workspace session.', 'info')
    navigate('/login')
  }

  async function handleStatus() {
    setCheckingStatus(true)
    try {
      const status = await checkReady()
      addToast(status.groq_configured ? 'VERITAS API is reachable. Groq is configured.' : 'VERITAS API is reachable.', 'info')
    } catch {
      addToast('The VERITAS API is currently unreachable.', 'error')
    } finally {
      setCheckingStatus(false)
    }
  }

  const navLinkClass = ({ isActive }) =>
    `sidebar-link ${isActive ? 'sidebar-link--active' : ''}`

  return (
    <div className="app-shell">
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Navigation Sidebar */}
      <aside className={`sidebar ${mobileOpen ? 'sidebar--open' : ''}`} aria-label="Main navigation">
        <div className="sidebar__header">
          <NavLink to="/overview" className="sidebar__logo-link" onClick={() => setMobileOpen(false)}>
            <VeritasLogo size={32} />
          </NavLink>
          <button
            type="button"
            className="sidebar__close-btn"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar__nav">
          <NavLink to="/overview" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <LayoutDashboard size={17} />
            <span>{t('nav_overview', lang)}</span>
          </NavLink>

          <div className="sidebar-group">
            <button
              type="button"
              className={`sidebar-group__trigger ${
                location.pathname.startsWith('/investigate/')
                  ? 'sidebar-group__trigger--active'
                  : ''
              }`}
              onClick={() => setInvestigateOpen((o) => !o)}
              aria-expanded={investigateOpen}
            >
              <span className="sidebar-group__left">
                <PlusSquare size={17} />
                <span>{t('nav_new_investigation', lang)}</span>
              </span>
              {investigateOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </button>

            {investigateOpen && (
              <div className="sidebar-group__items">
                <NavLink to="/investigate/text" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <FileText size={15} />
                  <span>{t('nav_text', lang)}</span>
                </NavLink>
                <NavLink to="/investigate/url" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <Link2 size={15} />
                  <span>{t('nav_url', lang)}</span>
                </NavLink>
                <NavLink to="/investigate/image" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <ImageIcon size={15} />
                  <span>{t('nav_image', lang)}</span>
                </NavLink>
                <NavLink to="/investigate/audio" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  <AudioLines size={15} />
                  <span>{t('nav_audio', lang)}</span>
                </NavLink>
              </div>
            )}
          </div>

          <NavLink to="/ai-detection" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <ScanSearch size={17} />
            <span>{t('nav_ai_detect', lang)}</span>
          </NavLink>

          <NavLink to="/research/clasp" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <FlaskConical size={17} />
            <span>{t('nav_clasp', lang)}</span>
          </NavLink>

          <NavLink to="/history" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <History size={17} />
            <span>{t('nav_history', lang)}</span>
          </NavLink>

          <NavLink to="/settings" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            <Settings size={17} />
            <span>{t('nav_settings', lang)}</span>
          </NavLink>
        </nav>

        <div className="sidebar__footer">
          <div className="sidebar-user">
            <div className="sidebar-user__avatar">{user?.initials || 'V'}</div>
            <div className="sidebar-user__meta">
              <div className="sidebar-user__name">{user?.name || 'Investigator'}</div>
              <div className="sidebar-user__role">{t('role_investigator', lang)}</div>
            </div>
            <button
              type="button"
              className="sidebar-user__logout"
              onClick={handleSignOut}
              title={t('nav_sign_out', lang)}
              aria-label={t('nav_sign_out', lang)}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="app-content">
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="topbar__menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <div className="topbar__titles">
              {title ? <h1 className="topbar__title">{title}</h1> : <span className="topbar__title topbar__workspace">Workspace</span>}
              {subtitle && <p className="topbar__subtitle">{subtitle}</p>}
            </div>
          </div>

          <div className="topbar__actions">
            <form className="topbar-search" onSubmit={handleSearchSubmit}>
              <Search size={15} className="topbar-search__icon" />
              <input
                type="search"
                aria-label={t('search_placeholder', lang)}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('search_placeholder', lang)}
                className="topbar-search__input"
              />
            </form>

            <button
              type="button"
              className="icon-btn"
              onClick={handleStatus}
              disabled={checkingStatus}
              aria-label="Check API status"
              title="Check API status"
            >
              <Bell size={16} />
            </button>

            <button
              type="button"
              className="theme-pill"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title={`Theme: ${resolvedTheme}`}
            >
              <span className={`theme-pill__opt ${resolvedTheme === 'light' ? 'is-active' : ''}`}>
                <Sun size={13} />
              </span>
              <span className={`theme-pill__opt ${resolvedTheme === 'dark' ? 'is-active' : ''}`}>
                <Moon size={13} />
              </span>
            </button>

            <div className="lang-dropdown">
              <button
                type="button"
                className="lang-dropdown__btn"
                onClick={() => setLangMenuOpen((o) => !o)}
                aria-expanded={langMenuOpen}
              >
                <Globe size={14} />
                <span>{currentLang.short}</span>
                <ChevronDown size={13} />
              </button>
              {langMenuOpen && (
                <div className="lang-dropdown__menu" role="menu">
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      className={`lang-dropdown__item ${lang === l.code ? 'is-active' : ''}`}
                      onClick={() => {
                        setLang(l.code)
                        setLangMenuOpen(false)
                      }}
                    >
                      <span>{l.label}</span>
                      <span className="lang-dropdown__code">{l.short}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="main-workspace">{children}</main>
      </div>
    </div>
  )
}
