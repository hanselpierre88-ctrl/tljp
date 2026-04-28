import { useState, useEffect } from 'react'
import { AppUser, appUsersAPI, authAPI, activityLogAPI, ActivityLog } from '@/api/auth'
import { supabase } from '@/services/supabase'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download } from 'lucide-react'
import * as XLSX from 'xlsx'

const ALL_MODULES = [
  { path: '/product', label: 'Product Packaging' }, { path: '/material', label: 'Material' },
  { path: '/customer', label: 'Customer' }, { path: '/supplier', label: 'Supplier' },
  { path: '/inventory', label: 'Inventory' }, { path: '/sales', label: 'Sales Order' },
  { path: '/ppic', label: 'PPIC' }, { path: '/purchasing', label: 'Purchasing' },
  { path: '/production', label: 'Production Daily' }, { path: '/delivery', label: 'Delivery Note' },
  { path: '/return', label: 'Return' }, { path: '/invoice', label: 'Invoice' },
  { path: '/supplier-payment', label: 'Supplier Payment' }, { path: '/expenses', label: 'Expenses' },
  { path: '/ar', label: 'AR' }, { path: '/ap', label: 'AP' },
  { path: '/tax', label: 'Tax' }, { path: '/ledger', label: 'Ledger' },
  { path: '/report', label: 'Report' }, { path: '/settings', label: 'Settings' },
]

const THEMES = [
  { name: 'Default Gray', bg: '#f8fafc', label: 'Clean neutral' },
  { name: 'Warm White', bg: '#fafaf9', label: 'Warm off-white' },
  { name: 'Soft Blue', bg: '#eff6ff', label: 'Light blue tint' },
  { name: 'Sage Green', bg: '#f0fdf4', label: 'Soft green tint' },
  { name: 'Warm Sand', bg: '#fefce8', label: 'Warm yellow tint' },
  { name: 'Lavender', bg: '#faf5ff', label: 'Soft purple tint' },
  { name: 'Rose', bg: '#fff1f2', label: 'Soft rose tint' },
  { name: 'Slate', bg: '#f1f5f9', label: 'Cool slate gray' },
  { name: 'Dark Mode', bg: '#1e293b', label: 'Dark slate' },
  { name: 'Deep Navy', bg: '#0f172a', label: 'Deep dark blue' },
]

const BACKUP_TABLES = [
  'customer', 'supplier', 'material', 'product_packaging',
  'sales_order', 'work_order', 'purchase_order',
  'delivery_note', 'return_order', 'invoice',
  'supplier_payment', 'expenses', 'sj_recap',
  'production_daily', 'journal_entry', 'chart_of_accounts',
]

const DELETE_TABLES = [
  'activity_log', 'journal_entry', 'sj_recap',
  'supplier_payment', 'expenses', 'invoice',
  'return_order', 'delivery_note',
  'production_daily', 'work_order', 'purchase_order', 'sales_order',
]

interface SettingsProps {
  currentUser: AppUser
  onThemeChange?: (bg: string) => void
}

export const SettingsPage = ({ currentUser, onThemeChange }: SettingsProps) => {
  type ActiveTab = 'users' | 'activity' | 'appearance' | 'backup'
  const [activeTab, setActiveTab] = useState<ActiveTab>('users')
  const [users, setUsers] = useState<AppUser[]>([])
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)

  // User edit
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<AppUser | null>(null)
  const [editForm, setEditForm] = useState({ full_name: '', department: '', role: 'staff' as 'admin' | 'staff', allowed_modules: [] as string[], is_active: true })

  // Invite
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false)
  const [inviteForm, setInviteForm] = useState({ email: '', full_name: '', password: '', confirmPassword: '' })
  const [isInviting, setIsInviting] = useState(false)

  // Reset password
  const [resetDialogOpen, setResetDialogOpen] = useState(false)
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [isResetting, setIsResetting] = useState(false)

  // Activity log
  const [activityData, setActivityData] = useState<ActivityLog[]>([])
  const [activityTotal, setActivityTotal] = useState(0)
  const [activityPage, setActivityPage] = useState(1)
  const [activitySearch, setActivitySearch] = useState('')
  const [activityDateFrom, setActivityDateFrom] = useState('')
  const [activityDateTo, setActivityDateTo] = useState('')
  const [activityLoading, setActivityLoading] = useState(false)
  const activityLimit = 50

  // Appearance
  const [currentBg, setCurrentBg] = useState(() => localStorage.getItem('appBg') || '#f8fafc')

  // Backup
  const [isBackingUp, setIsBackingUp] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [backupProgress, setBackupProgress] = useState('')

  const isAdmin = currentUser.role === 'admin' || users.length === 0 || (users.length === 1 && users[0]?.id === currentUser.id)

  useEffect(() => { loadUsers() }, [])
  useEffect(() => { if (activeTab === 'activity') loadActivity() }, [activeTab, activityPage, activitySearch, activityDateFrom, activityDateTo])

  const loadUsers = async () => {
    try { const data = await appUsersAPI.getAll(); setUsers(data) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const loadActivity = async () => {
    setActivityLoading(true)
    try {
      const result = await activityLogAPI.getAll(activityPage, activityLimit, undefined, undefined, activityDateFrom || undefined, activityDateTo || undefined, activitySearch || undefined)
      setActivityData(result.data); setActivityTotal(result.total)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setActivityLoading(false) }
  }

  const handleExportActivity = async () => {
    try {
      const all = await activityLogAPI.exportAll(activityDateFrom || undefined, activityDateTo || undefined, activitySearch || undefined)
      const ws = XLSX.utils.json_to_sheet(all.map((log, i) => ({ 'NO': i+1, 'Time': new Date(log.created_at).toLocaleString('en-GB'), 'User': log.user_name, 'Action': log.action, 'Module': log.module, 'Description': log.description })))
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Activity Log')
      XLSX.writeFile(wb, `activity_log_${new Date().toISOString().split('T')[0]}.xlsx`)
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
  }

  const handleOpenEdit = (user: AppUser) => {
    setEditingUser(user)
    setEditForm({ full_name: user.full_name, department: user.department, role: user.role, allowed_modules: user.allowed_modules || [], is_active: user.is_active })
    setEditDialogOpen(true)
  }

  const handleSaveUser = async () => {
    if (!editingUser) return
    try {
      await appUsersAPI.update(editingUser.id, editForm)
      setEditDialogOpen(false); loadUsers()
      setToast({ message: 'User updated', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const toggleModule = (path: string) => {
    const mods = editForm.allowed_modules
    setEditForm(f => ({ ...f, allowed_modules: mods.includes(path) ? mods.filter((m: string) => m !== path) : [...mods, path] }))
  }
  const handleSelectAll = () => setEditForm(f => ({ ...f, allowed_modules: ALL_MODULES.map(m => m.path) }))
  const handleClearAll = () => setEditForm(f => ({ ...f, allowed_modules: [] }))

  const handleInvite = async () => {
    if (!inviteForm.email || !inviteForm.password) { setToast({ message: 'Email and password are required', type: 'error' }); return }
    if (inviteForm.password !== inviteForm.confirmPassword) { setToast({ message: 'Passwords do not match', type: 'error' }); return }
    if (inviteForm.password.length < 6) { setToast({ message: 'Password must be at least 6 characters', type: 'error' }); return }
    setIsInviting(true)
    try {
      await authAPI.createUser(inviteForm.email, inviteForm.password, inviteForm.full_name)
      setInviteDialogOpen(false); setInviteForm({ email: '', full_name: '', password: '', confirmPassword: '' })
      setToast({ message: 'User created successfully', type: 'success' })
      setTimeout(loadUsers, 1000)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsInviting(false) }
  }

  const handleResetPassword = async () => {
    if (!resetTarget || !newPassword) return
    if (newPassword.length < 6) { setToast({ message: 'Password must be at least 6 characters', type: 'error' }); return }
    setIsResetting(true)
    try {
      await authAPI.updateUserPassword(resetTarget.id, newPassword)
      setResetDialogOpen(false); setResetTarget(null); setNewPassword('')
      setToast({ message: 'Password updated', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsResetting(false) }
  }

  const handleDeleteUser = async (user: AppUser) => {
    if (!window.confirm(`Delete user ${user.full_name}? This cannot be undone.`)) return
    try {
      await authAPI.deleteAuthUser(user.id); loadUsers()
      setToast({ message: 'User deleted', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const applyTheme = (bg: string) => {
    setCurrentBg(bg); localStorage.setItem('appBg', bg)
    const root = document.getElementById('app-root')
    if (root) root.style.backgroundColor = bg
    document.body.style.backgroundColor = bg
    onThemeChange?.(bg)
  }

  const handleBackup = async () => {
    setIsBackingUp(true); setBackupProgress('Starting backup...')
    try {
      const backup: Record<string, any[]> = { _meta: [{ version: '1.0', created_at: new Date().toISOString() }] }
      for (const table of BACKUP_TABLES) {
        setBackupProgress(`Backing up ${table}...`)
        let all: any[] = []; let from = 0
        while (true) {
          const { data, error } = await supabase.from(table).select('*').range(from, from + 999)
          if (error || !data || data.length === 0) break
          all = all.concat(data); if (data.length < 1000) break; from += 1000
        }
        backup[table] = all
      }
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url
      a.download = `tljp_backup_${new Date().toISOString().split('T')[0]}.json`
      a.click(); URL.revokeObjectURL(url)
      setBackupProgress('Backup complete!')
      setToast({ message: 'Backup downloaded', type: 'success' })
    } catch (e: any) { setToast({ message: `Backup failed: ${e.message}`, type: 'error' }) }
    finally { setIsBackingUp(false); setTimeout(() => setBackupProgress(''), 3000) }
  }

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    if (!window.confirm('Restore will UPSERT all data from backup. Existing records with same ID will be overwritten. Continue?')) { e.target.value = ''; return }
    setIsRestoring(true); setBackupProgress('Reading file...')
    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const backup = JSON.parse(event.target?.result as string)
        if (!backup._meta) throw new Error('Invalid backup file')
        const restoreOrder = ['chart_of_accounts', 'customer', 'supplier', 'material', 'product_packaging', 'sales_order', 'work_order', 'purchase_order', 'delivery_note', 'return_order', 'invoice', 'supplier_payment', 'expenses', 'sj_recap', 'production_daily', 'journal_entry']
        for (const table of restoreOrder) {
          const rows = backup[table]; if (!rows?.length) continue
          setBackupProgress(`Restoring ${table} (${rows.length} rows)...`)
          for (let i = 0; i < rows.length; i += 100) {
            await supabase.from(table).upsert(rows.slice(i, i + 100), { onConflict: 'id' })
          }
        }
        setBackupProgress('Restore complete!')
        setToast({ message: 'Data restored successfully', type: 'success' })
      } catch (err: any) { setToast({ message: `Restore failed: ${err.message}`, type: 'error' }) }
      finally { setIsRestoring(false); setTimeout(() => setBackupProgress(''), 3000); e.target.value = '' }
    }
    reader.readAsText(file)
  }

  const handleDeleteAll = async () => {
    if (!window.confirm('⚠️ WARNING: This will permanently delete ALL transaction data. Master data (customers, suppliers, materials) will be kept. This cannot be undone. Continue?')) return
    const confirm2 = window.prompt('Type "DELETE ALL" to confirm:')
    if (confirm2 !== 'DELETE ALL') { setToast({ message: 'Cancelled', type: 'info' }); return }
    setIsDeleting(true); setBackupProgress('Deleting...')
    try {
      for (const table of DELETE_TABLES) {
        setBackupProgress(`Clearing ${table}...`)
        await supabase.from(table).delete().neq('id', '00000000-0000-0000-0000-000000000000')
      }
      setBackupProgress('Done!'); setToast({ message: 'All transaction data deleted', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsDeleting(false); setTimeout(() => setBackupProgress(''), 3000) }
  }

  const fmt = (d: string) => new Date(d).toLocaleString('en-GB', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })

  return (
    <div className="flex flex-col h-full p-4 gap-4">
      {/* Tabs */}
      <div className="flex items-center gap-4 flex-shrink-0">
        <div className="flex border border-gray-200 rounded-lg overflow-hidden">
          <button onClick={() => setActiveTab('users')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'users' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>Users</button>
          <button onClick={() => setActiveTab('activity')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'activity' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>Activity Log</button>
          <button onClick={() => setActiveTab('appearance')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'appearance' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>Appearance</button>
          {isAdmin && <button onClick={() => setActiveTab('backup')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'backup' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>Backup & Restore</button>}
        </div>
        {activeTab === 'users' && isAdmin && (
          <button onClick={() => setInviteDialogOpen(true)} className="btn btn-primary ml-auto">+ Add User</button>
        )}
      </div>

      {/* ── USERS TAB ─────────────────────────────────── */}
      {activeTab === 'users' && (
        <div className="flex-1 overflow-auto border rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-gray-100 z-10">
              <tr>
                <th className="border px-3 py-2 text-left">Name</th>
                <th className="border px-3 py-2 text-left">Email</th>
                <th className="border px-3 py-2 text-left">Department</th>
                <th className="border px-3 py-2 text-left">Role</th>
                <th className="border px-3 py-2 text-center">Modules</th>
                <th className="border px-3 py-2 text-center">Active</th>
                {isAdmin && <th className="border px-3 py-2 text-center">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {users.map(user => (
                <tr key={user.id} className={!user.is_active ? 'opacity-50' : ''}>
                  <td className="border px-3 py-2 font-medium">
                    {user.full_name}
                    {user.id === currentUser.id && <span className="ml-2 px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">You</span>}
                  </td>
                  <td className="border px-3 py-2 text-gray-500">{user.email}</td>
                  <td className="border px-3 py-2">{user.department || '-'}</td>
                  <td className="border px-3 py-2">
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${user.role === 'admin' ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-700'}`}>{user.role}</span>
                  </td>
                  <td className="border px-3 py-2 text-center">
                    {user.role === 'admin' ? <span className="text-green-600 text-xs">All</span> : <span className="text-gray-500">{(user.allowed_modules || []).length} modules</span>}
                  </td>
                  <td className="border px-3 py-2 text-center">{user.is_active ? <span className="text-green-600">✓</span> : <span className="text-red-400">✗</span>}</td>
                  {isAdmin && (
                    <td className="border px-3 py-2 text-center">
                      <div className="flex gap-1 justify-center">
                        <button onClick={() => handleOpenEdit(user)} className="px-2 py-0.5 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">Edit</button>
                        {user.id !== currentUser.id && (
                          <>
                            <button onClick={() => { setResetTarget(user); setNewPassword(''); setResetDialogOpen(true) }} className="px-2 py-0.5 bg-orange-500 text-white rounded text-xs hover:bg-orange-600">🔑 Pwd</button>
                            <button onClick={() => handleDeleteUser(user)} className="px-2 py-0.5 bg-red-500 text-white rounded text-xs hover:bg-red-600">✕</button>
                          </>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── ACTIVITY LOG TAB ──────────────────────────── */}
      {activeTab === 'activity' && (
        <div className="flex-1 flex flex-col gap-2 min-h-0">
          <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
            <div className="flex-1 min-w-0 max-w-sm">
              <SearchBar value={activitySearch} onChange={v => { setActivitySearch(v); setActivityPage(1) }} placeholder="Search user, action, module..." />
            </div>
            <input type="date" value={activityDateFrom} onChange={e => { setActivityDateFrom(e.target.value); setActivityPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
            <span className="text-gray-400 text-sm">–</span>
            <input type="date" value={activityDateTo} onChange={e => { setActivityDateTo(e.target.value); setActivityPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
            <button onClick={loadActivity} className="btn btn-secondary text-sm">🔍 Search</button>
            <span className="text-xs text-gray-500">{activityTotal} records</span>
            <button onClick={handleExportActivity} className="btn btn-secondary flex items-center gap-2 ml-auto"><Download size={16} /> Export</button>
          </div>
          <div className="flex-1 overflow-auto border rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-gray-100 z-10">
                <tr>
                  <th className="border px-3 py-2 text-left w-36">Time</th>
                  <th className="border px-3 py-2 text-left w-32">User</th>
                  <th className="border px-3 py-2 text-left w-20">Action</th>
                  <th className="border px-3 py-2 text-left w-24">Module</th>
                  <th className="border px-3 py-2 text-left">Description</th>
                </tr>
              </thead>
              <tbody>
                {activityData.map((log, idx) => (
                  <tr key={log.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="border px-3 py-1 text-gray-500 whitespace-nowrap">{fmt(log.created_at)}</td>
                    <td className="border px-3 py-1 font-medium">{log.user_name}</td>
                    <td className="border px-3 py-1">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${log.action === 'CREATE' ? 'bg-green-100 text-green-700' : log.action === 'UPDATE' ? 'bg-blue-100 text-blue-700' : log.action === 'DELETE' ? 'bg-red-100 text-red-700' : log.action === 'LOGIN' ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-700'}`}>{log.action}</span>
                    </td>
                    <td className="border px-3 py-1 text-gray-500">{log.module || '-'}</td>
                    <td className="border px-3 py-1">{log.description}</td>
                  </tr>
                ))}
                {activityData.length === 0 && !activityLoading && (
                  <tr><td colSpan={5} className="text-center py-8 text-gray-400">No activity recorded yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {activityTotal > activityLimit && (
            <div className="flex-shrink-0">
              <Pagination currentPage={activityPage} totalPages={Math.ceil(activityTotal/activityLimit)} totalItems={activityTotal} startIndex={(activityPage-1)*activityLimit} endIndex={Math.min(activityPage*activityLimit, activityTotal)} onPageChange={p => { setActivityPage(p); setTimeout(loadActivity, 0) }} />
            </div>
          )}
        </div>
      )}

      {/* ── APPEARANCE TAB ────────────────────────────── */}
      {activeTab === 'appearance' && (
        <div className="flex-1 p-4">
          <h3 className="font-semibold text-sm text-gray-700 mb-4">Background Theme</h3>
          <div className="grid grid-cols-5 gap-3">
            {THEMES.map(theme => {
              const isDark = theme.bg === '#1e293b' || theme.bg === '#0f172a'
              const isSelected = currentBg === theme.bg
              return (
                <button key={theme.bg} onClick={() => applyTheme(theme.bg)}
                  className={`relative rounded-xl border-2 p-4 text-left transition-all ${isSelected ? 'border-blue-500 shadow-md' : 'border-gray-200 hover:border-gray-300'}`}
                  style={{ backgroundColor: theme.bg }}>
                  {isSelected && <span className="absolute top-2 right-2 text-blue-500 text-xs font-bold">✓</span>}
                  <div className={`text-xs font-semibold mb-0.5 ${isDark ? 'text-white' : 'text-gray-800'}`}>{theme.name}</div>
                  <div className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{theme.label}</div>
                  <div className="flex gap-1 mt-2">
                    <div className={`w-3 h-3 rounded-full ${isDark ? 'bg-slate-600' : 'bg-white border border-gray-200'}`}></div>
                    <div className="w-3 h-3 rounded-full bg-blue-500 opacity-60"></div>
                    <div className={`w-3 h-3 rounded-full ${isDark ? 'bg-slate-500' : 'bg-gray-200'}`}></div>
                  </div>
                </button>
              )
            })}
          </div>
          <p className="text-xs text-gray-400 mt-4">Theme is saved locally and applies immediately.</p>
        </div>
      )}

      {/* ── BACKUP TAB ──────────────────────────────────── */}
      {activeTab === 'backup' && (
        <div className="flex-1 p-4 space-y-6 max-w-2xl">
          {backupProgress && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-2 text-xs text-blue-700 font-medium">⏳ {backupProgress}</div>
          )}
          <div className="border rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-sm text-gray-700">📦 Backup All Data</h3>
            <p className="text-xs text-gray-500">Export all data to a JSON file. Includes all tables: customers, suppliers, materials, sales orders, invoices, purchase orders, delivery notes, expenses, and more.</p>
            <button onClick={handleBackup} disabled={isBackingUp} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:bg-gray-300">
              {isBackingUp ? '⏳ Backing up...' : '⬇️ Download Backup'}
            </button>
          </div>
          <div className="border rounded-xl p-5 space-y-3">
            <h3 className="font-semibold text-sm text-gray-700">📂 Restore from Backup</h3>
            <p className="text-xs text-gray-500">Upload a backup JSON file to restore data. Existing records with the same ID will be overwritten. New records will be added.</p>
            <label className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm cursor-pointer ${isRestoring ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : 'bg-green-600 text-white hover:bg-green-700'}`}>
              {isRestoring ? '⏳ Restoring...' : '⬆️ Upload & Restore'}
              <input type="file" accept=".json" onChange={handleRestore} className="hidden" disabled={isRestoring} />
            </label>
          </div>
          <div className="border border-red-200 rounded-xl p-5 space-y-3 bg-red-50">
            <h3 className="font-semibold text-sm text-red-700">🗑️ Delete All Transaction Data</h3>
            <p className="text-xs text-red-600">Permanently deletes all transaction data. Master data (customers, suppliers, materials) will be kept.</p>
            <p className="text-xs text-red-500 font-semibold">⚠️ This action cannot be undone. Make sure to backup first.</p>
            <button onClick={handleDeleteAll} disabled={isDeleting} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 disabled:bg-gray-300">
              {isDeleting ? '⏳ Deleting...' : '🗑️ Delete All Transactions'}
            </button>
          </div>
        </div>
      )}

      {/* Edit User Dialog */}
      {editingUser && (
        <BaseDialog isOpen={editDialogOpen} title={`Edit User — ${editingUser.full_name}`}
          onClose={() => setEditDialogOpen(false)} maxWidth="max-w-2xl"
          actions={<><button onClick={() => setEditDialogOpen(false)} className="btn btn-secondary">Cancel</button><button onClick={handleSaveUser} className="btn btn-primary">Save</button></>}
        >
          <div className="flex gap-4">
            <div className="space-y-3 w-48 flex-shrink-0">
              <div><label className="text-xs text-gray-500">Full Name</label>
                <input type="text" value={editForm.full_name} onChange={e => setEditForm(f => ({ ...f, full_name: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
              <div><label className="text-xs text-gray-500">Department</label>
                <input type="text" value={editForm.department} onChange={e => setEditForm(f => ({ ...f, department: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
              <div><label className="text-xs text-gray-500">Role</label>
                <select value={editForm.role} onChange={e => setEditForm(f => ({ ...f, role: e.target.value as 'admin' | 'staff' }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                  <option value="staff">Staff</option><option value="admin">Admin</option>
                </select></div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="is_active" checked={editForm.is_active} onChange={e => setEditForm(f => ({ ...f, is_active: e.target.checked }))} className="cursor-pointer" />
                <label htmlFor="is_active" className="text-xs text-gray-700 cursor-pointer">Active</label>
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-700">Module Access</span>
                {editForm.role !== 'admin' && (
                  <div className="flex gap-2">
                    <button type="button" onClick={handleSelectAll} className="text-xs text-blue-600 hover:underline">Select All</button>
                    <button type="button" onClick={handleClearAll} className="text-xs text-red-500 hover:underline">Clear All</button>
                  </div>
                )}
              </div>
              {editForm.role === 'admin' ? (
                <div className="text-xs text-gray-500 bg-purple-50 border border-purple-200 rounded p-3">Admin has access to all modules.</div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto">
                  {ALL_MODULES.map(mod => (
                    <label key={mod.path} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 cursor-pointer">
                      <input type="checkbox" checked={editForm.allowed_modules.includes(mod.path)} onChange={() => toggleModule(mod.path)} className="cursor-pointer" />
                      <span className="text-xs">{mod.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        </BaseDialog>
      )}

      {/* Create User Dialog */}
      <BaseDialog isOpen={inviteDialogOpen} title="Create New User"
        onClose={() => { setInviteDialogOpen(false); setInviteForm({ email: '', full_name: '', password: '', confirmPassword: '' }) }} maxWidth="max-w-sm"
        actions={<><button onClick={() => { setInviteDialogOpen(false); setInviteForm({ email: '', full_name: '', password: '', confirmPassword: '' }) }} className="btn btn-secondary">Cancel</button><button onClick={handleInvite} disabled={isInviting} className="btn btn-primary">{isInviting ? 'Creating...' : 'Create User'}</button></>}
      >
        <div className="space-y-3">
          <div><label className="text-xs text-gray-500">Full Name</label>
            <input type="text" value={inviteForm.full_name} onChange={e => setInviteForm(f => ({ ...f, full_name: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" autoFocus /></div>
          <div><label className="text-xs text-gray-500">Email</label>
            <input type="email" value={inviteForm.email} onChange={e => setInviteForm(f => ({ ...f, email: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
          <div><label className="text-xs text-gray-500">Password</label>
            <input type="password" value={inviteForm.password} onChange={e => setInviteForm(f => ({ ...f, password: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
          <div><label className="text-xs text-gray-500">Confirm Password</label>
            <input type="password" value={inviteForm.confirmPassword} onChange={e => setInviteForm(f => ({ ...f, confirmPassword: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
        </div>
      </BaseDialog>

      {/* Reset Password Dialog */}
      {resetTarget && (
        <BaseDialog isOpen={resetDialogOpen} title={`Reset Password — ${resetTarget.full_name}`}
          onClose={() => { setResetDialogOpen(false); setResetTarget(null); setNewPassword('') }} maxWidth="max-w-sm"
          actions={<><button onClick={() => { setResetDialogOpen(false); setResetTarget(null); setNewPassword('') }} className="btn btn-secondary">Cancel</button><button onClick={handleResetPassword} disabled={isResetting} className="btn btn-primary">{isResetting ? 'Saving...' : 'Update Password'}</button></>}
        >
          <div className="space-y-3">
            <p className="text-xs text-gray-500">Set a new password for <span className="font-semibold text-gray-700">{resetTarget.email}</span></p>
            <div><label className="text-xs text-gray-500">New Password</label>
              <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className="w-full px-2 py-1 border rounded text-xs" autoFocus /></div>
          </div>
        </BaseDialog>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  )
}
