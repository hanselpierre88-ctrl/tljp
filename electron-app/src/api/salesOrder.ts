import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface SalesOrder {
  id: string
  order_number: string
  status: 'OPEN' | 'CLOSED'
  ppic_status: string
  customer_name: string
  product_code: string
  product_name: string
  pad_code: string
  quantity: number
  remaining: number
  unit: string
  price: number
  total: number
  payment_terms: string
  notes: string
  order_date: string
  created_at: string
  updated_at: string
  updated_by: string
}

export const salesOrderAPI = {
  async getAll(page: number = 1, limit: number = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    let query = supabase
      .from('sales_order')
      .select('*', { count: 'exact' })
      .order('order_date', { ascending: false })

    if (dateFrom) query = query.gte('order_date', dateFrom)
    if (dateTo) query = query.lte('order_date', dateTo)
    if (status) query = query.eq('status', status)

    const { data, error, count } = await query.range(from, to)

    if (error) throw error
    return { data: (data || []) as SalesOrder[], total: count || 0 }
  },

  async search(query: string, page: number = 1, limit: number = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    const to = from + limit - 1

    let q = supabase
      .from('sales_order')
      .select('*', { count: 'exact' })
      .or(`order_number.ilike.%${query}%,customer_name.ilike.%${query}%,product_code.ilike.%${query}%,product_name.ilike.%${query}%,status.ilike.%${query}%`)
      .order('order_date', { ascending: false })

    if (dateFrom) q = q.gte('order_date', dateFrom)
    if (dateTo) q = q.lte('order_date', dateTo)
    if (status) q = q.eq('status', status)

    const { data, error, count } = await q.range(from, to)

    if (error) throw error
    return { data: (data || []) as SalesOrder[], total: count || 0 }
  },

  async create(payload: Omit<SalesOrder, 'id' | 'total' | 'created_at' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase
      .from('sales_order')
      .insert([{ ...payload, updated_by: 'System' }])
      .select()
      .single()
    if (error) throw error
    activityLogAPI.log('CREATE', 'sales', `Created SO ${(data as SalesOrder).order_number} - ${(data as SalesOrder).customer_name}`, (data as SalesOrder).id)
    return data as SalesOrder
  },

  async update(id: string, payload: Partial<SalesOrder>) {
    const { data, error } = await supabase
      .from('sales_order')
      .update({ ...payload, updated_by: 'System' })
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'sales', `Updated SO ${(data as SalesOrder).order_number}`, id)
    return data as SalesOrder
  },

  async confirm(id: string) {
    const { data, error } = await supabase
      .from('sales_order')
      .update({ status: 'CONFIRMED', updated_by: 'System' })
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    return data as SalesOrder
  },

  async delete(id: string) {
    const { error } = await supabase
      .from('sales_order')
      .delete()
      .eq('id', id)

    if (error) throw error
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase
      .from('sales_order')
      .delete()
      .in('id', ids)

    if (error) throw error
  },

  async exportAll(searchQuery?: string, dateFrom?: string, dateTo?: string) {
    let all: SalesOrder[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('sales_order').select('*').order('order_date', { ascending: false })
      if (searchQuery) q = q.or(`order_number.ilike.%${searchQuery}%,customer_name.ilike.%${searchQuery}%,product_code.ilike.%${searchQuery}%,product_name.ilike.%${searchQuery}%,status.ilike.%${searchQuery}%`)
      if (dateFrom) q = q.gte('order_date', dateFrom)
      if (dateTo) q = q.lte('order_date', dateTo)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as SalesOrder[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
