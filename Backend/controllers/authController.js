// Sign-in and sign-up each use a fresh client. Doing them on the shared client
// would leave it holding that user's session for every request that follows.
const { createAuthClient } = require("../config/supabase");

// supabase-js reports "fetch failed" when it cannot reach the project at all
// (wrong SUPABASE_URL, or the project was paused or deleted).
function isConnectionError(error) {
  return error?.name === "AuthRetryableFetchError" || /fetch failed/i.test(error?.message || "");
}

const DB_UNREACHABLE = "Cannot reach the database. Please try again later.";

exports.register = async (req, res) => {
    try {
      const { email, password, options } = req.body;

      // Validate input
      if (!email || !password) {
        return res.status(400).json({ error: "Email and password are required" });
      }

      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ error: "Invalid email format" });
      }

      // Password strength validation
      if (password.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters long" });
      }

      const newEmail = email.trim();
      const full_name = options?.data?.full_name || '';
      const preferred_language = options?.data?.preferred_language || 'en';

      const { data, error } = await createAuthClient().auth.signUp({
        email: newEmail,
        password,
        options: {
          data: {
            full_name,
            preferred_language,
          },
        },
      });

      if (error) {
        console.error("Supabase signUp error:", error);
        if (isConnectionError(error)) {
          return res.status(503).json({ error: DB_UNREACHABLE });
        }
        return res.status(400).json({ error: error.message });
      }

      res.status(201).json({
        message: "User registered successfully",
        user: data.user,
        session: data.session,
      });
    } catch (err) {
      console.error('Registration error:', err);
      res.status(500).json({ error: 'Server error during registration' });
    }
};

exports.login = async (req, res) => {
    try {
      const { email, password } = req.body;

      // Validate input
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ error: 'Invalid email format' });
      }

      // 2️⃣ Login via Supabase Auth. After this, `supabase` holds the new session
      // in memory only, so the profile query below runs as this user.
      const supabase = createAuthClient();
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        if (isConnectionError(authError)) {
          console.error("Supabase unreachable during login:", authError.message);
          return res.status(503).json({ error: DB_UNREACHABLE });
        }
        return res.status(400).json({ error: authError.message });
      }

      const userId = authData.user.id;

      // 3️⃣ Fetch user profile
      const { data: profile, error: profileError } = await supabase
        .from('user_profiles')
        .select('full_name, preferred_language')
        .eq('id', userId)
        .single(); // fetch one record

      if (profileError) {
        console.warn('Could not fetch user profile:', profileError.message);
      }

      // 4️⃣ Return combined response
      return res.json({
        message: 'Login successful',
        user: {
          id: authData.user.id,
          email: authData.user.email,
          full_name: profile?.full_name || '',
          preferred_language: profile?.preferred_language || 'en',
        },
        access_token: authData.session?.access_token || null,
        refresh_token: authData.session?.refresh_token || null,
        expires_at: authData.session?.expires_at || null,
      });

    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ error: 'Server error' });
    }
};
