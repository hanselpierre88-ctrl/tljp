import { supabase } from '@/services/supabase'
import { createClient } from '@supabase/supabase-js'

// Lazy admin client — initialized on first use
let _supabaseAdmin: ReturnType<typeof createClient> | null = null
function getAdminClient() {
  const serviceKey = import.meta.env.VITE_SUPABASE_SERVICE_KEY
    || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV1dnBpd3Rlb2tqdmx1bHd6dGl0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NzE0MTMxMCwiZXhwIjoyMDkyNzE3MzEwfQ.4ZyCJiuJ6gskYvj_PAUCpVpfKZL2vMBkAB5-MZC-lns'
  const url = import.meta.env.VITE_SUPABASE_URL
    || 'https://euvpiwteokjvlulwztit.supabase.co'
  if (!_supabaseAdmin) {
    _supabaseAdmin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    })
  }
  return _supabaseAdmin
}

export interface AppUser {
  id: string
  full_name: string
  email: string
  department: string
  role: 'admin' | 'staff'
  allowed_modules: string[]
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface ActivityLog {
  id: string
  user_id: string
  user_name: string
  action: string
  module: string
  record_id: string
  description: string
  created_at: string
}

// ── Auth ──────────────────────────────────────────────────────
export const authAPI = {
  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },

  async signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },

  async getSession() {
    const { data } = await supabase.auth.getSession()
    return data.session
  },

  async getCurrentUser(): Promise<AppUser | null> {
    const session = await this.getSession()
    if (!session) return null
    const { data, error } = await supabase.from('app_users').select('*').eq('id', session.user.id).single()
    if (error || !data) return null
    return data as AppUser
  },

  async createUser(email: string, password: string, fullName: string): Promise<{ user: any }> {
    const admin = getAdminClient()
    if (!admin) throw new Error('Admin key not configured. Add VITE_SUPABASE_SERVICE_KEY to .env')
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,  // skip email confirmation
      user_metadata: { full_name: fullName },
    })
    if (error) throw error
    // Profile is auto-created by trigger, but ensure it exists
    if (data.user) {
      await supabase.from('app_users').upsert({
        id: data.user.id,
        email,
        full_name: fullName,
        role: 'staff',
        allowed_modules: [],
        is_active: true,
      }, { onConflict: 'id' })
    }
    return { user: data.user }
  },

  async updateUserPassword(userId: string, newPassword: string): Promise<void> {
    const admin = getAdminClient()
    if (!admin) throw new Error('Admin key not configured')
    const { error } = await admin.auth.admin.updateUserById(userId, { password: newPassword })
    if (error) throw error
  },

  async deleteAuthUser(userId: string): Promise<void> {
    const admin = getAdminClient()
    if (!admin) throw new Error('Admin key not configured')
    const { error } = await admin.auth.admin.deleteUser(userId)
    if (error) throw error
  },

  async inviteUser(email: string, fullName: string) {
    // Legacy — kept for compatibility
    const { data, error } = await supabase.auth.signUp({
      email,
      password: Math.random().toString(36).slice(-12) + 'A1!',
      options: { data: { full_name: fullName } }
    })
    if (error) throw error
    return data
  },

  async resetPassword(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email)
    if (error) throw error
  },
}

// ── App Users ─────────────────────────────────────────────────
export const appUsersAPI = {
  async getAll() {
    const { data, error } = await supabase.from('app_users').select('*').order('created_at', { ascending: true })
    if (error) throw error
    return (data || []) as AppUser[]
  },

  async update(id: string, payload: Partial<Omit<AppUser, 'id' | 'created_at'>>) {
    const admin = getAdminClient()
    // Use admin client to bypass RLS for user management
    const client = admin || supabase
    const { error } = await client.from('app_users')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (error) throw error
  },

  async deactivate(id: string) {
    return this.update(id, { is_active: false })
  },
}

// ── Activity Log ──────────────────────────────────────────────
export const activityLogAPI = {
  async log(action: string, module: string, description: string, recordId = '') {
    try {
      const session = await supabase.auth.getSession()
      const userId = session.data.session?.user.id
      if (!userId) {
        console.warn('[ActivityLog] No session, skipping log:', action, module)
        return
      }

      // Get user name from app_users
      const { data: profile } = await supabase.from('app_users').select('full_name').eq('id', userId).single()

      const { error } = await supabase.from('activity_log').insert([{
        user_id: userId,
        user_name: profile?.full_name || session.data.session?.user.email || 'Unknown',
        action,
        module,
        record_id: recordId,
        description,
      }])
      if (error) console.error('[ActivityLog] Insert error:', error.message)
    } catch (e: any) {
      console.error('[ActivityLog] Failed:', e.message)
    }
  },

  async getAll(page = 1, limit = 50, userId?: string, module?: string, dateFrom?: string, dateTo?: string, search?: string) {
    const from = (page - 1) * limit
    let q = supabase.from('activity_log').select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
    if (userId) q = q.eq('user_id', userId)
    if (module) q = q.eq('module', module)
    if (dateFrom) q = q.gte('created_at', dateFrom)
    if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
    if (search) q = q.or(`user_name.ilike.%${search}%,description.ilike.%${search}%,action.ilike.%${search}%,module.ilike.%${search}%`)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as ActivityLog[], total: count || 0 }
  },

  async exportAll(dateFrom?: string, dateTo?: string, search?: string) {
    let all: ActivityLog[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('activity_log').select('*').order('created_at', { ascending: false })
      if (dateFrom) q = q.gte('created_at', dateFrom)
      if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
      if (search) q = q.or(`user_name.ilike.%${search}%,description.ilike.%${search}%,action.ilike.%${search}%,module.ilike.%${search}%`)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as ActivityLog[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
