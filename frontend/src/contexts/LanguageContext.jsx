/**
 * LanguageContext — React context for the selected output language.
 * Wrap the application in <LanguageProvider> and consume with useLanguage().
 */
import { createContext, useContext, useState } from 'react'
import { loadLanguage, saveLanguage } from '../services/i18n.js'

const LanguageContext = createContext(null)

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => loadLanguage())

  function setLang(newLang) {
    if (['en', 'ta', 'hi'].includes(newLang)) {
      setLangState(newLang)
      saveLanguage(newLang)
    }
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider')
  return ctx
}
