import { supabase } from '@/services/supabase'
import { activityLogAPI } from '@/api/auth'

export type InvoiceStatus = 'OPEN' | 'CLOSED'

export interface InvoiceItem {
  product_code: string
  product_name: string
  qty: number
  unit: string
  price: number
  total: number
  so_no?: string
  sj_no?: string
  description?: string
}

export interface InvoicePayment {
  id: string           // uuid generated client-side
  payment_date: string
  amount: number
  method: string       // Transfer, Cash, Giro, etc.
  reference: string    // no. referensi / keterangan
  proof_url: string    // URL file bukti di storage
  proof_name: string   // original filename
  notes: string
}

export interface Invoice {
  id: string
  invoice_no: string
  invoice_date: string
  due_date: string | null
  status: InvoiceStatus
  customer_name: string
  customer_address: string
  customer_npwp: string
  order_number: string
  sj_nos: string[]
  payment_terms: string
  top_days: number
  items: InvoiceItem[]
  subtotal: number
  discount: number
  tax: number
  other_charges: number
  total: number
  paid_amount: number
  payments: InvoicePayment[]
  paid_date: string | null
  notes: string
  created_at: string
  updated_at: string
  updated_by: string
}

const TABLE = 'invoice'
const BUCKET = 'purchase-docs'
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']

export const invoiceAPI = {
  async getAll(page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .order('invoice_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('invoice_date', dateFrom)
    if (dateTo) q = q.lte('invoice_date', dateTo)
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as Invoice[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 20, dateFrom?: string, dateTo?: string, status?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(TABLE).select('*', { count: 'exact' })
      .or(`invoice_no.ilike.%${query}%,customer_name.ilike.%${query}%,order_number.ilike.%${query}%,notes.ilike.%${query}%`)
      .order('invoice_date', { ascending: false })
    if (dateFrom) q = q.gte('invoice_date', dateFrom)
    if (dateTo) q = q.lte('invoice_date', dateTo)
    if (status) q = q.eq('status', status)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as Invoice[], total: count || 0 }
  },

  async getById(id: string) {
    const { data, error } = await supabase.from(TABLE).select('*').eq('id', id).single()
    if (error) throw error
    return data as Invoice
  },

  async create(payload: Omit<Invoice, 'id' | 'created_at' | 'updated_at' | 'updated_by'>) {
    const { data, error } = await supabase.from(TABLE)
      .insert([{ ...payload, payments: payload.payments || [], paid_amount: 0, updated_by: 'System' }])
      .select().single()
    if (error) throw error
    activityLogAPI.log('CREATE', 'invoice', `Created invoice ${(data as Invoice).invoice_no} for ${(data as Invoice).customer_name}`, (data as Invoice).id)
    return data as Invoice
  },

  async update(id: string, payload: Partial<Omit<Invoice, 'id' | 'created_at' | 'updated_at' | 'updated_by'>>) {
    const { data, error } = await supabase.from(TABLE)
      .update({ ...payload, updated_at: new Date().toISOString(), updated_by: 'System' })
      .eq('id', id).select().single()
    if (error) throw error
    activityLogAPI.log('UPDATE', 'invoice', `Updated invoice ${(data as Invoice).invoice_no}`, id)
    return data as Invoice
  },

  async delete(id: string) {
    const { error } = await supabase.from(TABLE).delete().eq('id', id)
    if (error) throw error
    activityLogAPI.log('DELETE', 'invoice', `Deleted invoice`, id)
  },

  async bulkDelete(ids: string[]) {
    const { error } = await supabase.from(TABLE).delete().in('id', ids)
    if (error) throw error
  },

  /** Upload payment proof file to storage, return public URL */
  async uploadPaymentProof(invoiceNo: string, file: File): Promise<{ url: string; name: string }> {
    const ext = file.name.split('.').pop() || 'bin'
    const path = `invoice-payments/${invoiceNo}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || 'application/octet-stream',
    })
    if (error) throw error
    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(path)
    return { url: urlData.publicUrl, name: file.name }
  },

  /** Add a payment record to an invoice, auto-close if fully paid */
  async recordPayment(invoice: Invoice, payment: Omit<InvoicePayment, 'id'>): Promise<Invoice> {
    const newPayment: InvoicePayment = {
      ...payment,
      id: crypto.randomUUID(),
    }
    const payments = [...(invoice.payments || []), newPayment]
    const paid_amount = payments.reduce((s, p) => s + p.amount, 0)
    const status: InvoiceStatus = paid_amount >= invoice.total ? 'CLOSED' : 'OPEN'
    const paid_date = status === 'CLOSED' ? (invoice.paid_date || new Date().toISOString().split('T')[0]) : invoice.paid_date
    return this.update(invoice.id, { payments, paid_amount, status, paid_date })
  },

  async generateInvoiceNo(): Promise<string> {
    const now = new Date()
    const yy = String(now.getFullYear()).slice(2)
    const roman = ROMAN[now.getMonth()]
    const pattern = `%/INV/TLJ/${roman}/${yy}`
    const { data } = await supabase.from(TABLE).select('invoice_no')
      .ilike('invoice_no', pattern).order('invoice_no', { ascending: false })
    let seq = 1
    if (data && data.length > 0) {
      const nums = data.map(r => parseInt(r.invoice_no.split('/')[0]) || 0)
      seq = Math.max(...nums) + 1
    }
    return `${String(seq).padStart(3, '0')}/INV/TLJ/${roman}/${yy}`
  },

  async exportAll(searchQuery?: string, dateFrom?: string, dateTo?: string, status?: string) {
    let all: Invoice[] = []
    let from = 0
    const pageSize = 1000
    while (true) {
      let q = supabase.from(TABLE).select('*').order('invoice_date', { ascending: false })
      if (searchQuery) q = q.or(`invoice_no.ilike.%${searchQuery}%,customer_name.ilike.%${searchQuery}%,order_number.ilike.%${searchQuery}%`)
      if (dateFrom) q = q.gte('invoice_date', dateFrom)
      if (dateTo) q = q.lte('invoice_date', dateTo)
      if (status) q = q.eq('status', status)
      const { data, error } = await q.range(from, from + pageSize - 1)
      if (error) throw error
      if (!data || data.length === 0) break
      all = all.concat(data as Invoice[])
      if (data.length < pageSize) break
      from += pageSize
    }
    return all
  },
}
