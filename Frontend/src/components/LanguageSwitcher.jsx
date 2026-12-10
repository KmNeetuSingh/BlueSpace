import { useTranslation } from 'react-i18next'
import { useDispatch, useSelector } from 'react-redux'
import { setLanguage } from '../store/uiSlice'
import '../i18n'

// Two languages, so a two-button switch: one click, and both options stay visible.
const LANGUAGES = [
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'hi', label: 'हिं', name: 'हिंदी' },
]

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const dispatch = useDispatch()
  const lang = useSelector(state => state.ui.language)

  function choose(code) {
    if (code === lang) return
    dispatch(setLanguage(code))
    i18n.changeLanguage(code)
  }

  return (
    <div className="lang-switch" role="group" aria-label={t('language_label')}>
      {LANGUAGES.map(({ code, label, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          className={lang === code ? 'active' : ''}
          aria-pressed={lang === code}
          aria-label={name}
          title={name}
          onClick={() => choose(code)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
