import { Routes, Route, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { initTheme } from './store/uiSlice'
import { selectIsAuthenticated } from './store/authSlice'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import TasksPage from './pages/TasksPage'
import LandingPage from './pages/LandingPage'
import LegalPage from './pages/LegalPage'
import Header from './components/Header'
import UpgradeModal from './components/UpgradeModal'
import CheckoutReturnBanner from './components/CheckoutReturnBanner'
import { fetchBillingStatus } from './store/billingSlice'

function App() {
  const dispatch = useDispatch()
  const isAuthed = useSelector(selectIsAuthenticated)
  const theme = useSelector(state => state.ui.theme)
  const location = useLocation()

  useEffect(() => {
    dispatch(initTheme())
  }, [dispatch])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    if (isAuthed) dispatch(fetchBillingStatus())
  }, [isAuthed, dispatch])

  return (
    <div className={location.pathname === '/' ? '' : 'container'}>
      <Header />
      {isAuthed && <CheckoutReturnBanner />}
      <Routes>
        <Route path="/" element={isAuthed ? <TasksPage /> : <LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/terms" element={<LegalPage doc="terms" />} />
        <Route path="/privacy" element={<LegalPage doc="privacy" />} />
        <Route path="/refund-policy" element={<LegalPage doc="refund" />} />
        <Route path="/contact" element={<LegalPage doc="contact" />} />
      </Routes>
      {isAuthed && <UpgradeModal />}
    </div>
  )
}

export default App
