import { useState, useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { fetchAISuggestions, createAISuggestion, deleteAISuggestion, toggleCheckbox, clearErrors } from '../store/aiSlice'
import { addTask, fetchTasks } from '../store/tasksSlice'
import { openUpgrade } from '../store/billingSlice'
import { useTranslation } from 'react-i18next'
import '../i18n'

export default function AIFloatingWidget() {
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const { suggestions, creating, error, createError, checkedItems } = useSelector(s => s.ai)
  const { plan, usage } = useSelector(s => s.billing)
  const quotaReached = Boolean(usage && usage.used >= usage.limit)

  const [open, setOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [title, setTitle] = useState('')
  const [responseLength, setResponseLength] = useState('short')
  const [expandedId, setExpandedId] = useState(null)
  const [isDarkTheme, setIsDarkTheme] = useState(document.documentElement.getAttribute('data-theme') === 'dark')

  useEffect(() => {
    if (open) dispatch(fetchAISuggestions())
  }, [open, dispatch])

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDarkTheme(document.documentElement.getAttribute('data-theme') === 'dark')
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (error || createError) {
      const timer = setTimeout(() => dispatch(clearErrors()), 5000)
      return () => clearTimeout(timer)
    }
  }, [error, createError, dispatch])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (quotaReached) {
      dispatch(openUpgrade('QUOTA_EXCEEDED'))
      return
    }
    if (!prompt.trim()) return
    let enhancedPrompt = prompt.trim()
    if (responseLength === 'short') enhancedPrompt += "\nKeep it short (1-3 points)."
    if (responseLength === 'medium') enhancedPrompt += "\nKeep it medium (3-5 points)."
    if (responseLength === 'long') enhancedPrompt += "\nDetailed points allowed."
    const result = await dispatch(createAISuggestion({ prompt: enhancedPrompt, title: title || undefined }))
    if (createAISuggestion.fulfilled.match(result)) {
      setPrompt(''); setTitle(''); setResponseLength('short')
    }
  }

  const toggleItem = (id, index) => dispatch(toggleCheckbox({ suggestionId: id, itemIndex: index }))
  const isChecked = (id, index) => checkedItems[id]?.[index] || false
  const toggleExpanded = id => setExpandedId(expandedId === id ? null : id)

  const parseItems = text => text.split('\n').filter(l => l.trim()).map(line => ({ text: line.replace(/^[-*0-9.[\]]+\s*/, ''), original: line }))

  const addAsTask = async (suggestion) => {
    try {
      const items = parseItems(suggestion.suggestion)
      const selected = items.filter((_, i) => isChecked(suggestion.id, i)).map(i => i.text).join('\n')
      const allChecked = items.length > 0 && items.every((_, i) => isChecked(suggestion.id, i))
      const taskData = { title: suggestion.title || 'AI Task', notes: selected || suggestion.suggestion, completed: allChecked, reason: 'AI Generated' }
      console.log('Dispatching addTask with:', taskData)
      const result = await dispatch(addTask(taskData))
      console.log('addTask result:', result)
      if (addTask.fulfilled.match(result)) {
        alert('AI suggestion added as task!')
        setOpen(false)
        console.log('Dispatching fetchTasks to refresh tasks')
        dispatch(fetchTasks())
      } else {
        console.error('addTask was not fulfilled:', result)
        alert('Failed to add task. Check console for details.')
      }
    } catch (error) {
      console.error('Error in addAsTask:', error)
      alert('Error adding task: ' + error.message)
    }
  }

  return (
    <>
      {/* Floating logo button */}
      <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 1000 }}>
        <button
          onClick={() => setOpen(!open)}
          style={{ width: 60, height: 60, borderRadius: '50%', backgroundColor: '#4f46e5', color: '#fff', border: 'none', cursor: 'pointer', fontSize: 24 }}
        >
          🤖
        </button>
      </div>

      {/* AI popup */}
      {open && (
        <div style={{
          position: 'fixed',
          bottom: 100,
          right: 24,
          width: 'min(360px, 90vw)',
          maxHeight: '80vh',
          backgroundColor: isDarkTheme ? 'var(--panel)' : '#fff',
          border: '1px solid var(--border)',
          borderRadius: 12,
          boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
          padding: 16,
          overflowY: 'auto',
          zIndex: 1000,
          color: 'var(--text)'
        }}>
          {/* Form */}
          <form onSubmit={handleSubmit}>
            <input placeholder={t('ai_title')} value={title} onChange={e => setTitle(e.target.value)} style={{ width: '100%', marginBottom: 8 }}/>
            <textarea placeholder="Enter prompt" value={prompt} onChange={e => setPrompt(e.target.value)} rows={3} style={{ width: '100%', marginBottom: 8 }} />
            <select value={responseLength} onChange={e => setResponseLength(e.target.value)} style={{ marginBottom: 8, width: '100%' }}>
              <option value="short">{t('short_points')}</option>
              <option value="medium">{t('medium_points')}</option>
              <option value="long">{t('long_points')}</option>
            </select>
            <button type="submit" className="btn primary" disabled={creating} style={{ width: '100%', marginBottom: 8 }}>{creating ? t('generating') : quotaReached ? `⭐ ${t('upgrade_to_pro')}` : t('generate_suggestion')}</button>
          </form>

          {usage && (
            <div className="usage-meter">
              <div className="usage-bar" aria-hidden>
                <span style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }} />
              </div>
              <div className="space-between">
                <span>{t('ai_usage', { used: usage.used, limit: usage.limit })}</span>
                {plan === 'free' && (
                  <button type="button" className="link-btn" onClick={() => dispatch(openUpgrade())}>{t('upgrade')}</button>
                )}
              </div>
            </div>
          )}
          {(createError || error) && <p className="form-error">{createError || error}</p>}

          {/* AI Suggestions */}
          {suggestions.map(s => {
            const items = parseItems(s.suggestion)
            return (
              <div key={s.id} style={{ borderTop: '1px solid var(--border)', paddingTop: 8, marginTop: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{s.title || t('ai_suggestion')}</strong>
                  <button className="btn ghost" onClick={() => dispatch(deleteAISuggestion(s.id))}>{t('delete')}</button>
                </div>
                <div style={{ marginTop: 8 }}>
                  {items.map((item, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
                      <input type="checkbox" checked={isChecked(s.id, i)} onChange={() => toggleItem(s.id, i)} style={{ marginRight: 8 }}/>
                      <span style={{ textDecoration: isChecked(s.id, i) ? 'line-through' : 'none' }}>{item.text}</span>
                    </div>
                  ))}
                  {s.suggestion.length > 200 && (
                    <button onClick={() => toggleExpanded(s.id)} style={{ fontSize: 12 }}>{expandedId === s.id ? t('show_less') : t('show_more')}</button>
                  )}
                </div>
                <button 
                  onClick={() => addAsTask(s)} 
                  className="btn primary" 
                  style={{ width: '100%', marginTop: 8 }}
                >
                  {t('add_as_task')}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}