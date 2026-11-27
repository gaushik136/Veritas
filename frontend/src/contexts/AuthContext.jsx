import { createContext, useContext, useState } from 'react'

const SESSION_KEY = 'veritas:workspace_profile'
const AuthContext = createContext(null)

function loadProfile() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY)
    if (raw) return JSON.parse(raw)
  } catch {}
  return null
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => loadProfile())

  function signIn({ email, name, remember = true }) {
    const cleanEmail = (email || '').trim().toLowerCase()
    const displayName =
      (name || '').trim() ||
      cleanEmail
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase()) ||
      'Investigator'

    const profile = {
      email: cleanEmail,
      name: displayName,
      role: 'Investigator',
      initials: displayName.slice(0, 1).toUpperCase(),
      signedInAt: new Date().toISOString(),
      mode: 'local_preview',
    }
    setUser(profile)
    try {
      if (remember) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(profile))
        sessionStorage.removeItem(SESSION_KEY)
      } else {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(profile))
        localStorage.removeItem(SESSION_KEY)
      }
    } catch {}
    return profile
  }

  function signOut() {
    setUser(null)
    try {
      localStorage.removeItem(SESSION_KEY)
      sessionStorage.removeItem(SESSION_KEY)
    } catch {}
  }

  function updateProfile(patch) {
    if (!user) return
    const next = { ...user, ...patch }
    next.initials = (next.name || 'I').slice(0, 1).toUpperCase()
    setUser(next)
    try {
      if (localStorage.getItem(SESSION_KEY)) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(next))
      } else {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(next))
      }
    } catch {}
  }

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, signIn, signOut, updateProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
