import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import { billingAPI } from '../utils/api'
import { createAISuggestion } from './aiSlice'
import { createGoal } from './goalsSlice'
import { logout } from './authSlice'

const errorOf = (err, fallback) => err.response?.data?.error || fallback

const UPGRADE_CODES = ['QUOTA_EXCEEDED', 'GOAL_LIMIT', 'PRO_REQUIRED']

export const fetchPlans = createAsyncThunk('billing/plans', async (_, { rejectWithValue }) => {
  try {
    return (await billingAPI.plans()).data
  } catch (err) {
    return rejectWithValue(errorOf(err, 'Could not load plans'))
  }
})

export const fetchBillingStatus = createAsyncThunk('billing/status', async (_, { rejectWithValue }) => {
  try {
    return (await billingAPI.status()).data
  } catch (err) {
    return rejectWithValue(errorOf(err, 'Could not load your plan'))
  }
})

// Both return a URL on Dodo's site; the caller sends the browser there.
export const startCheckout = createAsyncThunk('billing/checkout', async (interval, { rejectWithValue }) => {
  try {
    return (await billingAPI.checkout(interval)).data.url
  } catch (err) {
    return rejectWithValue(errorOf(err, 'Could not start checkout'))
  }
})

export const openBillingPortal = createAsyncThunk('billing/portal', async (_, { rejectWithValue }) => {
  try {
    return (await billingAPI.portal()).data.url
  } catch (err) {
    return rejectWithValue(errorOf(err, 'Could not open billing'))
  }
})

const initialState = {
  plan: null, // 'free' | 'pro' once loaded
  usage: null, // { used, limit, resetsAt }
  subscription: null, // { status, currentPeriodEnd, cancelAtPeriodEnd }
  canManageBilling: false,
  offers: { monthly: false, yearly: false },
  limits: null, // { goals, autoFix } for the current plan
  plans: null, // public limits: { free: { aiPerMonth, goals }, pro: { aiPerMonth, goals } }
  upgradeOpen: false,
  upgradeReason: null, // why the upgrade screen opened: QUOTA_EXCEEDED | GOAL_LIMIT | PRO_REQUIRED
  redirecting: false,
  error: null,
}

const billingSlice = createSlice({
  name: 'billing',
  initialState,
  reducers: {
    openUpgrade(state, action) {
      state.upgradeOpen = true
      state.upgradeReason = action.payload || null
      state.error = null
    },
    closeUpgrade(state) {
      state.upgradeOpen = false
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPlans.fulfilled, (state, action) => {
        state.plans = action.payload
        state.offers = action.payload.offers
      })
      .addCase(fetchBillingStatus.fulfilled, (state, action) => {
        const { plan, usage, limits, subscription, canManageBilling, offers } = action.payload
        Object.assign(state, { plan, usage, limits, subscription, canManageBilling, offers })
      })

      .addCase(startCheckout.pending, (state) => { state.redirecting = true; state.error = null })
      .addCase(startCheckout.fulfilled, (state) => { state.redirecting = true })
      .addCase(startCheckout.rejected, (state, action) => { state.redirecting = false; state.error = action.payload })
      .addCase(openBillingPortal.pending, (state) => { state.redirecting = true; state.error = null })
      .addCase(openBillingPortal.rejected, (state, action) => { state.redirecting = false; state.error = action.payload })

      // Every AI call reports the new usage, so the meter stays current without refetching.
      .addCase(createAISuggestion.fulfilled, (state, action) => {
        if (action.payload?.usage) state.usage = action.payload.usage
      })
      .addCase(createGoal.fulfilled, (state, action) => {
        if (action.payload?.usage) state.usage = action.payload.usage
      })

      .addCase(logout, () => initialState)

      // Any request the server refused for plan reasons opens the upgrade screen,
      // except a fix the app tried on its own in the background.
      .addMatcher(
        (action) =>
          action.type.endsWith('/rejected') &&
          UPGRADE_CODES.includes(action.payload?.code) &&
          !action.meta?.arg?.auto,
        (state, action) => {
          state.upgradeOpen = true
          state.upgradeReason = action.payload.code
          state.error = null
          if (action.payload.usage) state.usage = action.payload.usage
        }
      )
  },
})

export const { openUpgrade, closeUpgrade } = billingSlice.actions
export default billingSlice.reducer
