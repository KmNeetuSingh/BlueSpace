import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import { goalsAPI } from '../utils/api'
import { localToday } from '../utils/dates'
import { logout } from './authSlice'

// code and usage let the billing slice open the upgrade screen when needed.
const rejection = (err, fallback) => ({
  message: err.response?.data?.error || fallback,
  code: err.response?.data?.code,
  usage: err.response?.data?.usage,
})

export const fetchGoals = createAsyncThunk('goals/fetch', async (_, { rejectWithValue }) => {
  try {
    return (await goalsAPI.list()).data.goals
  } catch (err) {
    return rejectWithValue(rejection(err, 'Could not load your goals'))
  }
})

export const createGoal = createAsyncThunk('goals/create', async ({ goal, targetDate, minutesPerDay }, { rejectWithValue }) => {
  try {
    return (await goalsAPI.create({ goal, targetDate, minutesPerDay, today: localToday() })).data
  } catch (err) {
    return rejectWithValue(rejection(err, 'Could not make your plan'))
  }
})

// auto: true when the app fixes a Pro user's plan on its own after missed days.
export const rescheduleGoal = createAsyncThunk('goals/reschedule', async ({ id }, { rejectWithValue }) => {
  try {
    return (await goalsAPI.reschedule(id, localToday())).data
  } catch (err) {
    return rejectWithValue(rejection(err, 'Could not fix the plan'))
  }
})

export const deleteGoal = createAsyncThunk('goals/delete', async (id, { rejectWithValue }) => {
  try {
    await goalsAPI.remove(id)
    return id
  } catch (err) {
    return rejectWithValue(rejection(err, 'Could not delete the goal'))
  }
})

const initialState = {
  items: [],
  status: 'idle',
  creating: false,
  createError: null,
  fixingId: null,
  lastFix: null, // { goalId, title, missed, targetDate, auto }
  error: null,
}

const goalsSlice = createSlice({
  name: 'goals',
  initialState,
  reducers: {
    dismissFix(state) {
      state.lastFix = null
    },
    clearGoalError(state) {
      state.error = null
      state.createError = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchGoals.pending, (state) => { state.status = 'loading' })
      .addCase(fetchGoals.fulfilled, (state, action) => { state.status = 'succeeded'; state.items = action.payload })
      .addCase(fetchGoals.rejected, (state, action) => { state.status = 'failed'; state.error = action.payload?.message })

      .addCase(createGoal.pending, (state) => { state.creating = true; state.createError = null })
      .addCase(createGoal.fulfilled, (state, action) => {
        state.creating = false
        state.items.push(action.payload.goal)
      })
      .addCase(createGoal.rejected, (state, action) => {
        state.creating = false
        // Upgrade-type refusals open the upgrade screen instead of showing an error.
        if (!action.payload?.code) state.createError = action.payload?.message || 'Could not make your plan'
      })

      .addCase(rescheduleGoal.pending, (state, action) => { state.fixingId = action.meta.arg.id; state.error = null })
      .addCase(rescheduleGoal.fulfilled, (state, action) => {
        const { goal, missed } = action.payload
        state.fixingId = null
        const i = state.items.findIndex((g) => g.id === goal.id)
        if (i >= 0) state.items[i] = goal
        if (missed > 0) {
          state.lastFix = { goalId: goal.id, title: goal.title, missed, targetDate: goal.target_date, auto: Boolean(action.meta.arg.auto) }
        }
      })
      .addCase(rescheduleGoal.rejected, (state, action) => {
        state.fixingId = null
        if (!action.payload?.code || action.payload.code === 'TARGET_PASSED') state.error = action.payload?.message
      })

      .addCase(deleteGoal.fulfilled, (state, action) => {
        state.items = state.items.filter((g) => g.id !== action.payload)
        if (state.lastFix?.goalId === action.payload) state.lastFix = null
      })
      .addCase(deleteGoal.rejected, (state, action) => { state.error = action.payload?.message })

      .addCase(logout, () => initialState)
  },
})

export const { dismissFix, clearGoalError } = goalsSlice.actions
export default goalsSlice.reducer
