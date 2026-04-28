import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface Supplier {
  id: string
  supplier_code: string
  supplier_name: string
  tax_id: string
  address: string
  phone: string
  email: string
  updated_at: string
  updated_by: string
}

export const supplierAPI = {
  async getAll(page: number = 1, limit: number = 20) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('supplier')
      .select('*', { count: 'exact' })
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    console.log(`Loaded ${data?.length} suppliers from database`)
    return { data: (data || []) as Supplier[], total: count || 0 }
  },

  async search(query: string, page: number = 1, limit: number = 20) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('supplier')
      .select('*', { count: 'exact' })
      .or(`supplier_code.ilike.%${query}%,supplier_name.ilike.%${query}%,tax_id.ilike.%${query}%,phone.ilike.%${query}%`)
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    return { data: (data || []) as Supplier[], total: count || 0 }
  },

  async create(payload: Omit<Supplier, 'id' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase
      .from('supplier')
      .insert([{
        ...payload,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      }])
      .select()
      .single()
    
    if (error) throw error
    activityLogAPI.log('CREATE', 'supplier', `Created Supplier ${(data as Supplier).supplier_name}`, (data as Supplier).id)
    return data as Supplier
  },

  async update(id: string, payload: Partial<Supplier>) {
    const { data, error } = await supabase
      .from('supplier')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      })
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    activityLogAPI.log('UPDATE', 'supplier', `Updated Supplier ${(data as Supplier).supplier_name}`, id)
    return data as Supplier
  },

  async delete(id: string) {
    const { error } = await supabase
      .from('supplier')
      .delete()
      .eq('id', id)
    
    if (error) throw error
    activityLogAPI.log('DELETE', 'supplier', `Deleted Supplier`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error} = await supabase
      .from('supplier')
      .delete()
      .in('id', ids)
    
    if (error) throw error
    return { deleted: ids.length }
  },

  async exportAll(searchQuery?: string) {
    let all: Supplier[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('supplier').select('*').order('updated_at', { ascending: false })
      if (searchQuery) q = q.or(`supplier_code.ilike.%${searchQuery}%,supplier_name.ilike.%${searchQuery}%,tax_id.ilike.%${searchQuery}%,phone.ilike.%${searchQuery}%`)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as Supplier[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
