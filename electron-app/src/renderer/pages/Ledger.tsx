import { useState, useEffect, useRef } from 'react'
import { coaAPI, journalAPI, ChartOfAccount, JournalEntry, JournalLine, AccountType } from '@/api/accounting'
import { invoiceAPI } from '@/api/invoice'
import { supplierPaymentAPI } from '@/api/supplierPayment'
import { expensesAPI } from '@/api/expenses'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download, MoreVertical } from 'lucide-react'
import * as XLSX from 'xlsx'

type ActiveTab = 'journal' | 'coa' | 'ledger' | 'trial_balance'
type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'

const TYPE_COLORS: Record<AccountType, string> = {
  ASSET:     'bg-blue-100 text-blue-700',
  LIABILITY: 'bg-red-100 text-red-700',
  EQUITY:    'bg-purple-100 text-purple-700',
  REVENUE:   'bg-green-100 text-green-700',
  EXPENSE:   'bg-orange-100 text-orange-700',
}

const SOURCE_LABELS: Record<string, string> = {
  invoice: '🧾 Invoice',
  invoice_payment: '💰 Inv Payment',
  supplier_payment: '🏭 Sup Payment',
  expense: '💸 Expense',
  manual: '✏️ Manual',
}

export const LedgerPage = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('journal')
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)

  // CoA state
  const [coa, setCoa] = useState<ChartOfAccount[]>([])
  const [coaDialogOpen, setCoaDialogOpen] = useState(false)
  const [editingCoa, setEditingCoa] = useState<ChartOfAccount | null>(null)
  const [coaForm, setCoaForm] = useState({ code: '', name: '', type: 'ASSET' as AccountType, category: '' })

  // Journal state
  const [journals, setJournals] = useState<JournalEntry[]>([])
  const [journalTotal, setJournalTotal] = useState(0)
  const [journalPage, setJournalPage] = useState(1)
  const [journalSearch, setJournalSearch] = useState('')
  const [journalLoading, setJournalLoading] = useState(false)
  const [sourceFilter, setSourceFilter] = useState('all')
  const [jeDialogOpen, setJeDialogOpen] = useState(false)
  const [editingJE, setEditingJE] = useState<JournalEntry | null>(null)
  const [jeForm, setJeForm] = useState<{ entry_date: string; description: string; lines: JournalLine[] }>({
    entry_date: new Date().toISOString().split('T')[0], description: '', lines: [
      { account_code: '', account_name: '', debit: 0, credit: 0, description: '' },
      { account_code: '', account_name: '', debit: 0, credit: 0, description: '' },
    ]
  })
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const actionRef = useRef<HTMLDivElement>(null)

  // Ledger state
  const [selectedAccount, setSelectedAccount] = useState('')
  const [ledgerData, setLedgerData] = useState<any[]>([])
  const [ledgerLoading, setLedgerLoading] = useState(false)

  // Trial balance state
  const [trialBalance, setTrialBalance] = useState<Map<string, { debit: number; credit: number }>>(new Map())
  const [tbLoading, setTbLoading] = useState(false)

  // Batch generate state
  const [isBatchGenerating, setIsBatchGenerating] = useState(false)

  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('this_month')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const journalRowsPerPage = 50

  const getRange = () => {
    const now = new Date(); const y = now.getFullYear(); const m = now.getMonth()
    if (dateFilter === 'this_month') {
      const lastDay = new Date(y, m + 1, 0).getDate()
      return { from: `${y}-${String(m+1).padStart(2,'0')}-01`, to: `${y}-${String(m+1).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}` }
    }
    if (dateFilter === 'last_month') {
      const lmy = m === 0 ? y-1 : y; const lm = m === 0 ? 12 : m
      const lastDay = new Date(lmy, lm, 0).getDate()
      return { from: `${lmy}-${String(lm).padStart(2,'0')}-01`, to: `${lmy}-${String(lm).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}` }
    }
    if (dateFilter === 'custom' && dateFrom && dateTo) return { from: dateFrom, to: dateTo }
    return {}
  }

  useEffect(() => { 
    coaAPI.getAll().then(data => {
      console.log('[Ledger] CoA loaded:', data.length, 'items')
      setCoa(data)
    }).catch(err => {
      console.error('[Ledger] CoA load failed:', err)
    })
  }, [])
  useEffect(() => { if (activeTab === 'journal') loadJournals() }, [activeTab, journalPage, journalSearch, dateFilter, dateFrom, dateTo, sourceFilter])
  useEffect(() => { if (activeTab === 'trial_balance') loadTrialBalance() }, [activeTab, dateFilter, dateFrom, dateTo])
  useEffect(() => {
    const handler = (e: MouseEvent) => { if (actionRef.current && !actionRef.current.contains(e.target as Node)) setOpenActionId(null) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const loadJournals = async () => {
    try {
      setJournalLoading(true)
      const { from, to } = getRange()
      const result = journalSearch.trim()
        ? await journalAPI.search(journalSearch, journalPage, journalRowsPerPage, from, to)
        : await journalAPI.getAll(journalPage, journalRowsPerPage, from, to, sourceFilter !== 'all' ? sourceFilter : undefined)
      setJournals(result.data); setJournalTotal(result.total)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setJournalLoading(false) }
  }

  const loadLedger = async () => {
    if (!selectedAccount) return
    setLedgerLoading(true)
    try {
      const { from, to } = getRange()
      const data = await journalAPI.getLedger(selectedAccount, from, to)
      setLedgerData(data)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setLedgerLoading(false) }
  }

  const loadTrialBalance = async () => {
    setTbLoading(true)
    try {
      const { from, to } = getRange()
      const data = await journalAPI.getTrialBalance(from, to)
      setTrialBalance(data)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setTbLoading(false) }
  }

  const handleBatchGenerate = async () => {
    if (!window.confirm('Generate jurnal dari semua data Invoice, Supplier Payment, dan Expenses? Data yang sudah ada akan di-skip.')) return
    setIsBatchGenerating(true)
    setToast({ message: 'Generating journal entries...', type: 'info' })
    try {
      const [invoices, payments, expenses] = await Promise.all([
        invoiceAPI.exportAll(),
        supplierPaymentAPI.exportAll(),
        expensesAPI.exportAll(),
      ])
      const result = await journalAPI.batchGenerate(invoices, payments, expenses)
      loadJournals()
      setToast({ message: `Done: ${result.success} generated, ${result.skipped} skipped, ${result.failed} failed`, type: result.failed > 0 ? 'error' : 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsBatchGenerating(false) }
  }

  const handleOpenJE = async (je?: JournalEntry) => {
    if (je) {
      setEditingJE(je)
      setJeForm({ entry_date: je.entry_date, description: je.description, lines: [...je.lines] })
    } else {
      setEditingJE(null)
      setJeForm({ entry_date: new Date().toISOString().split('T')[0], description: '', lines: [
        { account_code: '', account_name: '', debit: 0, credit: 0, description: '' },
        { account_code: '', account_name: '', debit: 0, credit: 0, description: '' },
      ]})
    }
    setJeDialogOpen(true)
  }

  const handleSaveJE = async () => {
    const totalDebit = jeForm.lines.reduce((s, l) => s + (l.debit || 0), 0)
    const totalCredit = jeForm.lines.reduce((s, l) => s + (l.credit || 0), 0)
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      setToast({ message: `Jurnal tidak balance: Debit ${fmtRp(totalDebit)} ≠ Kredit ${fmtRp(totalCredit)}`, type: 'error' }); return
    }
    try {
      if (editingJE) {
        await journalAPI.update(editingJE.id, { entry_date: jeForm.entry_date, description: jeForm.description, lines: jeForm.lines })
      } else {
        const entry_no = await journalAPI.generateEntryNo()
        await journalAPI.create({ entry_date: jeForm.entry_date, entry_no, description: jeForm.description, source_type: 'manual', source_id: '', lines: jeForm.lines, total_debit: totalDebit, total_credit: totalCredit })
      }
      setJeDialogOpen(false); loadJournals()
      setToast({ message: 'Saved', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleDeleteJE = async (id: string) => {
    if (!window.confirm('Delete journal entry?')) return
    try { await journalAPI.delete(id); loadJournals(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleSaveCoa = async () => {
    try {
      if (editingCoa) await coaAPI.update(editingCoa.id, coaForm)
      else await coaAPI.create({ ...coaForm, is_active: true })
      setCoaDialogOpen(false); setEditingCoa(null)
      const updated = await coaAPI.getAll(); setCoa(updated)
      setToast({ message: 'Saved', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const updateJeLine = (idx: number, field: keyof JournalLine, value: any) => {
    const lines = [...jeForm.lines]
    lines[idx] = { ...lines[idx], [field]: value }
    // Auto-fill account name from CoA
    if (field === 'account_code') {
      const found = coa.find(c => c.code === value)
      if (found) lines[idx].account_name = found.name
    }
    setJeForm(f => ({ ...f, lines }))
  }

  const fmtRp = (n: number) => `Rp ${(n || 0).toLocaleString('id-ID')}`
  const fmt = (d: string) => d ? new Date(d).toLocaleDateString('id-ID') : '-'

  const jeDebit = jeForm.lines.reduce((s, l) => s + (l.debit || 0), 0)
  const jeCredit = jeForm.lines.reduce((s, l) => s + (l.credit || 0), 0)
  const isBalanced = Math.abs(jeDebit - jeCredit) < 0.01

  const DateFilters = () => (
    <>
      <select value={dateFilter} onChange={e => setDateFilter(e.target.value as DateFilter)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32">
        <option value="all">All Dates</option>
        <option value="this_month">This Month</option>
        <option value="last_month">Last Month</option>
        <option value="custom">Custom</option>
      </select>
      {dateFilter === 'custom' && (
        <>
          <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
          <span className="text-gray-400 text-sm">–</span>
          <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
        </>
      )}
    </>
  )

  return (
    <TableLayout title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex border border-gray-200 rounded-lg overflow-hidden flex-shrink-0">
            {([['journal','Jurnal'],['coa','Chart of Accounts'],['ledger','Buku Besar'],['trial_balance','Trial Balance']] as [ActiveTab,string][]).map(([tab, label]) => (
              <button key={tab} onClick={() => setActiveTab(tab)}
                className={`px-3 py-2 text-sm font-medium transition-colors ${activeTab === tab ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>
                {label}
              </button>
            ))}
          </div>
          <DateFilters />
          {activeTab === 'journal' && (
            <>
              <div className="flex-1 min-w-0">
                <SearchBar value={journalSearch} onChange={v => { setJournalSearch(v); setJournalPage(1) }} placeholder="Search entry no, description..." />
              </div>
              <select value={sourceFilter} onChange={e => { setSourceFilter(e.target.value); setJournalPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-36">
                <option value="all">All Sources</option>
                <option value="invoice">Invoice</option>
                <option value="invoice_payment">Inv Payment</option>
                <option value="supplier_payment">Sup Payment</option>
                <option value="expense">Expense</option>
                <option value="manual">Manual</option>
              </select>
            </>
          )}
          {activeTab === 'ledger' && (
            <select value={selectedAccount} onChange={e => setSelectedAccount(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-64">
              <option value="">Pilih Akun...</option>
              {coa.filter(c => c.is_active).map(c => <option key={c.code} value={c.code}>{c.code} - {c.name}</option>)}
            </select>
          )}
        </div>
      }
      actions={
        <div className="flex items-center gap-2">
          {activeTab === 'journal' && (
            <>
              <button onClick={handleBatchGenerate} disabled={isBatchGenerating}
                className="btn btn-secondary text-sm whitespace-nowrap">
                {isBatchGenerating ? '⏳ Generating...' : '⚡ Batch Generate'}
              </button>
              <button onClick={() => handleOpenJE()} className="btn btn-primary whitespace-nowrap">+ Add Manual</button>
              <button onClick={() => {
                const rows = journals.map((je, i) => ({
                  'NO': i+1, 'Entry No': je.entry_no, 'Date': je.entry_date,
                  'Source': je.source_type, 'Description': je.description,
                  'Total Debit': je.total_debit, 'Total Kredit': je.total_credit,
                }))
                const ws = XLSX.utils.json_to_sheet(rows)
                const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Journal')
                XLSX.writeFile(wb, `journal_${new Date().toISOString().split('T')[0]}.xlsx`)
              }} className="btn btn-secondary flex items-center gap-2"><Download size={18} /> Export</button>
            </>
          )}
          {activeTab === 'coa' && (
            <>
              <button onClick={() => { setEditingCoa(null); setCoaForm({ code: '', name: '', type: 'ASSET', category: '' }); setCoaDialogOpen(true) }} className="btn btn-primary whitespace-nowrap">+ Add Account</button>
              <button onClick={() => {
                const ws = XLSX.utils.json_to_sheet(coa.map(acc => ({ 'Kode': acc.code, 'Nama Akun': acc.name, 'Tipe': acc.type, 'Kategori': acc.category, 'Aktif': acc.is_active ? 'Ya' : 'Tidak' })))
                const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'CoA')
                XLSX.writeFile(wb, `chart_of_accounts_${new Date().toISOString().split('T')[0]}.xlsx`)
              }} className="btn btn-secondary flex items-center gap-2"><Download size={18} /> Export</button>
            </>
          )}
          {activeTab === 'ledger' && selectedAccount && (
            <>
              <button onClick={loadLedger} className="btn btn-secondary text-sm">🔍 Load</button>
              <button onClick={() => {
                const acc = coa.find(c => c.code === selectedAccount)
                const ws = XLSX.utils.json_to_sheet(ledgerData.map((row, i) => ({
                  'NO': i+1, 'Tanggal': row.entry.entry_date, 'Entry No': row.entry.entry_no,
                  'Keterangan': row.line.description || row.entry.description,
                  'Source': row.entry.source_type,
                  'Debit': row.line.debit || 0, 'Kredit': row.line.credit || 0,
                  'Saldo': row.running_balance,
                })))
                const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, `Ledger ${selectedAccount}`)
                XLSX.writeFile(wb, `ledger_${selectedAccount}_${new Date().toISOString().split('T')[0]}.xlsx`)
              }} disabled={ledgerData.length === 0} className="btn btn-secondary flex items-center gap-2"><Download size={18} /> Export</button>
            </>
          )}
          {activeTab === 'trial_balance' && (
            <button onClick={() => {
              const rows: any[] = []
              coa.forEach(acc => {
                const b = trialBalance.get(acc.code)
                if (b) rows.push({ 'Kode': acc.code, 'Nama Akun': acc.name, 'Tipe': acc.type, 'Debit': b.debit, 'Kredit': b.credit, 'Saldo': b.debit - b.credit })
              })
              const ws = XLSX.utils.json_to_sheet(rows)
              const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Trial Balance')
              XLSX.writeFile(wb, `trial_balance_${new Date().toISOString().split('T')[0]}.xlsx`)
            }} className="btn btn-secondary flex items-center gap-2"><Download size={18} /> Export</button>
          )}
        </div>
      }
      pagination={activeTab === 'journal' ? <Pagination currentPage={journalPage} totalPages={Math.ceil(journalTotal / journalRowsPerPage)} totalItems={journalTotal} startIndex={(journalPage-1)*journalRowsPerPage} endIndex={Math.min(journalPage*journalRowsPerPage, journalTotal)} onPageChange={setJournalPage} /> : undefined}
    >

      {/* ── JOURNAL TAB ─────────────────────────────────── */}
      {activeTab === 'journal' && (
        <div className="table-container">
          <table className="table table-fixed w-full">
            <thead>
              <tr>
                <th className="w-7">NO</th>
                <th className="w-36">ENTRY NO</th>
                <th className="w-20">DATE</th>
                <th className="w-24">SOURCE</th>
                <th className="w-48">DESCRIPTION</th>
                <th className="w-12 text-center">LINES</th>
                <th className="w-28 text-right">TOTAL DEBIT</th>
                <th className="w-28 text-right">TOTAL KREDIT</th>
                <th className="w-14">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {journals.map((je, idx) => (
                <tr key={je.id}>
                  <td className="w-7 text-xs">{(journalPage-1)*journalRowsPerPage + idx + 1}</td>
                  <td className="w-36 truncate text-xs font-medium text-blue-700" title={je.entry_no}>{je.entry_no}</td>
                  <td className="w-20 text-xs">{fmt(je.entry_date)}</td>
                  <td className="w-24 text-xs"><span className="text-xs">{SOURCE_LABELS[je.source_type] || je.source_type}</span></td>
                  <td className="w-48 truncate text-xs" title={je.description}>{je.description}</td>
                  <td className="w-12 text-center text-xs">{je.lines?.length || 0}</td>
                  <td className="w-28 text-right text-xs text-blue-700">{fmtRp(je.total_debit)}</td>
                  <td className="w-28 text-right text-xs text-red-700">{fmtRp(je.total_credit)}</td>
                  <td className="w-14">
                    <div className="relative" ref={openActionId === je.id ? actionRef : null}>
                      <button onClick={() => setOpenActionId(openActionId === je.id ? null : je.id)} className="p-1 rounded hover:bg-gray-100 border border-gray-300"><MoreVertical size={14} /></button>
                      {openActionId === je.id && (
                        <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[120px]">
                          <button onClick={() => { handleOpenJE(je); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50">Edit</button>
                          <button onClick={() => { handleDeleteJE(je.id); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600">Delete</button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {journals.length === 0 && !journalLoading && (
                <tr><td colSpan={9} className="text-center py-8 text-gray-400">Belum ada jurnal. Klik "Batch Generate" untuk generate dari data existing.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── COA TAB ─────────────────────────────────────── */}
      {activeTab === 'coa' && (
        <div className="table-container">
          <table className="table table-fixed w-full">
            <thead>
              <tr>
                <th className="w-20">KODE</th>
                <th className="w-56">NAMA AKUN</th>
                <th className="w-24">TIPE</th>
                <th className="w-36">KATEGORI</th>
                <th className="w-16">AKTIF</th>
                <th className="w-14">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {coa.map(acc => (
                <tr key={acc.id}>
                  <td className="w-20 text-xs font-mono font-semibold">{acc.code}</td>
                  <td className="w-56 text-xs">{acc.name}</td>
                  <td className="w-24"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${TYPE_COLORS[acc.type]}`}>{acc.type}</span></td>
                  <td className="w-36 text-xs text-gray-500">{acc.category}</td>
                  <td className="w-16 text-center text-xs">{acc.is_active ? <span className="text-green-600">✓</span> : <span className="text-gray-400">✗</span>}</td>
                  <td className="w-14">
                    <button onClick={() => { setEditingCoa(acc); setCoaForm({ code: acc.code, name: acc.name, type: acc.type, category: acc.category }); setCoaDialogOpen(true) }}
                      className="px-2 py-0.5 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">Edit</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── LEDGER TAB ──────────────────────────────────── */}
      {activeTab === 'ledger' && (
        <div className="flex flex-col h-full">
          {!selectedAccount && <div className="flex-1 flex items-center justify-center text-gray-400">Pilih akun dari dropdown di atas, lalu klik Load</div>}
          {selectedAccount && ledgerData.length === 0 && !ledgerLoading && (
            <div className="flex-1 flex items-center justify-center text-gray-400">Tidak ada transaksi untuk akun ini pada periode yang dipilih</div>
          )}
          {selectedAccount && ledgerData.length > 0 && (
            <div className="table-container flex-1">
              <table className="table table-fixed w-full">
                <thead>
                  <tr>
                    <th className="w-20">TANGGAL</th>
                    <th className="w-36">ENTRY NO</th>
                    <th className="w-48">KETERANGAN</th>
                    <th className="w-24">SOURCE</th>
                    <th className="w-28 text-right">DEBIT</th>
                    <th className="w-28 text-right">KREDIT</th>
                    <th className="w-28 text-right">SALDO</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerData.map((row, idx) => (
                    <tr key={idx}>
                      <td className="w-20 text-xs">{fmt(row.entry.entry_date)}</td>
                      <td className="w-36 truncate text-xs text-blue-700">{row.entry.entry_no}</td>
                      <td className="w-48 truncate text-xs" title={row.line.description}>{row.line.description || row.entry.description}</td>
                      <td className="w-24 text-xs">{SOURCE_LABELS[row.entry.source_type] || row.entry.source_type}</td>
                      <td className="w-28 text-right text-xs text-blue-700">{row.line.debit > 0 ? fmtRp(row.line.debit) : '-'}</td>
                      <td className="w-28 text-right text-xs text-red-700">{row.line.credit > 0 ? fmtRp(row.line.credit) : '-'}</td>
                      <td className={`w-28 text-right text-xs font-semibold ${row.running_balance >= 0 ? 'text-blue-700' : 'text-red-700'}`}>{fmtRp(Math.abs(row.running_balance))} {row.running_balance < 0 ? '(K)' : '(D)'}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 font-semibold text-xs border-t-2">
                  <tr>
                    <td colSpan={4} className="px-2 py-2 text-right">TOTAL</td>
                    <td className="px-2 py-2 text-right text-blue-700">{fmtRp(ledgerData.reduce((s, r) => s + (r.line.debit || 0), 0))}</td>
                    <td className="px-2 py-2 text-right text-red-700">{fmtRp(ledgerData.reduce((s, r) => s + (r.line.credit || 0), 0))}</td>
                    <td className="px-2 py-2 text-right">{fmtRp(Math.abs(ledgerData[ledgerData.length-1]?.running_balance || 0))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TRIAL BALANCE TAB ───────────────────────────── */}
      {activeTab === 'trial_balance' && (
        <div className="table-container">
          <table className="table table-fixed w-full">
            <thead>
              <tr>
                <th className="w-16">KODE</th>
                <th className="w-48">NAMA AKUN</th>
                <th className="w-24">TIPE</th>
                <th className="w-28 text-right">DEBIT</th>
                <th className="w-28 text-right">KREDIT</th>
                <th className="w-28 text-right">SALDO</th>
              </tr>
            </thead>
            <tbody>
              {coa.filter(acc => trialBalance.has(acc.code)).map(acc => {
                const b = trialBalance.get(acc.code)!
                const saldo = b.debit - b.credit
                return (
                  <tr key={acc.code}>
                    <td className="w-16 text-xs font-mono font-semibold">{acc.code}</td>
                    <td className="w-48 text-xs">{acc.name}</td>
                    <td className="w-24"><span className={`px-1.5 py-0.5 rounded text-xs ${TYPE_COLORS[acc.type]}`}>{acc.type}</span></td>
                    <td className="w-28 text-right text-xs text-blue-700">{b.debit > 0 ? fmtRp(b.debit) : '-'}</td>
                    <td className="w-28 text-right text-xs text-red-700">{b.credit > 0 ? fmtRp(b.credit) : '-'}</td>
                    <td className={`w-28 text-right text-xs font-semibold ${saldo >= 0 ? 'text-blue-700' : 'text-red-700'}`}>{fmtRp(Math.abs(saldo))} {saldo < 0 ? '(K)' : '(D)'}</td>
                  </tr>
                )
              })}
              {trialBalance.size === 0 && !tbLoading && (
                <tr><td colSpan={6} className="text-center py-8 text-gray-400">Belum ada data. Generate jurnal terlebih dahulu.</td></tr>
              )}
            </tbody>
            {trialBalance.size > 0 && (() => {
              let totalD = 0, totalC = 0
              trialBalance.forEach(b => { totalD += b.debit; totalC += b.credit })
              return (
                <tfoot className="bg-gray-50 font-semibold text-xs border-t-2">
                  <tr>
                    <td colSpan={3} className="px-2 py-2 text-right">TOTAL</td>
                    <td className="px-2 py-2 text-right text-blue-700">{fmtRp(totalD)}</td>
                    <td className="px-2 py-2 text-right text-red-700">{fmtRp(totalC)}</td>
                    <td className={`px-2 py-2 text-right ${Math.abs(totalD - totalC) < 1 ? 'text-green-700' : 'text-red-700'}`}>
                      {Math.abs(totalD - totalC) < 1 ? '✓ Balance' : `⚠ Selisih ${fmtRp(Math.abs(totalD - totalC))}`}
                    </td>
                  </tr>
                </tfoot>
              )
            })()}
          </table>
        </div>
      )}

      {/* ── Journal Entry Dialog ─────────────────────────── */}
      <BaseDialog isOpen={jeDialogOpen} title={editingJE ? `Edit Jurnal — ${editingJE.entry_no}` : 'Add Manual Journal Entry'}
        onClose={() => setJeDialogOpen(false)} maxWidth="max-w-4xl"
        actions={<>
          <button onClick={() => setJeDialogOpen(false)} className="btn btn-secondary">Cancel</button>
          <button onClick={handleSaveJE} disabled={!isBalanced} className={`btn ${isBalanced ? 'btn-primary' : 'bg-gray-300 text-gray-500 cursor-not-allowed px-4 py-2 rounded'}`}>
            {isBalanced ? 'Save' : `Not Balanced (${fmtRp(Math.abs(jeDebit - jeCredit))})`}
          </button>
        </>}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-gray-500">Entry Date</label>
              <input type="date" value={jeForm.entry_date} onChange={e => setJeForm(f => ({ ...f, entry_date: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Description</label>
              <input type="text" value={jeForm.description} onChange={e => setJeForm(f => ({ ...f, description: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
          </div>

          {/* Lines table */}
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-100">
                <tr>
                  <th className="px-2 py-1 text-left w-20">Kode</th>
                  <th className="px-2 py-1 text-left">Nama Akun</th>
                  <th className="px-2 py-1 text-right w-28">Debit</th>
                  <th className="px-2 py-1 text-right w-28">Kredit</th>
                  <th className="px-2 py-1 text-left w-32">Keterangan</th>
                  <th className="px-2 py-1 w-6"></th>
                </tr>
              </thead>
              <tbody>
                {jeForm.lines.map((line, idx) => (
                  <tr key={idx} className="border-t">
                    <td className="px-1 py-0.5">
                      <select value={line.account_code} onChange={e => updateJeLine(idx, 'account_code', e.target.value)} className="w-full border-0 outline-none text-xs bg-transparent">
                        <option value="">--</option>
                        {coa.filter(c => c.is_active).map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
                      </select>
                    </td>
                    <td className="px-1 py-0.5 text-xs text-gray-600">{line.account_name || '-'}</td>
                    <td className="px-1 py-0.5">
                      <input type="number" value={line.debit || ''} onChange={e => updateJeLine(idx, 'debit', parseFloat(e.target.value) || 0)}
                        className="w-full border-0 outline-none text-xs text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                    </td>
                    <td className="px-1 py-0.5">
                      <input type="number" value={line.credit || ''} onChange={e => updateJeLine(idx, 'credit', parseFloat(e.target.value) || 0)}
                        className="w-full border-0 outline-none text-xs text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                    </td>
                    <td className="px-1 py-0.5">
                      <input type="text" value={line.description} onChange={e => updateJeLine(idx, 'description', e.target.value)} className="w-full border-0 outline-none text-xs" />
                    </td>
                    <td className="px-1 py-0.5 text-center">
                      {jeForm.lines.length > 2 && <button type="button" onClick={() => setJeForm(f => ({ ...f, lines: f.lines.filter((_, i) => i !== idx) }))} className="text-red-500 hover:text-red-700 font-bold">✕</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-gray-50 border-t font-semibold text-xs">
                <tr>
                  <td colSpan={2} className="px-2 py-1 text-right">TOTAL</td>
                  <td className="px-2 py-1 text-right text-blue-700">{fmtRp(jeDebit)}</td>
                  <td className="px-2 py-1 text-right text-red-700">{fmtRp(jeCredit)}</td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
          <button type="button" onClick={() => setJeForm(f => ({ ...f, lines: [...f.lines, { account_code: '', account_name: '', debit: 0, credit: 0, description: '' }] }))}
            className="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">+ Add Line</button>
        </div>
      </BaseDialog>

      {/* ── CoA Dialog ──────────────────────────────────── */}
      <BaseDialog isOpen={coaDialogOpen} title={editingCoa ? 'Edit Account' : 'Add Account'}
        onClose={() => { setCoaDialogOpen(false); setEditingCoa(null) }} maxWidth="max-w-md"
        actions={<><button onClick={() => { setCoaDialogOpen(false); setEditingCoa(null) }} className="btn btn-secondary">Cancel</button><button onClick={handleSaveCoa} className="btn btn-primary">Save</button></>}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-gray-500">Kode Akun</label>
              <input type="text" value={coaForm.code} onChange={e => setCoaForm(f => ({ ...f, code: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="e.g. 1100" disabled={!!editingCoa} /></div>
            <div><label className="text-xs text-gray-500">Tipe</label>
              <select value={coaForm.type} onChange={e => setCoaForm(f => ({ ...f, type: e.target.value as AccountType }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                <option value="ASSET">ASSET</option><option value="LIABILITY">LIABILITY</option>
                <option value="EQUITY">EQUITY</option><option value="REVENUE">REVENUE</option><option value="EXPENSE">EXPENSE</option>
              </select></div>
          </div>
          <div><label className="text-xs text-gray-500">Nama Akun</label>
            <input type="text" value={coaForm.name} onChange={e => setCoaForm(f => ({ ...f, name: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
          <div><label className="text-xs text-gray-500">Kategori</label>
            <input type="text" value={coaForm.category} onChange={e => setCoaForm(f => ({ ...f, category: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="e.g. Aset Lancar" /></div>
        </div>
      </BaseDialog>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
  )
}
