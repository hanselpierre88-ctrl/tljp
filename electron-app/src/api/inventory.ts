import { supabase } from '@/services/supabase'

export interface InventoryMaterial {
  id: string
  material_code: string
  material_name: string
  supplier_name: string
  description: string
  category: string
  unit: string
  price: number
  stock_p1: number
  stock_p2: number
  receive_po_grn: number
  outgoing_production: number
  warning_stock: number
  return_stock: number
  total_stock?: number
  updated_at: string
  updated_by: string
}

export interface InventoryProduct {
  id: string
  product_code: string
  product_name: string
  customer_name: string
  description: string
  category: string
  unit: string
  price: number
  stock_p1: number
  stock_p2: number
  receive_po_grn: number
  outgoing_production: number
  warning_stock: number
  return_stock: number
  total_stock?: number
  updated_at: string
  updated_by: string
}

export const inventoryAPI = {
  // Material Inventory
  async getMaterialInventory(page: number = 1, limit: number = 20) {
    // Server-side pagination - only fetch what's needed for current page
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('inventory_material')
      .select('*', { count: 'exact' })
      .order('total_stock', { ascending: false }) // Sort by total stock descending
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    
    return {
      data: (data || []) as InventoryMaterial[],
      total: count || 0,
    }
  },

  async searchMaterialInventory(query: string, page: number = 1, limit: number = 20) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('inventory_material')
      .select('*', { count: 'exact' })
      .or(`material_code.ilike.%${query}%,material_name.ilike.%${query}%,supplier_name.ilike.%${query}%`)
      .order('total_stock', { ascending: false })
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    return {
      data: (data || []) as InventoryMaterial[],
      total: count || 0,
    }
  },

  async createMaterialInventory(inventory: Omit<InventoryMaterial, 'id' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase
      .from('inventory_material')
      .insert([inventory])
      .select()
      .single()
    
    if (error) throw error
    return data as InventoryMaterial
  },

  async updateMaterialInventory(id: string, inventory: Partial<InventoryMaterial>) {
    const { data, error } = await supabase
      .from('inventory_material')
      .update(inventory)
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    return data as InventoryMaterial
  },

  async deleteMaterialInventory(id: string) {
    const { error } = await supabase
      .from('inventory_material')
      .delete()
      .eq('id', id)
    
    if (error) throw error
  },

  async bulkDeleteMaterialInventory(ids: string[]) {
    const { error } = await supabase
      .from('inventory_material')
      .delete()
      .in('id', ids)
    
    if (error) throw error
  },

  // Product Inventory
  async getProductInventory(page: number = 1, limit: number = 20) {
    // Server-side pagination - only fetch what's needed for current page
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('inventory_product')
      .select('*', { count: 'exact' })
      .order('total_stock', { ascending: false }) // Sort by total stock descending
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    
    return {
      data: (data || []) as InventoryProduct[],
      total: count || 0,
    }
  },

  async searchProductInventory(query: string, page: number = 1, limit: number = 20) {
    const from = (page - 1) * limit
    const to = from + limit - 1
    
    const { data, error, count } = await supabase
      .from('inventory_product')
      .select('*', { count: 'exact' })
      .or(`product_code.ilike.%${query}%,product_name.ilike.%${query}%,customer_name.ilike.%${query}%`)
      .order('total_stock', { ascending: false })
      .order('updated_at', { ascending: false })
      .range(from, to)
    
    if (error) throw error
    return {
      data: (data || []) as InventoryProduct[],
      total: count || 0,
    }
  },

  async createProductInventory(inventory: Omit<InventoryProduct, 'id' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase
      .from('inventory_product')
      .insert([inventory])
      .select()
      .single()
    
    if (error) throw error
    return data as InventoryProduct
  },

  async updateProductInventory(id: string, inventory: Partial<InventoryProduct>) {
    const { data, error } = await supabase
      .from('inventory_product')
      .update(inventory)
      .eq('id', id)
      .select()
      .single()
    
    if (error) throw error
    return data as InventoryProduct
  },

  async deleteProductInventory(id: string) {
    const { error } = await supabase
      .from('inventory_product')
      .delete()
      .eq('id', id)
    
    if (error) throw error
  },

  async bulkDeleteProductInventory(ids: string[]) {
    const { error } = await supabase
      .from('inventory_product')
      .delete()
      .in('id', ids)
    
    if (error) throw error
  },

  async exportAllMaterial(searchQuery?: string) {
    let all: InventoryMaterial[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('inventory_material').select('*').order('total_stock', { ascending: false })
      if (searchQuery) q = q.or(`material_code.ilike.%${searchQuery}%,material_name.ilike.%${searchQuery}%,supplier_name.ilike.%${searchQuery}%`)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as InventoryMaterial[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },

  async exportAllProduct(searchQuery?: string) {
    let all: InventoryProduct[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from('inventory_product').select('*').order('total_stock', { ascending: false })
      if (searchQuery) q = q.or(`product_code.ilike.%${searchQuery}%,product_name.ilike.%${searchQuery}%,customer_name.ilike.%${searchQuery}%`)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as InventoryProduct[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
