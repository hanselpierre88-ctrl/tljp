import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export interface ProductionDaily {
  id: string
  spk_no: string
  product_code: string
  product_name: string
  target_qty: number
  unit: string
  production_date: string
  start_prod: string | null
  end_prod: string | null
  status: string
  shift_1: number
  shift_2: number
  shift_3: number
  wip_cutting: number
  wip_slitter: number
  wip_die_cut: number
  wip_central_rotary: number
  wip_long_way: number
  wip_sablon: number
  wip_stitching: number
  result_fg: number
  result_file_url: string | null
  notes: string
  created_at: string
  updated_at: string
  updated_by: string
}

const TABLE = 'production_daily'

export const productionDailyAPI = {
  async getAll(page = 1, limit = 20, dateFrom?: string, dateTo?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' }).order('production_date', { ascending: false }).order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('production_date', dateFrom)
    if (dateTo) q = q.lte('production_date', dateTo)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as ProductionDaily[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 20, dateFrom?: string, dateTo?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .or(`spk_no.ilike.%${query}%,product_code.ilike.%${query}%,product_name.ilike.%${query}%`)
      .order('production_date', { ascending: false })
    if (dateFrom) q = q.gte('production_date', dateFrom)
    if (dateTo) q = q.lte('production_date', dateTo)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as ProductionDaily[], total: count || 0 }
  },

  async create(payload: Omit<ProductionDaily, 'id' | 'created_at' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase.from(TABLE)
      .insert([{ ...payload, updated_by: 'System' }]).select().single()
    if (error) throw error
    activityLogAPI.log('CREATE', 'production', `Created Production Daily ${(data as ProductionDaily).id}`, (data as ProductionDaily).id)
    return data as ProductionDaily
  },

  async update(id: string, payload: Partial<ProductionDaily>) {
    const { data, error } = await supabase.from(TABLE)
      .update({ ...payload, updated_at: new Date().toISOString(), updated_by: 'System' })
      .eq('id', id).select().single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'production', `Updated Production Daily ${id}`, id)
    return data as ProductionDaily
  },

  async delete(id: string) {
    const { error } = await supabase.from(TABLE).delete().eq('id', id)
    if (error) throw error
    activityLogAPI.log('DELETE', 'production', `Deleted Production Daily`, id)
  },
}
