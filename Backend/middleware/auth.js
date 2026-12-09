const { createUserClient } = require('../config/supabase')

async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' })
  }

  const token = authHeader.slice('Bearer '.length).trim()
  const db = createUserClient(token)

  const { data, error } = await db.auth.getUser(token)
  if (error || !data?.user) {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }

  // RLS lets a user read their own profile row.
  const { data: profileData, error: profileError } = await db
    .from('user_profiles')
    .select('*')
    .eq('id', data.user.id)
    .maybeSingle()

  if (profileError || !profileData) {
    req.user = {
      id: data.user.id,
      email: data.user.email,
      full_name: data.user.user_metadata?.full_name || data.user.email,
      auth_user_id: data.user.id,
    }
  } else {
    req.user = { ...profileData, email: data.user.email, auth_user_id: data.user.id }
  }

  // Queries made through req.supabase run as this user, so RLS applies.
  req.supabase = db
  next()
}

module.exports = authMiddleware
