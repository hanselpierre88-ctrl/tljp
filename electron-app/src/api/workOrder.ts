import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface WorkOrder {
  id: string
  work_order_number: string
  order_number: string
  status: string
  customer_name: string
  product_code: string
  product_name: string
  pad_code: string
  quantity: number
  progress: number
  schedule_pr: string
  schedule_start: string | null
  schedule_end: string | null
  schedule_delivery: string | null
  pr_status: string
  notes: string
  created_at: string
  updated_at: string
  updated_by: string
}

export const workOrderAPI = {
  async getAll(page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    let q = supabase.from('work_order').select('*', { count: 'exact' }).order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('created_at', dateFrom)
    if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, to)
    if (error) throw error
    return { data: (data || []) as WorkOrder[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    let q = supabase.from('work_order').select('*', { count: 'exact' })
      .or(`work_order_number.ilike.%${query}%,customer_name.ilike.%${query}%,product_code.ilike.%${query}%,product_name.ilike.%${query}%,status.ilike.%${query}%`)
      .order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('created_at', dateFrom)
    if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, to)
    if (error) throw error
    return { data: (data || []) as WorkOrder[], total: count || 0 }
  },

  async getOrderNumbersInPPIC(): Promise<Set<string>> {
    let all: string[] = []
    let from = 0
    while (true) {
      const { data, error } = await supabase.from('work_order').select('order_number').range(from, from + 999)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data.map(r => r.order_number).filter(Boolean))
      if (data.length < 1000) break
      from += 1000
    }
    return new Set(all)
  },

  async generateWONumber(): Promise<string> {
    const now = new Date()
    const yy = String(now.getFullYear()).slice(2)
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const dd = String(now.getDate()).padStart(2, '0')
    const prefix = `SPK/${yy}${mm}${dd}/`
    const { data } = await supabase.from('work_order').select('work_order_number')
      .ilike('work_order_number', `${prefix}%`).order('work_order_number', { ascending: false }).limit(1)
    let seq = 1
    if (data && data.length > 0) {
      const last = data[0].work_order_number.split('/').pop() || '0'
      seq = (parseInt(last, 36) || 0) + 1
    }
    return `${prefix}${seq.toString(36).toUpperCase().padStart(5, '0')}`
  },

  async create(payload: Omit<WorkOrder, 'id' | 'created_at' | 'updated_at' | 'updated_by'>) {
    // Sanitize date fields: empty string → null
    const sanitized = { ...payload }
    const dateFields = ['schedule_pr', 'schedule_start', 'schedule_end', 'schedule_delivery'] as const
    for (const f of dateFields) {
      if ((sanitized as any)[f] === '') (sanitized as any)[f] = null
    }
    const { data, error } = await supabase.from('work_order')
      .insert([{ ...sanitized, updated_by: 'System' }]).select().single()
    if (error) throw error
    activityLogAPI.log('CREATE', 'ppic', `Created Work Order ${(data as WorkOrder).work_order_number}`, (data as WorkOrder).id)
    return data as WorkOrder
  },

  async update(id: string, payload: Partial<WorkOrder>) {
    // Auto-close: if all 3 schedules filled, regardless of pr_status
    const merged = { ...payload }
    if (merged.schedule_start && merged.schedule_end && merged.schedule_delivery) {
      merged.status = 'CLOSED'
    }
    const { data, error } = await supabase.from('work_order')
      .update({ ...merged, updated_by: 'System' }).eq('id', id).select().single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'ppic', `Updated Work Order ${(data as WorkOrder).work_order_number}`, id)
    return data as WorkOrder
  },

  async delete(id: string) {
    const { error } = await supabase.from('work_order').delete().eq('id', id)
    if (error) throw error
    activityLogAPI.log('DELETE', 'ppic', `Deleted Work Order`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase.from('work_order').delete().in('id', ids)
    if (error) throw error
  },

  async exportAll(searchQuery?: string, dateFrom?: string, dateTo?: string) {
    let all: WorkOrder[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('work_order').select('*').order('created_at', { ascending: false })
      if (searchQuery) q = q.or(`work_order_number.ilike.%${searchQuery}%,customer_name.ilike.%${searchQuery}%,product_code.ilike.%${searchQuery}%,product_name.ilike.%${searchQuery}%`)
      if (dateFrom) q = q.gte('created_at', dateFrom)
      if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as WorkOrder[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
