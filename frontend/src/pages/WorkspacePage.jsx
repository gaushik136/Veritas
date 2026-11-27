import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLanguage } from '../contexts/LanguageContext.jsx'
import { t } from '../services/i18n.js'
import PipelineSteps from '../components/PipelineSteps.jsx'

/** WorkspacePage — shows analysis pipeline progress.
 *  This page is shown when navigated via LandingPage during analysis.
 *  If accessed directly with no state, redirects home.
 */
export default function WorkspacePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { lang } = useLanguage()
  const state = location.state

  useEffect(() => {
    if (!state) navigate('/', { replace: true })
  }, [state, navigate])

  if (!state) return null

  const steps = buildSteps(state, lang)

  return (
    <div className="workspace">
      <div className="container container--narrow">
        <div className="workspace__header">
          <h1 className="workspace__title">{t('processing', lang)}</h1>
          <p className="workspace__subtitle">
            {t('hero_subtitle', lang)}
          </p>
        </div>

        <PipelineSteps steps={steps} />
      </div>
    </div>
  )
}

function buildSteps(state, lang) {
  const { status, inputType } = state

  const extractLabel =
    inputType === 'url' ? t('step_extract_url', lang) :
    inputType === 'image' ? t('step_extract_ocr', lang) :
    t('step_extract_text', lang)

  const steps = [
    {
      id: 'extract',
      label: extractLabel,
      status: status === 'pending' ? 'pending' :
              status === 'extracting' ? 'running' : 'done',
      note: status === 'extracting' ? t('note_fetching', lang) : null,
    },
    {
      id: 'gemini',
      label: t('step_analysis', lang),
      status: status === 'pending' || status === 'extracting' ? 'pending' :
              status === 'analyzing' ? 'running' : 'done',
      note: status === 'analyzing' ? t('note_claims', lang) : null,
    },
    {
      id: 'ml',
      label: t('step_ml', lang),
      status: status === 'pending' || status === 'extracting' || status === 'analyzing' ? 'pending' :
              status === 'classifying' ? 'running' : 'done',
      note: status === 'classifying' ? t('note_ml', lang) : null,
    },
    {
      id: 'report',
      label: t('step_report', lang),
      status: status === 'done' ? 'done' : 'pending',
    },
  ]

  return steps
}
