import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export type ExpenseStatus = 'OPEN' | 'CLOSED'

export const EXPENSE_CATEGORIES = [
  'Operasional', 'Transport', 'ATK', 'Makan & Minum',
  'Utilitas', 'Maintenance', 'Komunikasi', 'Lainnya',
] as const

export type ExpenseCategory = typeof EXPENSE_CATEGORIES[number]

export interface Expense {
  id: string
  expense_no: string
  expense_date: string
  category: string
  description: string
  amount: number
  payment_method: string
  paid_by: string
  reference_no: string
  receipt_url: string
  receipt_name: string
  status: ExpenseStatus
  notes: string
  created_at: string
  updated_at: string
  updated_by: string
}

const TABLE = 'expenses'
const BUCKET = 'purchase-docs'
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']

export const expensesAPI = {
  async getAll(page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string, category?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('expense_date', dateFrom)
    if (dateTo) q = q.lte('expense_date', dateTo)
    if (status) q = q.eq('status', status)
    if (category) q = q.eq('category', category)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as Expense[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string, category?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .or(`expense_no.ilike.%${query}%,description.ilike.%${query}%,paid_by.ilike.%${query}%,reference_no.ilike.%${query}%`)
      .order('expense_date', { ascending: false })
    if (dateFrom) q = q.gte('expense_date', dateFrom)
    if (dateTo) q = q.lte('expense_date', dateTo)
    if (status) q = q.eq('status', status)
    if (category) q = q.eq('category', category)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as Expense[], total: count || 0 }
  },

  async create(payload: Omit<Expense, 'id' | 'created_at' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase.from(TABLE)
      .insert([{ ...payload, updated_by: 'System' }]).select().single()
    if (error) throw error
    activityLogAPI.log('CREATE', 'expenses', `Created expense ${(data as Expense).expense_no} - ${(data as Expense).description}`, (data as Expense).id)
    return data as Expense
  },

  async update(id: string, payload: Partial<Omit<Expense, 'id' | 'created_at' | 'updated_at' | 'updated_by'>>) {
    const { data, error } = await supabase.from(TABLE)
      .update({ ...payload, updated_at: new Date().toISOString(), updated_by: 'System' })
      .eq('id', id).select().single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'expenses', `Updated expense ${(data as Expense).expense_no}`, id)
    return data as Expense
  },

  async delete(id: string) {
    const { error } = await supabase.from(TABLE).delete().eq('id', id)
    if (error) throw error
    activityLogAPI.log('DELETE', 'expenses', `Deleted expense`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase.from(TABLE).delete().in('id', ids)
    if (error) throw error
  },

  async uploadReceipt(expenseNo: string, file: File): Promise<{ url: string; name: string }> {
    const path = `expenses/${expenseNo}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      cacheControl: '3600', upsert: false,
      contentType: file.type || 'application/octet-stream',
    })
    if (error) throw error
    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(path)
    return { url: urlData.publicUrl, name: file.name }
  },

  async generateExpenseNo(): Promise<string> {
    const now = new Date()
    const yy = String(now.getFullYear()).slice(2)
    const roman = ROMAN[now.getMonth()]
    const pattern = `%/EXP/TLJ/${roman}/${yy}`
    const { data } = await supabase.from(TABLE).select('expense_no')
      .ilike('expense_no', pattern).order('expense_no', { ascending: false })
    let seq = 1
    if (data && data.length > 0) {
      const nums = data.map(r => parseInt(r.expense_no.split('/')[0]) || 0)
      seq = Math.max(...nums) + 1
    }
    return `${String(seq).padStart(3, '0')}/EXP/TLJ/${roman}/${yy}`
  },

  async exportAll(searchQuery?: string, dateFrom?: string, dateTo?: string, status?: string, category?: string) {
    let all: Expense[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from(TABLE).select('*').order('expense_date', { ascending: false })
      if (searchQuery) q = q.or(`expense_no.ilike.%${searchQuery}%,description.ilike.%${searchQuery}%,paid_by.ilike.%${searchQuery}%`)
      if (dateFrom) q = q.gte('expense_date', dateFrom)
      if (dateTo) q = q.lte('expense_date', dateTo)
      if (status) q = q.eq('status', status)
      if (category) q = q.eq('category', category)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as Expense[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },

  /** Summary total per category for current filter */
  async getSummary(dateFrom?: string, dateTo?: string) {
    let q = supabase.from(TABLE).select('category, amount')
    if (dateFrom) q = q.gte('expense_date', dateFrom)
    if (dateTo) q = q.lte('expense_date', dateTo)
    const { data, error } = await q
    if (error) throw error
    const summary: Record<string, number> = {}
    for (const row of (data || [])) {
      summary[row.category] = (summary[row.category] || 0) + (row.amount || 0)
    }
    return summary
  },
}
