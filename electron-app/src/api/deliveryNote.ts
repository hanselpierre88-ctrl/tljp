import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface DeliveryNote {
  id: string
  sj_no: string
  delivery_date: string
  order_number: string
  customer: string
  product_code: string
  product_name: string
  qty: number
  unit: string
  spk_no: string
  driver: string
  vehicle_no: string
  status: string
  signed_doc: boolean
  received_date: string | null
  notes: string
  description: string
  dn_items: Array<{ product_code: string; product_name: string; qty: number; unit: string; description: string }>
  signed_file_url: string
  signed_file_name: string  
  created_at: string
  updated_at: string
  updated_by: string
}

const TABLE = 'delivery_note'

export const deliveryNoteAPI = {
  async getAll(page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .order('delivery_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('delivery_date', dateFrom)
    if (dateTo) q = q.lte('delivery_date', dateTo)
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as DeliveryNote[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .or(`sj_no.ilike.%${query}%,order_number.ilike.%${query}%,customer.ilike.%${query}%,product_code.ilike.%${query}%,product_name.ilike.%${query}%,spk_no.ilike.%${query}%`)
      .order('delivery_date', { ascending: false })
    if (dateFrom) q = q.gte('delivery_date', dateFrom)
    if (dateTo) q = q.lte('delivery_date', dateTo)
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as DeliveryNote[], total: count || 0 }
  },

  async create(payload: Omit<DeliveryNote, 'id' | 'created_at' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase.from(TABLE)
      .insert([{ ...payload, updated_by: 'System' }]).select().single()
    if (error) throw error
    activityLogAPI.log('CREATE', 'delivery', `Created Delivery Note ${(data as DeliveryNote).sj_no}`, (data as DeliveryNote).id)
    return data as DeliveryNote
  },

  async update(id: string, payload: Partial<DeliveryNote>) {
    const { data, error } = await supabase.from(TABLE)
      .update({ ...payload, updated_at: new Date().toISOString(), updated_by: 'System' })
      .eq('id', id).select().single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'delivery', `Updated Delivery Note ${(data as DeliveryNote).sj_no}`, id)
    return data as DeliveryNote
  },

  async delete(id: string) {
    const { error } = await supabase.from(TABLE).delete().eq('id', id)
    if (error) throw error
    activityLogAPI.log('DELETE', 'delivery', `Deleted Delivery Note`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase.from(TABLE).delete().in('id', ids)
    if (error) throw error
  },

  async uploadSignedFile(sjNo: string, file: File): Promise<{ url: string; name: string }> {
    const path = `signed-sj/${sjNo}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const { error } = await supabase.storage.from('purchase-docs').upload(path, file, {
      cacheControl: '3600', upsert: false,
      contentType: file.type || 'application/octet-stream',
    })
    if (error) throw error
    const { data: urlData } = supabase.storage.from('purchase-docs').getPublicUrl(path)
    return { url: urlData.publicUrl, name: file.name }
  },

  async generateSJNo(): Promise<string> {
    const now = new Date()
    const yy = String(now.getFullYear()).slice(2)
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const dd = String(now.getDate()).padStart(2, '0')
    const prefix = `SJ-${yy}${mm}${dd}-`
    const { data } = await supabase.from(TABLE).select('sj_no')
      .ilike('sj_no', `${prefix}%`).order('sj_no', { ascending: false }).limit(1)
    let seq = 1
    if (data && data.length > 0) {
      const last = data[0].sj_no.split('-').pop() || '0'
      seq = (parseInt(last, 36) || 0) + 1
    }
    return `${prefix}${seq.toString(36).toUpperCase().padStart(5, '0')}`
  },

  async exportAll(searchQuery?: string, dateFrom?: string, dateTo?: string, status?: string) {
    let all: DeliveryNote[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from(TABLE).select('*').order('delivery_date', { ascending: false })
      if (searchQuery) q = q.or(`sj_no.ilike.%${searchQuery}%,order_number.ilike.%${searchQuery}%,customer.ilike.%${searchQuery}%,product_code.ilike.%${searchQuery}%`)
      if (dateFrom) q = q.gte('delivery_date', dateFrom)
      if (dateTo) q = q.lte('delivery_date', dateTo)
      if (status) q = q.eq('status', status)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as DeliveryNote[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
