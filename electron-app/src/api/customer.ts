import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface Customer {
  id: string
  customer_code: string
  customer_name: string
  tax_id: string
  address: string
  phone: string
  email: string
  updated_at: string
  updated_by: string
}

export const customerAPI = {
  async getAll(page: number = 1, limit: number = 20) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('customer')
      .select('*', { count: 'exact' })
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    console.log(`Loaded ${data?.length} customers from database`)
    return { data: (data || []) as Customer[], total: count || 0 }
  },

  async search(query: string, page: number = 1, limit: number = 20) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('customer')
      .select('*', { count: 'exact' })
      .or(`customer_code.ilike.%${query}%,customer_name.ilike.%${query}%,tax_id.ilike.%${query}%,phone.ilike.%${query}%`)
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    return { data: (data || []) as Customer[], total: count || 0 }
  },

  async create(payload: Omit<Customer, 'id' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase
      .from('customer')
      .insert([{
        ...payload,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      }])
      .select()
      .single()
    
    if (error) throw error
    activityLogAPI.log('CREATE', 'customer', `Created Customer ${(data as Customer).customer_name}`, (data as Customer).id)
    return data as Customer
  },

  async update(id: string, payload: Partial<Customer>) {
    const { data, error } = await supabase
      .from('customer')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      })
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    activityLogAPI.log('UPDATE', 'customer', `Updated Customer ${(data as Customer).customer_name}`, id)
    return data as Customer
  },

  async delete(id: string) {
    const { error } = await supabase
      .from('customer')
      .delete()
      .eq('id', id)
    
    if (error) throw error
    activityLogAPI.log('DELETE', 'customer', `Deleted Customer`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase
      .from('customer')
      .delete()
      .in('id', ids)
    
    if (error) throw error
    return { deleted: ids.length }
  },

  async exportAll(searchQuery?: string) {
    let all: Customer[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('customer').select('*').order('updated_at', { ascending: false })
      if (searchQuery) q = q.or(`customer_code.ilike.%${searchQuery}%,customer_name.ilike.%${searchQuery}%,tax_id.ilike.%${searchQuery}%,phone.ilike.%${searchQuery}%`)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as Customer[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
