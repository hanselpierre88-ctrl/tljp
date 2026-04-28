import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export type ReturnType = 'CUSTOMER' | 'SUPPLIER'
export type ReturnStatus = 'OPEN' | 'CLOSED' | 'CANCELLED'

export interface ReturnItem {
  product_code: string
  product_name: string
  qty: number
  unit: string
  reason: string
}

export interface ReturnOrder {
  id: string
  return_no: string
  return_date: string
  return_type: ReturnType
  reference_no: string
  party_name: string
  reason: string
  status: ReturnStatus
  notes: string
  items: ReturnItem[]
  created_at: string
  updated_at: string
  updated_by: string
}

const TABLE = 'return_order'

export const returnAPI = {
  async getAll(page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string, type?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .order('return_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('return_date', dateFrom)
    if (dateTo) q = q.lte('return_date', dateTo)
    if (status) q = q.eq('status', status)
    if (type) q = q.eq('return_type', type)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as ReturnOrder[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string, type?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .or(`return_no.ilike.%${query}%,party_name.ilike.%${query}%,reference_no.ilike.%${query}%,reason.ilike.%${query}%`)
      .order('return_date', { ascending: false })
    if (dateFrom) q = q.gte('return_date', dateFrom)
    if (dateTo) q = q.lte('return_date', dateTo)
    if (status) q = q.eq('status', status)
    if (type) q = q.eq('return_type', type)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as ReturnOrder[], total: count || 0 }
  },

  async create(payload: Omit<ReturnOrder, 'id' | 'created_at' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase.from(TABLE)
      .insert([{ ...payload, updated_by: 'System' }]).select().single()
    if (error) throw error
    activityLogAPI.log('CREATE', 'return', `Created Return ${(data as ReturnOrder).return_no}`, (data as ReturnOrder).id)
    return data as ReturnOrder
  },

  async update(id: string, payload: Partial<Omit<ReturnOrder, 'id' | 'created_at' | 'updated_at' | 'updated_by'>>) {
    const { data, error } = await supabase.from(TABLE)
      .update({ ...payload, updated_at: new Date().toISOString(), updated_by: 'System' })
      .eq('id', id).select().single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'return', `Updated Return ${(data as ReturnOrder).return_no}`, id)
    return data as ReturnOrder
  },

  async delete(id: string) {
    const { error } = await supabase.from(TABLE).delete().eq('id', id)
    if (error) throw error
    activityLogAPI.log('DELETE', 'return', `Deleted Return`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase.from(TABLE).delete().in('id', ids)
    if (error) throw error
  },

  async generateReturnNo(type: ReturnType): Promise<string> {
    const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']
    const now = new Date()
    const yy = String(now.getFullYear()).slice(2)
    const roman = ROMAN[now.getMonth()]
    const prefix = type === 'CUSTOMER' ? 'RTN-C' : 'RTN-S'
    const pattern = `%/${prefix}/${roman}/${yy}`
    const { data } = await supabase.from(TABLE).select('return_no')
      .ilike('return_no', pattern).order('return_no', { ascending: false })
    let seq = 1
    if (data && data.length > 0) {
      const nums = data.map(r => parseInt(r.return_no.split('/')[0]) || 0)
      seq = Math.max(...nums) + 1
    }
    return `${String(seq).padStart(3, '0')}/${prefix}/${roman}/${yy}`
  },

  async exportAll(searchQuery?: string, dateFrom?: string, dateTo?: string, status?: string, type?: string) {
    let all: ReturnOrder[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from(TABLE).select('*').order('return_date', { ascending: false })
      if (searchQuery) q = q.or(`return_no.ilike.%${searchQuery}%,party_name.ilike.%${searchQuery}%,reference_no.ilike.%${searchQuery}%`)
      if (dateFrom) q = q.gte('return_date', dateFrom)
      if (dateTo) q = q.lte('return_date', dateTo)
      if (status) q = q.eq('status', status)
      if (type) q = q.eq('return_type', type)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as ReturnOrder[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
