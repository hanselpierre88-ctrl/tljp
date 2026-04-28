import { supabase } from '@/services/supabase'

export interface SJRecap {
  id: string
  sj_recap_no: string
  recap_date: string
  customer: string
  driver: string
  vehicle_no: string
  template_id: number
  items: Array<{ product_code: string; product_name: string; qty: number; unit: string; description: string; sj_no?: string; order_number?: string }>
  sj_list: string[]
  po_nos: string[]
  notes: string
  created_at: string
  updated_at: string
  updated_by: string
}

const TABLE = 'sj_recap'

export const sjRecapAPI = {
  async getAll(page = 1, limit = 20, dateFrom?: string, dateTo?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .order('recap_date', { ascending: false }).order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('recap_date', dateFrom)
    if (dateTo) q = q.lte('recap_date', dateTo)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as SJRecap[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 20) {
    const from = (page - 1) * limit
    const { data, error, count } = await supabase.from(TABLE).select('*', { count: 'exact' })
      .or(`sj_recap_no.ilike.%${query}%,customer.ilike.%${query}%`)
      .order('recap_date', { ascending: false })
      .range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as SJRecap[], total: count || 0 }
  },

  async create(payload: Omit<SJRecap, 'id' | 'created_at' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase.from(TABLE)
      .insert([{ ...payload, updated_by: 'System' }]).select().single()
    if (error) throw error
    return data as SJRecap
  },

  async update(id: string, payload: Partial<Omit<SJRecap, 'id' | 'created_at' | 'updated_at' | 'updated_by'>>) {
    const { data, error } = await supabase.from(TABLE)
      .update({ ...payload, updated_at: new Date().toISOString(), updated_by: 'System' })
      .eq('id', id).select().single()
    if (error) throw error
    return data as SJRecap
  },

  async delete(id: string) {
    const { error } = await supabase.from(TABLE).delete().eq('id', id)
    if (error) throw error
  },
}
