// Every query here goes through req.supabase, which the auth middleware creates
// with the caller's own token. RLS ("own todos") then limits each user to their
// own rows. The .eq('user_id', ...) filters are kept as a second guard.

// Get all tasks for logged-in user
exports.getTasks = async (req, res) => {
  try {
    const userId = req.user.auth_user_id || req.user.id

    const { data, error } = await req.supabase
      .from('todos')
      .select('*')
      .eq('user_id', userId)

    if (error) {
      console.error('❌ Database query error:', error)
      return res.status(500).json({ error: error.message })
    }

    res.json(data)
  } catch (err) {
    console.error('🚨 Unexpected error in getTasks:', err)
    res.status(500).json({ error: err.message || 'Unknown error' })
  }
}

// Create new task
exports.createTask = async (req, res) => {
  try {
    const { title, notes, completed, priority, due_date, description } = req.body

    if (!title?.trim()) {
      return res.status(400).json({ error: 'Task title is required' })
    }

    // Owner always comes from the verified token, never from the request body
    const userId = req.user.auth_user_id || req.user.id
    if (!userId) {
      return res.status(401).json({ error: 'User authentication required' })
    }

    const newTask = {
      user_id: userId,
      title: title.trim(),
      notes: notes?.trim() || description?.trim() || null,
      completed: completed || false,
      priority: priority || 'medium',
      due_date: due_date || null,
    }

    const { data, error } = await req.supabase
      .from('todos')
      .insert(newTask)
      .select()
      .single()

    if (error) {
      console.error('Task creation failed:', error)
      return res.status(400).json({ error: error.message, code: error.code })
    }

    return res.status(201).json(data)
  } catch (err) {
    console.error('🚨 Unexpected error:', err)
    return res.status(500).json({ error: err.message || 'Unknown error' })
  }
}

// Update task
exports.updateTask = async (req, res) => {
  try {
    const { id } = req.params
    // Only editable fields; never let a request change id or user_id
    const allowed = ['title', 'notes', 'completed', 'priority', 'due_date']
    const changes = Object.fromEntries(
      Object.entries(req.body || {}).filter(([key]) => allowed.includes(key))
    )

    if (Object.keys(changes).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' })
    }

    if (!id) {
      return res.status(400).json({ error: 'Task ID is required' })
    }

    const userId = req.user.auth_user_id || req.user.id

    const { data, error } = await req.supabase
      .from('todos')
      .update(changes)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .maybeSingle()

    if (error) {
      console.error('Update task error:', error)
      return res.status(500).json({ error: error.message })
    }

    if (!data) {
      return res.status(404).json({ error: 'Task not found or not authorized' })
    }

    res.json(data)
  } catch (err) {
    console.error('🚨 Unexpected error updating task:', err)
    res.status(500).json({ error: err.message || 'Unknown error' })
  }
}

// Delete task
exports.deleteTask = async (req, res) => {
  try {
    const { id } = req.params

    if (!id) {
      return res.status(400).json({ error: 'Task ID is required' })
    }

    const userId = req.user.auth_user_id || req.user.id

    const { data, error } = await req.supabase
      .from('todos')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .maybeSingle()

    if (error) {
      console.error('Delete task error:', error)
      return res.status(500).json({ error: error.message })
    }

    if (!data) {
      return res.status(404).json({ error: 'Task not found or not authorized' })
    }

    res.json({ message: 'Task deleted successfully', data })
  } catch (err) {
    console.error('🚨 Unexpected error deleting task:', err)
    res.status(500).json({ error: err.message || 'Unknown error' })
  }
}
