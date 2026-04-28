import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface BOMItem {
  kode: string
  material_code: string
  nama_material: string
  ratio: string
}

export interface ProductPackaging {
  id: string
  bom: BOMItem[] // Changed from BOMItem[] | null - always use empty array instead of null
  product_code: string
  product_name: string
  pad_code: string
  unit: string
  category: string
  customer_name: string
  price: number
  harga_beli: number
  updated_at: string
  updated_by: string
}

export const productPackagingAPI = {
  async getAll(page: number = 1, limit: number = 20) {
    // Server-side pagination - only fetch what's needed for current page
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('product_packaging')
      .select('*', { count: 'exact' })
      .order('bom', { ascending: false, nullsFirst: false }) // Products with BOM first
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    
    return {
      data: data as ProductPackaging[],
      total: count || 0,
    }
  },

  async getAllCodes() {
    // Fetch only product codes for duplicate checking (much faster)
    let allCodes: string[] = []
    let from = 0
    const pageSize = 1000
    
    while (true) {
      const { data, error } = await supabase
        .from('product_packaging')
        .select('product_code')
        .range(from, from + pageSize - 1)
      
      if (error) throw error
      if (!data || data.length === 0) break
      
      allCodes = allCodes.concat(data.map(p => p.product_code))
      
      if (data.length < pageSize) break
      from += pageSize
    }
    
    return allCodes
  },

  async exportAll(searchQuery?: string) {
    let all: ProductPackaging[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('product_packaging').select('*').order('updated_at', { ascending: false })
      if (searchQuery) q = q.or(`product_code.ilike.%${searchQuery}%,product_name.ilike.%${searchQuery}%,customer_name.ilike.%${searchQuery}%,category.ilike.%${searchQuery}%`)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as ProductPackaging[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },

  async search(query: string, page: number = 1, limit: number = 20) {
    // Server-side search with pagination
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('product_packaging')
      .select('*', { count: 'exact' })
      .or(`product_code.ilike.%${query}%,product_name.ilike.%${query}%,customer_name.ilike.%${query}%,category.ilike.%${query}%`)
      .order('bom', { ascending: false, nullsFirst: false }) // Products with BOM first
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    
    return {
      data: data as ProductPackaging[],
      total: count || 0,
    }
  },

  async getById(id: string) {
    const { data, error } = await supabase
      .from('product_packaging')
      .select('*')
      .eq('id', id)
      .single()
    
    if (error) throw error
    return data as ProductPackaging
  },

  async create(payload: Omit<ProductPackaging, 'id' | 'updated_at' | 'updated_by'>) {
    // Log payload for debugging
    console.log('Creating product with payload:', {
      product_code: payload.product_code,
      bom_count: payload.bom?.length || 0,
      bom_sample: payload.bom?.[0],
    })
    
    const { data, error } = await supabase
      .from('product_packaging')
      .insert([{
        ...payload,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      }])
      .select()
      .single()
    
    if (error) {
      console.error('Supabase error:', error)
      throw error
    }
    
    // Verify BOM was saved
    if (payload.bom && payload.bom.length > 0) {
      console.log('Product created with BOM:', {
        product_code: data.product_code,
        bom_saved: data.bom?.length || 0,
      })
    }
    
    activityLogAPI.log('CREATE', 'product', `Created Product ${(data as ProductPackaging).product_name}`, (data as ProductPackaging).id)
    return data as ProductPackaging
  },

  async update(id: string, payload: Partial<ProductPackaging>) {
    const { data, error } = await supabase
      .from('product_packaging')
      .update({
        ...payload,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      })
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    activityLogAPI.log('UPDATE', 'product', `Updated Product ${(data as ProductPackaging).product_name}`, id)
    return data as ProductPackaging
  },

  async delete(id: string) {
    const { error } = await supabase
      .from('product_packaging')
      .delete()
      .eq('id', id)
    
    if (error) throw error
    activityLogAPI.log('DELETE', 'product', `Deleted Product`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase
      .from('product_packaging')
      .delete()
      .in('id', ids)
    
    if (error) throw error
    return { deleted: ids.length }
  },
}
