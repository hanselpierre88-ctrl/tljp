import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface Material {
  id: string
  material_code: string
  material_name: string
  unit: string
  category: string
  supplier_name: string
  price: number
  updated_at: string
  updated_by: string
}

export const materialAPI = {
  async getAll(page: number = 1, limit: number = 20) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('material')
      .select('*', { count: 'exact' })
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    console.log(`Loaded ${data?.length} materials from database`)
    return { data: (data || []) as Material[], total: count || 0 }
  },

  async search(query: string, page: number = 1, limit: number = 20) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('material')
      .select('*', { count: 'exact' })
      .or(`material_code.ilike.%${query}%,material_name.ilike.%${query}%,supplier_name.ilike.%${query}%,category.ilike.%${query}%`)
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    return { data: (data || []) as Material[], total: count || 0 }
  },

  async getAllForImport() {
    // Used only for import/BOM linking - fetches all codes
    let all: Material[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      const { data, error } = await supabase
        .from('material')
        .select('*')
        .range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as Material[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },

  async exportAll(searchQuery?: string) {
    let all: Material[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('material').select('*').order('updated_at', { ascending: false })
      if (searchQuery) q = q.or(`material_code.ilike.%${searchQuery}%,material_name.ilike.%${searchQuery}%,supplier_name.ilike.%${searchQuery}%,category.ilike.%${searchQuery}%`)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as Material[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },

  async getById(id: string) {
    const { data, error } = await supabase
      .from('material')
      .select('*')
      .eq('id', id)
      .single()
    
    if (error) throw error
    return data as Material
  },

  async create(payload: Omit<Material, 'id' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase
      .from('material')
      .insert([{
        ...payload,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      }])
      .select()
      .single()
    
    if (error) throw error
    activityLogAPI.log('CREATE', 'material', `Created Material ${(data as Material).material_name}`, (data as Material).id)
    return data as Material
  },

  async update(id: string, payload: Partial<Material>) {
    const { data, error } = await supabase
      .from('material')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      })
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    activityLogAPI.log('UPDATE', 'material', `Updated Material ${(data as Material).material_name}`, id)
    return data as Material
  },

  async delete(id: string) {
    const { error } = await supabase
      .from('material')
      .delete()
      .eq('id', id)
    
    if (error) throw error
    activityLogAPI.log('DELETE', 'material', `Deleted Material`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase
      .from('material')
      .delete()
      .in('id', ids)
    
    if (error) throw error
    return { deleted: ids.length }
  },
}
