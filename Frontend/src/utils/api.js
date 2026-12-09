import axios from 'axios'

const api = axios.create({
baseURL: import.meta.env.VITE_API_BASE || 'http://localhost:3000'
})
api.interceptors.request.use(config => {
  try {
    const lang = localStorage.getItem('lang') || 'en'
    config.headers['X-Lang'] = lang
  } catch {
    console.log("error")
  }
  return config
})

api.setToken = token => {
  if (token) {
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`
  } else {
    delete api.defaults.headers.common['Authorization']
  }
}

// initialize from localStorage
try {
  const stored = JSON.parse(localStorage.getItem('auth') || 'null')
  if (stored?.access_token) api.setToken(stored.access_token)
} catch {console.log}

// AI Suggestions API
export const aiSuggestionsAPI = {
  // Get all AI suggestions for current user
  getSuggestions: () => api.get('/ai'),
  
  // Create new AI suggestion
  createSuggestion: (data) => api.post('/ai', data),
  
  // Delete AI suggestion
  deleteSuggestion: (id) => api.delete(`/ai/${id}`)
}

// Goal plans
export const goalsAPI = {
  list: () => api.get('/goals'),
  create: (data) => api.post('/goals', data),
  reschedule: (id, today) => api.post(`/goals/${id}/reschedule`, { today }),
  remove: (id) => api.delete(`/goals/${id}`),
}

// Daily reminders on Telegram
export const telegramAPI = {
  status: () => api.get('/telegram/status'),
  link: (data) => api.post('/telegram/link', data),
  update: (changes) => api.put('/telegram/settings', changes),
  test: () => api.post('/telegram/test'),
  unlink: () => api.delete('/telegram/link'),
}

// Plans and payments
export const billingAPI = {
  plans: () => api.get('/billing/plans'),
  status: () => api.get('/billing/status'),
  checkout: (interval) => api.post('/billing/checkout', { interval }),
  portal: () => api.post('/billing/portal'),
}

export default api


