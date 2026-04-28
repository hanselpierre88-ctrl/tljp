import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface QuotationItem {
  no: number
  description: string
  qty: number
  uom: string
  unitPrice: number
  amount: number
  note?: string
}

export interface Quotation {
  id: string
  quotation_number: string
  quote_date: string
  customer_name: string
  customer_address: string
  attn_to: string
  contact: string
  payment_terms: string
  matched_so: string
  items: QuotationItem[]
  discount_percent: number
  tax_percent: number
  remarks: string[]
  notes: string
  created_at: string
  updated_at: string
  updated_by: string
}

export const quotationAPI = {
  async getAll(page: number = 1, limit: number = 20, dateFrom?: string, dateTo?: string) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    let q = supabase.from('quotation').select('*', { count: 'exact' }).order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('created_at', dateFrom)
    if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
    const { data, error, count } = await q.range(from, to)
    if (error) throw error
    return { data: (data || []) as Quotation[], total: count || 0 }
  },

  async search(query: string, page: number = 1, limit: number = 20, dateFrom?: string, dateTo?: string) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    let q = supabase.from('quotation').select('*', { count: 'exact' })
      .or(`quotation_number.ilike.%${query}%,customer_name.ilike.%${query}%,matched_so.ilike.%${query}%`)
      .order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('created_at', dateFrom)
    if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
    const { data, error, count } = await q.range(from, to)
    if (error) throw error
    return { data: (data || []) as Quotation[], total: count || 0 }
  },

  async create(payload: Omit<Quotation, 'id' | 'created_at' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase
      .from('quotation')
      .insert([{ ...payload, updated_by: 'System' }])
      .select()
      .single()
    if (error) throw error
    activityLogAPI.log('CREATE', 'quotation', `Created Quotation ${(data as Quotation).quotation_number}`, (data as Quotation).id)
    return data as Quotation
  },

  async update(id: string, payload: Partial<Quotation>) {
    const { data, error } = await supabase
      .from('quotation')
      .update({ ...payload, updated_by: 'System' })
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'quotation', `Updated Quotation ${(data as Quotation).quotation_number}`, id)
    return data as Quotation
  },

  async delete(id: string) {
    const { error } = await supabase.from('quotation').delete().eq('id', id)
    if (error) throw error
    activityLogAPI.log('DELETE', 'quotation', `Deleted Quotation`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase.from('quotation').delete().in('id', ids)
    if (error) throw error
  },

  async generateNumber(): Promise<string> {
    const now = new Date()
    const yyyy = now.getFullYear()
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const prefix = `QUO/${yyyy}/${mm}/`

    const { data } = await supabase
      .from('quotation')
      .select('quotation_number')
      .ilike('quotation_number', `${prefix}%`)
      .order('quotation_number', { ascending: false })
      .limit(1)

    let seq = 1
    if (data && data.length > 0) {
      const last = data[0].quotation_number
      const parts = last.split('/')
      const lastSeq = parseInt(parts[parts.length - 1]) || 0
      seq = lastSeq + 1
    }
    return `${prefix}${String(seq).padStart(3, '0')}`
  },

  async exportAll(searchQuery?: string, dateFrom?: string, dateTo?: string) {
    let all: Quotation[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('quotation').select('*').order('created_at', { ascending: false })
      if (searchQuery) q = q.or(`quotation_number.ilike.%${searchQuery}%,customer_name.ilike.%${searchQuery}%,matched_so.ilike.%${searchQuery}%`)
      if (dateFrom) q = q.gte('created_at', dateFrom)
      if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as Quotation[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
