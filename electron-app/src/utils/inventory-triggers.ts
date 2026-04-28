import { supabase } from '@/services/supabase'

/**
 * Trigger: PPIC Send PR → tambah outgoing_production ke inventory_product
 * Index key: product_code
 */
export async function triggerProductOutgoing(
  product_code: string,
  product_name: string,
  customer_name: string,
  qty: number
) {
  if (!product_code || !qty) return

  const { data: existing } = await supabase
    .from('inventory_product')
    .select('id, outgoing_production')
    .eq('product_code', product_code)
    .maybeSingle()

  if (existing) {
    await supabase
      .from('inventory_product')
      .update({
        outgoing_production: (existing.outgoing_production || 0) + qty,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      })
      .eq('id', existing.id)
  } else {
    await supabase
      .from('inventory_product')
      .insert([{
        product_code,
        product_name: product_name || product_code,
        customer_name: customer_name || '',
        description: '',
        category: '',
        unit: 'PCS',
        price: 0,
        stock_p1: 0,
        stock_p2: 0,
        receive_po_grn: 0,
        outgoing_production: qty,
        warning_stock: 0,
        return_stock: 0,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      }])
  }
}

/**
 * Trigger: Purchasing GRN actual_qty → tambah receive_po_grn ke inventory_material
 * Index key: material_code
 */
export async function triggerMaterialReceive(
  material_code: string,
  material_name: string,
  supplier_name: string,
  actual_qty: number
) {
  if (!material_code || !actual_qty) return

  const { data: existing } = await supabase
    .from('inventory_material')
    .select('id, receive_po_grn')
    .eq('material_code', material_code)
    .maybeSingle()

  if (existing) {
    await supabase
      .from('inventory_material')
      .update({
        receive_po_grn: (existing.receive_po_grn || 0) + actual_qty,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      })
      .eq('id', existing.id)
  } else {
    // Lookup material detail for full data
    const { data: mat } = await supabase
      .from('material')
      .select('*')
      .eq('material_code', material_code)
      .maybeSingle()

    await supabase
      .from('inventory_material')
      .insert([{
        material_code,
        material_name: mat?.material_name || material_name || material_code,
        supplier_name: mat?.supplier_name || supplier_name || '',
        description: '',
        category: mat?.category || '',
        unit: mat?.unit || 'PCS',
        price: mat?.price || 0,
        stock_p1: 0,
        stock_p2: 0,
        receive_po_grn: actual_qty,
        outgoing_production: 0,
        warning_stock: 0,
        return_stock: 0,
        updated_at: new Date().toISOString(),
        updated_by: 'System',
      }])
  }
}
