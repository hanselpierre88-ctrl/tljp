import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export type SupplierPaymentStatus = 'OPEN' | 'CLOSED'

export interface PaymentPOItem {
  po_id: string
  po_number: string
  po_total: number
  paid_before: number   // paid_amount sebelum payment ini
  amount_paid: number   // jumlah yang dibayar di payment ini
  notes: string
}

export interface SupplierPayment {
  id: string
  payment_no: string
  payment_date: string
  supplier: string
  method: string
  total_amount: number
  tax_amount: number
  tax_invoice_no: string
  withholding_tax: number
  status: SupplierPaymentStatus
  proof_url: string
  proof_name: string
  po_items: PaymentPOItem[]
  notes: string
  created_at: string
  updated_at: string
  updated_by: string
}

const TABLE = 'supplier_payment'
const PO_TABLE = 'purchase_order'
const BUCKET = 'purchase-docs'
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']

export const supplierPaymentAPI = {
  async getAll(page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .order('payment_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('payment_date', dateFrom)
    if (dateTo) q = q.lte('payment_date', dateTo)
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as SupplierPayment[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .or(`payment_no.ilike.%${query}%,supplier.ilike.%${query}%,notes.ilike.%${query}%`)
      .order('payment_date', { ascending: false })
    if (dateFrom) q = q.gte('payment_date', dateFrom)
    if (dateTo) q = q.lte('payment_date', dateTo)
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as SupplierPayment[], total: count || 0 }
  },

  /** Load PO CLOSED yang belum lunas untuk supplier tertentu */
  async getUnpaidPOs(supplier: string) {
    const { data, error } = await supabase.from(PO_TABLE)
      .select('*')
      .eq('supplier', supplier)
      .eq('status', 'CLOSED')
      .neq('payment_status', 'PAID')
      .order('created_at', { ascending: true })
    if (error) throw error
    return (data || []) as any[]
  },

  async generatePaymentNo(): Promise<string> {
    const now = new Date()
    const yy = String(now.getFullYear()).slice(2)
    const roman = ROMAN[now.getMonth()]
    const pattern = `%/PAY/TLJ/${roman}/${yy}`
    const { data } = await supabase.from(TABLE).select('payment_no')
      .ilike('payment_no', pattern).order('payment_no', { ascending: false })
    let seq = 1
    if (data && data.length > 0) {
      const nums = data.map(r => parseInt(r.payment_no.split('/')[0]) || 0)
      seq = Math.max(...nums) + 1
    }
    return `${String(seq).padStart(3, '0')}/PAY/TLJ/${roman}/${yy}`
  },

  async uploadProof(paymentNo: string, file: File): Promise<{ url: string; name: string }> {
    const path = `supplier-payments/${paymentNo}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      cacheControl: '3600', upsert: false,
      contentType: file.type || 'application/octet-stream',
    })
    if (error) throw error
    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(path)
    return { url: urlData.publicUrl, name: file.name }
  },

  async create(
    payload: Omit<SupplierPayment, 'id' | 'created_at' | 'updated_at' | 'updated_by'>,
  ): Promise<SupplierPayment> {
    const { data, error } = await supabase.from(TABLE)
      .insert([{ ...payload, updated_by: 'System' }]).select().single()
    if (error) throw error

    // Update paid_amount & payment_status on each PO
    await this._applyPOUpdates(payload.po_items, 'add')

    activityLogAPI.log('CREATE', 'supplier-payment', `Created Supplier Payment ${(data as SupplierPayment).payment_no}`, (data as SupplierPayment).id)
    return data as SupplierPayment
  },

  async update(
    id: string,
    oldPoItems: PaymentPOItem[],
    payload: Partial<Omit<SupplierPayment, 'id' | 'created_at' | 'updated_at' | 'updated_by'>>,
  ): Promise<SupplierPayment> {
    // Rollback old PO updates first, then apply new ones
    await this._applyPOUpdates(oldPoItems, 'remove')
    if (payload.po_items) await this._applyPOUpdates(payload.po_items, 'add')

    const { data, error } = await supabase.from(TABLE)
      .update({ ...payload, updated_at: new Date().toISOString(), updated_by: 'System' })
      .eq('id', id).select().single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'supplier-payment', `Updated Supplier Payment ${(data as SupplierPayment).payment_no}`, id)
    return data as SupplierPayment
  },

  async delete(id: string, poItems: PaymentPOItem[]): Promise<void> {
    // Rollback PO paid amounts before deleting
    await this._applyPOUpdates(poItems, 'remove')
    const { error } = await supabase.from(TABLE).delete().eq('id', id)
    if (error) throw error
    activityLogAPI.log('DELETE', 'supplier-payment', `Deleted Supplier Payment`, id)
  },

  async bulkDelete(ids: string[]): Promise<void> {
    // Fetch all payments first to rollback PO amounts
    const { data } = await supabase.from(TABLE).select('*').in('id', ids)
    if (data) {
      for (const p of data as SupplierPayment[]) {
        await this._applyPOUpdates(p.po_items, 'remove')
      }
    }
    const { error } = await supabase.from(TABLE).delete().in('id', ids)
    if (error) throw error
  },

  /** Internal: add or remove payment amounts from PO paid_amount */
  async _applyPOUpdates(poItems: PaymentPOItem[], mode: 'add' | 'remove') {
    for (const item of poItems) {
      if (!item.po_id || item.amount_paid <= 0) continue
      const { data: po } = await supabase.from(PO_TABLE).select('total, paid_amount').eq('id', item.po_id).single()
      if (!po) continue
      const currentPaid = po.paid_amount || 0
      const newPaid = mode === 'add'
        ? currentPaid + item.amount_paid
        : Math.max(0, currentPaid - item.amount_paid)
      const poTotal = po.total || 0
      const paymentStatus = newPaid <= 0 ? 'UNPAID' : newPaid >= poTotal ? 'PAID' : 'PARTIAL'
      await supabase.from(PO_TABLE).update({ paid_amount: newPaid, payment_status: paymentStatus }).eq('id', item.po_id)
    }
  },

  async exportAll(searchQuery?: string, dateFrom?: string, dateTo?: string, status?: string) {
    let all: SupplierPayment[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from(TABLE).select('*').order('payment_date', { ascending: false })
      if (searchQuery) q = q.or(`payment_no.ilike.%${searchQuery}%,supplier.ilike.%${searchQuery}%`)
      if (dateFrom) q = q.gte('payment_date', dateFrom)
      if (dateTo) q = q.lte('payment_date', dateTo)
      if (status) q = q.eq('status', status)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as SupplierPayment[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
