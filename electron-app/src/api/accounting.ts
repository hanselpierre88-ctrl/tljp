import { supabase } from '@/services/supabase'

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'

export interface ChartOfAccount {
  id: string
  code: string
  name: string
  type: AccountType
  category: string
  is_active: boolean
  created_at: string
}

export interface JournalLine {
  account_code: string
  account_name: string
  debit: number
  credit: number
  description: string
}

export interface JournalEntry {
  id: string
  entry_date: string
  entry_no: string
  description: string
  source_type: string
  source_id: string
  lines: JournalLine[]
  total_debit: number
  total_credit: number
  created_at: string
  updated_at: string
  updated_by: string
}

const COA_TABLE = 'chart_of_accounts'
const JE_TABLE = 'journal_entry'
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']

// ── Expense category → account code mapping ──────────────────
const EXPENSE_CATEGORY_MAP: Record<string, string> = {
  'Operasional': '6100',
  'Transport':   '6110',
  'ATK':         '6120',
  'Makan & Minum': '6130',
  'Utilitas':    '6140',
  'Maintenance': '6150',
  'Komunikasi':  '6160',
  'Lainnya':     '6200',
}

export const coaAPI = {
  async getAll() {
    const { data, error } = await supabase.from(COA_TABLE)
      .select('*').order('code', { ascending: true })
    if (error) throw error
    return (data || []) as ChartOfAccount[]
  },

  async create(payload: Omit<ChartOfAccount, 'id' | 'created_at'>) {
    const { data, error } = await supabase.from(COA_TABLE).insert([payload]).select().single()
    if (error) throw error
    return data as ChartOfAccount
  },

  async update(id: string, payload: Partial<ChartOfAccount>) {
    const { data, error } = await supabase.from(COA_TABLE).update(payload).eq('id', id).select().single()
    if (error) throw error
    return data as ChartOfAccount
  },

  async delete(id: string) {
    const { error } = await supabase.from(COA_TABLE).delete().eq('id', id)
    if (error) throw error
  },
}

export const journalAPI = {
  async getAll(page = 1, limit = 50, dateFrom?: string, dateTo?: string, sourceType?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(JE_TABLE).select('*', { count: 'exact' })
      .order('entry_date', { ascending: false }).order('created_at', { ascending: false })
    if (dateFrom) q = q.gte('entry_date', dateFrom)
    if (dateTo) q = q.lte('entry_date', dateTo)
    if (sourceType) q = q.eq('source_type', sourceType)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as JournalEntry[], total: count || 0 }
  },

  async search(query: string, page = 1, limit = 50, dateFrom?: string, dateTo?: string) {
    const from = (page - 1) * limit
    let q = supabase.from(JE_TABLE).select('*', { count: 'exact' })
      .or(`entry_no.ilike.%${query}%,description.ilike.%${query}%,source_id.ilike.%${query}%`)
      .order('entry_date', { ascending: false })
    if (dateFrom) q = q.gte('entry_date', dateFrom)
    if (dateTo) q = q.lte('entry_date', dateTo)
    const { data, error, count } = await q.range(from, from + limit - 1)
    if (error) throw error
    return { data: (data || []) as JournalEntry[], total: count || 0 }
  },

  async create(payload: Omit<JournalEntry, 'id' | 'created_at' | 'updated_at' | 'updated_by' | 'total_debit' | 'total_credit'> & { total_debit?: number; total_credit?: number }) {
    const total_debit = payload.lines.reduce((s, l) => s + (l.debit || 0), 0)
    const total_credit = payload.lines.reduce((s, l) => s + (l.credit || 0), 0)
    const { data, error } = await supabase.from(JE_TABLE)
      .insert([{ ...payload, total_debit, total_credit, updated_by: 'System' }]).select().single()
    if (error) throw error
    return data as JournalEntry
  },

  async update(id: string, payload: Partial<Omit<JournalEntry, 'id' | 'created_at' | 'updated_at' | 'updated_by'>>) {
    const total_debit = payload.lines?.reduce((s, l) => s + (l.debit || 0), 0)
    const total_credit = payload.lines?.reduce((s, l) => s + (l.credit || 0), 0)
    const { data, error } = await supabase.from(JE_TABLE)
      .update({ ...payload, total_debit, total_credit, updated_at: new Date().toISOString(), updated_by: 'System' })
      .eq('id', id).select().single()
    if (error) throw error
    return data as JournalEntry
  },

  async delete(id: string) {
    const { error } = await supabase.from(JE_TABLE).delete().eq('id', id)
    if (error) throw error
  },

  async generateEntryNo(): Promise<string> {
    const now = new Date()
    const yy = String(now.getFullYear()).slice(2)
    const roman = ROMAN[now.getMonth()]
    const pattern = `%/JE/TLJ/${roman}/${yy}`
    const { data } = await supabase.from(JE_TABLE).select('entry_no')
      .ilike('entry_no', pattern).order('entry_no', { ascending: false })
    let seq = 1
    if (data && data.length > 0) {
      const nums = data.map(r => parseInt(r.entry_no.split('/')[0]) || 0)
      seq = Math.max(...nums) + 1
    }
    return `${String(seq).padStart(4, '0')}/JE/TLJ/${roman}/${yy}`
  },

  /** Check if journal entry already exists for a source */
  async existsForSource(sourceType: string, sourceId: string): Promise<boolean> {
    const { count } = await supabase.from(JE_TABLE).select('id', { count: 'exact', head: true })
      .eq('source_type', sourceType).eq('source_id', sourceId)
    return (count || 0) > 0
  },

  /** Delete all journal entries for a source (for re-generation) */
  async deleteBySource(sourceType: string, sourceId: string) {
    const { error } = await supabase.from(JE_TABLE)
      .delete().eq('source_type', sourceType).eq('source_id', sourceId)
    if (error) throw error
  },

  // ── Auto-generate from Invoice ────────────────────────────
  async generateFromInvoice(inv: any): Promise<JournalEntry> {
    const entry_no = await this.generateEntryNo()
    const lines: JournalLine[] = [
      // Dr Piutang Usaha
      { account_code: '1200', account_name: 'Piutang Usaha', debit: inv.total, credit: 0, description: `Invoice ${inv.invoice_no} - ${inv.customer_name}` },
      // Cr Pendapatan
      { account_code: '4000', account_name: 'Pendapatan Penjualan', debit: 0, credit: inv.subtotal, description: `Invoice ${inv.invoice_no}` },
    ]
    if ((inv.tax || 0) > 0) {
      lines.push({ account_code: '2200', account_name: 'PPN Keluaran', debit: 0, credit: inv.tax, description: `PPN Invoice ${inv.invoice_no}` })
    }
    if ((inv.discount || 0) > 0) {
      lines[0].debit -= inv.discount
      lines.push({ account_code: '4000', account_name: 'Pendapatan Penjualan', debit: inv.discount, credit: 0, description: `Diskon Invoice ${inv.invoice_no}` })
    }
    return this.create({ entry_date: inv.invoice_date, entry_no, description: `Invoice ${inv.invoice_no} - ${inv.customer_name}`, source_type: 'invoice', source_id: inv.id, lines })
  },

  // ── Auto-generate from Invoice Payment ───────────────────
  async generateFromInvoicePayment(inv: any, payment: any): Promise<JournalEntry> {
    const entry_no = await this.generateEntryNo()
    const lines: JournalLine[] = [
      { account_code: '1100', account_name: 'Kas & Bank', debit: payment.amount, credit: 0, description: `Terima pembayaran ${inv.invoice_no} - ${inv.customer_name}` },
      { account_code: '1200', account_name: 'Piutang Usaha', debit: 0, credit: payment.amount, description: `Pelunasan ${inv.invoice_no}` },
    ]
    return this.create({ entry_date: payment.payment_date, entry_no, description: `Pembayaran Invoice ${inv.invoice_no} - ${inv.customer_name}`, source_type: 'invoice_payment', source_id: `${inv.id}_${payment.id}`, lines })
  },

  // ── Auto-generate from Supplier Payment ──────────────────
  async generateFromSupplierPayment(sp: any): Promise<JournalEntry> {
    const entry_no = await this.generateEntryNo()
    const subtotal = sp.total_amount - (sp.tax_amount || 0) + (sp.withholding_tax || 0)
    const lines: JournalLine[] = [
      { account_code: '2100', account_name: 'Hutang Usaha', debit: subtotal, credit: 0, description: `Bayar supplier ${sp.supplier}` },
    ]
    if ((sp.tax_amount || 0) > 0) {
      lines.push({ account_code: '1300', account_name: 'PPN Masukan', debit: sp.tax_amount, credit: 0, description: `PPN Masukan ${sp.payment_no}` })
    }
    if ((sp.withholding_tax || 0) > 0) {
      lines.push({ account_code: '2210', account_name: 'PPh 23 Terutang', debit: 0, credit: sp.withholding_tax, description: `PPh 23 ${sp.payment_no}` })
    }
    lines.push({ account_code: '1100', account_name: 'Kas & Bank', debit: 0, credit: sp.total_amount - (sp.withholding_tax || 0), description: `Kas keluar ${sp.payment_no}` })
    return this.create({ entry_date: sp.payment_date, entry_no, description: `Supplier Payment ${sp.payment_no} - ${sp.supplier}`, source_type: 'supplier_payment', source_id: sp.id, lines })
  },

  // ── Auto-generate from Expense ────────────────────────────
  async generateFromExpense(exp: any): Promise<JournalEntry> {
    const entry_no = await this.generateEntryNo()
    const accountCode = EXPENSE_CATEGORY_MAP[exp.category] || '6200'
    const accountName = exp.category ? `Beban ${exp.category}` : 'Beban Lain-lain'
    const lines: JournalLine[] = [
      { account_code: accountCode, account_name: accountName, debit: exp.amount, credit: 0, description: exp.description },
      { account_code: '1100', account_name: 'Kas & Bank', debit: 0, credit: exp.amount, description: `Kas keluar - ${exp.description}` },
    ]
    return this.create({ entry_date: exp.expense_date, entry_no, description: `Expense ${exp.expense_no} - ${exp.description}`, source_type: 'expense', source_id: exp.id, lines })
  },

  // ── Batch generate from all existing data ─────────────────
  async batchGenerate(invoices: any[], supplierPayments: any[], expenses: any[]): Promise<{ success: number; skipped: number; failed: number }> {
    let success = 0, skipped = 0, failed = 0

    for (const inv of invoices) {
      try {
        const exists = await this.existsForSource('invoice', inv.id)
        if (exists) { skipped++; continue }
        await this.generateFromInvoice(inv)
        // Also generate for each payment
        for (const p of (inv.payments || [])) {
          const pExists = await this.existsForSource('invoice_payment', `${inv.id}_${p.id}`)
          if (!pExists) await this.generateFromInvoicePayment(inv, p)
        }
        success++
      } catch { failed++ }
    }

    for (const sp of supplierPayments) {
      try {
        const exists = await this.existsForSource('supplier_payment', sp.id)
        if (exists) { skipped++; continue }
        await this.generateFromSupplierPayment(sp)
        success++
      } catch { failed++ }
    }

    for (const exp of expenses) {
      try {
        const exists = await this.existsForSource('expense', exp.id)
        if (exists) { skipped++; continue }
        await this.generateFromExpense(exp)
        success++
      } catch { failed++ }
    }

    return { success, skipped, failed }
  },

  // ── Ledger per account ────────────────────────────────────
  async getLedger(accountCode: string, dateFrom?: string, dateTo?: string) {
    let q = supabase.from(JE_TABLE).select('*').order('entry_date', { ascending: true })
    if (dateFrom) q = q.gte('entry_date', dateFrom)
    if (dateTo) q = q.lte('entry_date', dateTo)
    const { data, error } = await q
    if (error) throw error
    const entries = (data || []) as JournalEntry[]
    // Filter entries that have lines for this account
    const ledgerLines: Array<{ entry: JournalEntry; line: JournalLine; running_balance: number }> = []
    let balance = 0
    for (const entry of entries) {
      for (const line of entry.lines) {
        if (line.account_code === accountCode) {
          balance += (line.debit || 0) - (line.credit || 0)
          ledgerLines.push({ entry, line, running_balance: balance })
        }
      }
    }
    return ledgerLines
  },

  // ── Trial Balance ─────────────────────────────────────────
  async getTrialBalance(dateFrom?: string, dateTo?: string) {
    let q = supabase.from(JE_TABLE).select('*')
    if (dateFrom) q = q.gte('entry_date', dateFrom)
    if (dateTo) q = q.lte('entry_date', dateTo)
    const { data, error } = await q
    if (error) throw error
    const entries = (data || []) as JournalEntry[]
    const balances = new Map<string, { debit: number; credit: number }>()
    for (const entry of entries) {
      for (const line of entry.lines) {
        if (!balances.has(line.account_code)) balances.set(line.account_code, { debit: 0, credit: 0 })
        const b = balances.get(line.account_code)!
        b.debit += line.debit || 0
        b.credit += line.credit || 0
      }
    }
    return balances
  },
}
