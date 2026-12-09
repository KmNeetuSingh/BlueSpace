import { configureStore } from '@reduxjs/toolkit'
import auth from './authSlice'
import tasks from './tasksSlice'
import ui from './uiSlice'
import ai from './aiSlice'
import billing from './billingSlice'
import goals from './goalsSlice'

const store = configureStore({
  reducer: { auth, tasks, ui, ai, billing, goals },
})

export default store


