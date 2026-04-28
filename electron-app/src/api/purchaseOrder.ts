import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface PurchaseOrder {
  id: string
  po_number: string
  supplier: string
  order_number: string
  spk_no: string
  material_item: string
  material_id: string
  qty: number
  price: number
  total: number
  payment_terms: string
  top_days: number
  status: string
  receipt_date: string | null
  purchase_reason: string
  notes: string
  created_at: string
  updated_at: string
  updated_by: string
  sj_file_url?: string
  actual_qty?: number
  paid_amount?: number
  payment_status?: string
}

export const purchaseOrderAPI = {
  async getAll(page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    let q = supabase.from('purchase_order').select('*', { count: 'exact' }).order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('created_at', dateFrom)
    if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, to)
    if (error) throw error
    return { data: (data || []) as PurchaseOrder[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    let q = supabase.from('purchase_order').select('*', { count: 'exact' })
      .or(`po_number.ilike.%${query}%,supplier.ilike.%${query}%,order_number.ilike.%${query}%,spk_no.ilike.%${query}%,material_item.ilike.%${query}%,material_id.ilike.%${query}%`)
      .order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('created_at', dateFrom)
    if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, to)
    if (error) throw error
    return { data: (data || []) as PurchaseOrder[], total: count || 0 }
  },

  async create(payload: Omit<PurchaseOrder, 'id' | 'total' | 'created_at' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase.from('purchase_order')
      .insert([{ ...payload, updated_by: 'System' }]).select().single()
    if (error) throw error
    activityLogAPI.log('CREATE', 'purchasing', `Created PO ${(data as PurchaseOrder).po_number} - ${(data as PurchaseOrder).supplier}`, (data as PurchaseOrder).id)
    return data as PurchaseOrder
  },

  async update(id: string, payload: Partial<PurchaseOrder>) {
    const { data, error } = await supabase.from('purchase_order')
      .update({ ...payload, updated_by: 'System' }).eq('id', id).select().single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'purchasing', `Updated PO ${(data as PurchaseOrder).po_number}`, id)
    return data as PurchaseOrder
  },

  async delete(id: string) {
    const { error } = await supabase.from('purchase_order').delete().eq('id', id)
    if (error) throw error
    activityLogAPI.log('DELETE', 'purchasing', `Deleted PO`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase.from('purchase_order').delete().in('id', ids)
    if (error) throw error
  },

  async generatePONumber(): Promise<string> {
    const now = new Date()
    const yy = String(now.getFullYear()).slice(2)
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const dd = String(now.getDate()).padStart(2, '0')
    const prefix = `PO-${yy}${mm}${dd}-`
    const { data } = await supabase.from('purchase_order').select('po_number')
      .ilike('po_number', `${prefix}%`).order('po_number', { ascending: false }).limit(1)
    let seq = 1
    if (data && data.length > 0) {
      const last = data[0].po_number.split('-').pop() || '0'
      seq = (parseInt(last, 36) || 0) + 1
    }
    return `${prefix}${seq.toString(36).toUpperCase().padStart(5, '0')}`
  },

  async exportAll(searchQuery?: string, dateFrom?: string, dateTo?: string, status?: string) {
    let all: PurchaseOrder[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('purchase_order').select('*').order('created_at', { ascending: false })
      if (searchQuery) q = q.or(`po_number.ilike.%${searchQuery}%,supplier.ilike.%${searchQuery}%,material_item.ilike.%${searchQuery}%`)
      if (dateFrom) q = q.gte('created_at', dateFrom)
      if (dateTo) q = q.lte('created_at', dateTo + 'T23:59:59')
      if (status) q = q.eq('status', status)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as PurchaseOrder[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
