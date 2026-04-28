import { useState, useEffect, useRef } from 'react'
import { Expense, ExpenseStatus, EXPENSE_CATEGORIES, expensesAPI } from '@/api/expenses'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { MoreVertical, Download, Upload, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

const STATUS_COLORS: Record<ExpenseStatus, string> = {
  OPEN: 'bg-yellow-100 text-yellow-800',
  CLOSED: 'bg-green-100 text-green-800',
}

const CATEGORY_COLORS: Record<string, string> = {
  'Operasional': 'bg-blue-100 text-blue-700',
  'Transport': 'bg-purple-100 text-purple-700',
  'ATK': 'bg-orange-100 text-orange-700',
  'Makan & Minum': 'bg-pink-100 text-pink-700',
  'Utilitas': 'bg-cyan-100 text-cyan-700',
  'Maintenance': 'bg-red-100 text-red-700',
  'Komunikasi': 'bg-indigo-100 text-indigo-700',
  'Lainnya': 'bg-gray-100 text-gray-700',
}

const emptyForm = (): Omit<Expense, 'id' | 'created_at' | 'updated_at' | 'updated_by'> => ({
  expense_no: '',
  expense_date: new Date().toISOString().split('T')[0],
  category: 'Operasional',
  description: '',
  amount: 0,
  payment_method: 'Cash',
  paid_by: '',
  reference_no: '',
  receipt_url: '',
  receipt_name: '',
  status: 'OPEN',
  notes: '',
})

export const ExpensesPage = () => {
  const [data, setData] = useState<Expense[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<Expense | null>(null)
  const [formData, setFormData] = useState(emptyForm())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [summary, setSummary] = useState<Record<string, number>>({})
  const actionRef = useRef<HTMLDivElement>(null)

  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('this_month')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const totalPages = Math.ceil(totalItems / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems)
  const emptyRows = Array(Math.max(0, rowsPerPage - data.length)).fill(null)

  const getDateRange = () => {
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

  useEffect(() => { loadData() }, [currentPage, rowsPerPage, searchQuery, dateFilter, dateFrom, dateTo, statusFilter, categoryFilter])
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (actionRef.current && !actionRef.current.contains(e.target as Node)) setOpenActionId(null)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const loadData = async () => {
    try {
      setIsLoading(true)
      const { from, to } = getDateRange()
      const [result, summaryData] = await Promise.all([
        searchQuery.trim()
          ? expensesAPI.search(searchQuery, currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined, categoryFilter !== 'all' ? categoryFilter : undefined)
          : expensesAPI.getAll(currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined, categoryFilter !== 'all' ? categoryFilter : undefined),
        expensesAPI.getSummary(from, to),
      ])
      setData(result.data); setTotalItems(result.total); setSummary(summaryData)
    } catch (e: any) { setToast({ message: `Failed to load: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  const handleOpenDialog = async (item?: Expense) => {
    if (item) {
      setEditingItem(item); setFormData({ ...item })
    } else {
      setEditingItem(null)
      const expense_no = await expensesAPI.generateExpenseNo()
      setFormData({ ...emptyForm(), expense_no })
    }
    setReceiptFile(null)
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    if (!formData.expense_no || !formData.description || formData.amount <= 0) {
      setToast({ message: 'Expense No, Description, dan Amount wajib diisi', type: 'error' }); return
    }
    setIsSaving(true)
    try {
      let receipt_url = formData.receipt_url; let receipt_name = formData.receipt_name
      if (receiptFile) {
        const uploaded = await expensesAPI.uploadReceipt(formData.expense_no, receiptFile)
        receipt_url = uploaded.url; receipt_name = uploaded.name
      }
      const payload = { ...formData, receipt_url, receipt_name }
      if (editingItem) await expensesAPI.update(editingItem.id, payload)
      else await expensesAPI.create(payload)
      setIsDialogOpen(false); setEditingItem(null); loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsSaving(false) }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this expense?')) return
    try { await expensesAPI.delete(id); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.size || !window.confirm(`Delete ${selectedIds.size} expenses?`)) return
    try { await expensesAPI.bulkDelete(Array.from(selectedIds)); setSelectedIds(new Set()); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleStatusChange = async (id: string, status: ExpenseStatus) => {
    try { await expensesAPI.update(id, { status }); loadData(); setOpenActionId(null) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleExport = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getDateRange()
      const all = await expensesAPI.exportAll(searchQuery.trim() || undefined, from, to, statusFilter !== 'all' ? statusFilter : undefined, categoryFilter !== 'all' ? categoryFilter : undefined)
      const ws = XLSX.utils.json_to_sheet(all.map((e, i) => ({
        'NO': i+1, 'Expense No': e.expense_no, 'Date': e.expense_date,
        'Category': e.category, 'Description': e.description,
        'Amount': e.amount, 'Payment Method': e.payment_method,
        'Paid By': e.paid_by, 'Reference No': e.reference_no,
        'Status': e.status, 'Notes': e.notes,
      })))
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Expenses')
      XLSX.writeFile(wb, `expenses_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${all.length} records`, type: 'success' })
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
  }

  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      { 'Expense No': '001/EXP/TLJ/IV/26', 'Date': '2026-04-01', 'Category': 'Transport', 'Description': 'Bensin operasional', 'Amount': 150000, 'Payment Method': 'Cash', 'Paid By': 'Budi', 'Reference No': 'STRUK-001', 'Status': 'CLOSED', 'Notes': '' },
      { 'Expense No': '002/EXP/TLJ/IV/26', 'Date': '2026-04-02', 'Category': 'ATK', 'Description': 'Beli kertas A4', 'Amount': 85000, 'Payment Method': 'Cash', 'Paid By': 'Sari', 'Reference No': '', 'Status': 'CLOSED', 'Notes': '' },
    ])
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Template')
    XLSX.writeFile(wb, 'expenses_template.xlsx')
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setIsImporting(true); setToast({ message: 'Importing...', type: 'info' })
    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const bytes = new Uint8Array(event.target?.result as ArrayBuffer)
        const wb = XLSX.read(bytes, { type: 'array' })
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }) as any[]
        const getF = (row: any, ...keys: string[]) => { for (const k of keys) { if (row[k] !== undefined && row[k] !== '') return row[k] } return '' }
        const parseDate = (val: any): string => {
          if (!val) return new Date().toISOString().split('T')[0]
          const s = val.toString().trim()
          if (/^\d{5}$/.test(s)) { const d = new Date((parseInt(s) - 25569) * 86400 * 1000); return d.toISOString().split('T')[0] }
          const ddmm = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
          if (ddmm) return `${ddmm[3]}-${ddmm[2].padStart(2,'0')}-${ddmm[1].padStart(2,'0')}`
          if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10)
          return new Date().toISOString().split('T')[0]
        }
        const valid = rows.filter(r => getF(r, 'Expense No', 'expense_no').toString().trim() !== '')
        let success = 0, failed = 0
        for (let i = 0; i < valid.length; i += 10) {
          const results = await Promise.allSettled(valid.slice(i, i+10).map(row => expensesAPI.create({
            expense_no: getF(row, 'Expense No', 'expense_no').toString().trim(),
            expense_date: parseDate(getF(row, 'Date', 'expense_date')),
            category: getF(row, 'Category', 'category') || 'Lainnya',
            description: getF(row, 'Description', 'description') || '',
            amount: parseFloat(getF(row, 'Amount', 'amount') || 0),
            payment_method: getF(row, 'Payment Method', 'payment_method') || 'Cash',
            paid_by: getF(row, 'Paid By', 'paid_by') || '',
            reference_no: getF(row, 'Reference No', 'reference_no') || '',
            receipt_url: '', receipt_name: '',
            status: (getF(row, 'Status', 'status') || 'OPEN').toString().toUpperCase() === 'CLOSED' ? 'CLOSED' : 'OPEN',
            notes: getF(row, 'Notes', 'notes') || '',
          })))
          results.forEach(r => r.status === 'fulfilled' ? success++ : failed++)
          setToast({ message: `Imported ${success}/${valid.length}...`, type: 'info' })
          if (i + 10 < valid.length) await new Promise(r => setTimeout(r, 100))
        }
        setIsImporting(false); loadData()
        setToast({ message: failed > 0 ? `Imported ${success}, ${failed} failed` : `Imported ${success} records`, type: failed > 0 ? 'error' : 'success' })
        e.target.value = ''
      } catch (err: any) { setIsImporting(false); setToast({ message: `Import failed: ${err.message}`, type: 'error' }) }
    }
    reader.readAsArrayBuffer(file)
  }

  const fmt = (d: string | null) => d ? new Date(d).toLocaleDateString('id-ID') : '-'
  const fmtRp = (n: number) => `Rp ${(n || 0).toLocaleString('id-ID')}`
  const totalSummary = Object.values(summary).reduce((s, v) => s + v, 0)

  return (
    <TableLayout title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex-1 min-w-0">
            <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search Expense No, Description, Paid By..." />
          </div>
          <select value={categoryFilter} onChange={e => { setCategoryFilter(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-36">
            <option value="all">All Categories</option>
            {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-28">
            <option value="all">All Status</option>
            <option value="OPEN">Open</option>
            <option value="CLOSED">Closed</option>
          </select>
          <select value={dateFilter} onChange={e => { setDateFilter(e.target.value as DateFilter); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32">
            <option value="all">All Dates</option>
            <option value="this_month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="custom">Custom</option>
          </select>
          {dateFilter === 'custom' && (
            <>
              <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
              <span className="text-gray-400 text-sm">–</span>
              <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
            </>
          )}
        </div>
      }
      actions={
        <>
          <select value={rowsPerPage} onChange={e => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1) }} className="px-3 py-2 border border-gray-300 rounded-lg text-sm w-24">
            <option value={20}>20</option><option value={50}>50</option><option value={100}>100</option>
          </select>
          <button onClick={() => handleOpenDialog()} className="btn btn-primary whitespace-nowrap">+ Add New</button>
          <button onClick={handleExport} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap"><Download size={18} /> Export</button>
          <button onClick={handleDownloadTemplate} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap"><FileDown size={18} /> Template</button>
          <label className="btn btn-secondary flex items-center gap-2 whitespace-nowrap cursor-pointer">
            <Upload size={18} /> {isImporting ? 'Importing...' : 'Import'}
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} className="hidden" disabled={isImporting} />
          </label>
        </>
      }
      pagination={<Pagination currentPage={currentPage} totalPages={totalPages} totalItems={totalItems} startIndex={startIndex} endIndex={endIndex} onPageChange={setCurrentPage} />}
    >
      {/* Summary bar */}
      {Object.keys(summary).length > 0 && (
        <div className="bg-gray-50 border-b px-4 py-2 flex items-center gap-4 flex-wrap text-xs overflow-x-auto">
          <span className="font-semibold text-gray-600 flex-shrink-0">Total: <span className="text-blue-700">{fmtRp(totalSummary)}</span></span>
          <span className="text-gray-300">|</span>
          {Object.entries(summary).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => (
            <span key={cat} className="flex-shrink-0">
              <span className={`px-1.5 py-0.5 rounded text-xs mr-1 ${CATEGORY_COLORS[cat] || 'bg-gray-100 text-gray-700'}`}>{cat}</span>
              <span className="text-gray-600">{fmtRp(amt)}</span>
            </span>
          ))}
        </div>
      )}

      {selectedIds.size > 0 && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center justify-between">
          <span className="text-sm text-blue-800">{selectedIds.size} selected</span>
          <button onClick={handleBulkDelete} className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700">Delete Selected</button>
        </div>
      )}

      <div className="table-container">
        <table className="table table-fixed w-full">
          <thead>
            <tr>
              <th className="w-8"><input type="checkbox" checked={data.length > 0 && selectedIds.size === data.length} ref={el => { if (el) el.indeterminate = selectedIds.size > 0 && selectedIds.size < data.length }} onChange={e => setSelectedIds(e.target.checked ? new Set(data.map(i => i.id)) : new Set())} className="cursor-pointer" /></th>
              <th className="w-7">NO</th>
              <th className="w-32">EXPENSE NO</th>
              <th className="w-20">DATE</th>
              <th className="w-24">CATEGORY</th>
              <th className="w-48">DESCRIPTION</th>
              <th className="w-24">AMOUNT</th>
              <th className="w-20">METHOD</th>
              <th className="w-24">PAID BY</th>
              <th className="w-20">REF NO</th>
              <th className="w-16">STATUS</th>
              <th className="w-16">RECEIPT</th>
              <th className="w-14">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id}>
                <td className="w-8"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={e => { const s = new Set(selectedIds); e.target.checked ? s.add(item.id) : s.delete(item.id); setSelectedIds(s) }} className="cursor-pointer" /></td>
                <td className="w-7 text-xs">{startIndex + index + 1}</td>
                <td className="w-32 truncate text-xs font-medium text-blue-700" title={item.expense_no}>{item.expense_no}</td>
                <td className="w-20 text-xs">{fmt(item.expense_date)}</td>
                <td className="w-24"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${CATEGORY_COLORS[item.category] || 'bg-gray-100 text-gray-700'}`}>{item.category}</span></td>
                <td className="w-48 truncate text-xs" title={item.description}>{item.description}</td>
                <td className="w-24 text-right text-xs font-semibold">{fmtRp(item.amount)}</td>
                <td className="w-20 text-xs">{item.payment_method}</td>
                <td className="w-24 truncate text-xs" title={item.paid_by}>{item.paid_by || '-'}</td>
                <td className="w-20 truncate text-xs" title={item.reference_no}>{item.reference_no || '-'}</td>
                <td className="w-16"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[item.status]}`}>{item.status}</span></td>
                <td className="w-16 text-xs">
                  {item.receipt_url
                    ? <a href={item.receipt_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline" title={item.receipt_name}>📎</a>
                    : <span className="text-gray-400">-</span>}
                </td>
                <td className="w-14">
                  <div className="relative" ref={openActionId === item.id ? actionRef : null}>
                    <button onClick={() => setOpenActionId(openActionId === item.id ? null : item.id)} className="p-1 rounded hover:bg-gray-100 border border-gray-300"><MoreVertical size={14} /></button>
                    {openActionId === item.id && (
                      <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[130px]">
                        <button onClick={() => { handleOpenDialog(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50">Edit</button>
                        {item.status === 'OPEN' && <button onClick={() => handleStatusChange(item.id, 'CLOSED')} className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 text-green-700">✓ Close</button>}
                        {item.status === 'CLOSED' && <button onClick={() => handleStatusChange(item.id, 'OPEN')} className="w-full text-left px-3 py-2 text-xs hover:bg-yellow-50 text-yellow-700">↩ Reopen</button>}
                        <button onClick={() => { handleDelete(item.id); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600">Delete</button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {emptyRows.map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-6">{Array(13).fill(null).map((_, i) => <td key={i}>&nbsp;</td>)}</tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && !isLoading && <div className="text-center py-8 text-gray-500">No expenses found</div>}
      </div>

      {/* Add / Edit Dialog */}
      <BaseDialog isOpen={isDialogOpen} title={editingItem ? `Edit Expense — ${editingItem.expense_no}` : 'Add Expense'}
        onClose={() => { setIsDialogOpen(false); setEditingItem(null) }} maxWidth="max-w-xl"
        actions={<><button onClick={() => { setIsDialogOpen(false); setEditingItem(null) }} className="btn btn-secondary">Cancel</button><button onClick={handleSave} disabled={isSaving} className="btn btn-primary">{isSaving ? 'Saving...' : 'Save'}</button></>}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-gray-500">Expense No</label>
              <input type="text" value={formData.expense_no} onChange={e => setFormData(f => ({ ...f, expense_no: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Date</label>
              <input type="date" value={formData.expense_date} onChange={e => setFormData(f => ({ ...f, expense_date: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Category</label>
              <select value={formData.category} onChange={e => setFormData(f => ({ ...f, category: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select></div>
            <div><label className="text-xs text-gray-500">Amount (Rp)</label>
              <input type="number" value={formData.amount || ''} onChange={e => setFormData(f => ({ ...f, amount: parseFloat(e.target.value) || 0 }))} className="w-full px-2 py-1 border rounded text-xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></div>
          </div>
          <div><label className="text-xs text-gray-500">Description</label>
            <input type="text" value={formData.description} onChange={e => setFormData(f => ({ ...f, description: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="Keterangan pengeluaran..." /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-gray-500">Payment Method</label>
              <select value={formData.payment_method} onChange={e => setFormData(f => ({ ...f, payment_method: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                <option>Cash</option><option>Transfer</option><option>QRIS</option><option>Lainnya</option>
              </select></div>
            <div><label className="text-xs text-gray-500">Paid By</label>
              <input type="text" value={formData.paid_by} onChange={e => setFormData(f => ({ ...f, paid_by: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="Nama pembayar..." /></div>
            <div><label className="text-xs text-gray-500">Reference / No. Struk</label>
              <input type="text" value={formData.reference_no} onChange={e => setFormData(f => ({ ...f, reference_no: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Status</label>
              <select value={formData.status} onChange={e => setFormData(f => ({ ...f, status: e.target.value as ExpenseStatus }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                <option value="OPEN">OPEN</option><option value="CLOSED">CLOSED</option>
              </select></div>
          </div>
          <div><label className="text-xs text-gray-500">Notes</label>
            <textarea value={formData.notes} onChange={e => setFormData(f => ({ ...f, notes: e.target.value }))} rows={2} className="w-full px-2 py-1 border rounded text-xs" /></div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Upload Struk / Bukti (semua format)</label>
            <input type="file" accept="*/*" onChange={e => setReceiptFile(e.target.files?.[0] || null)}
              className="w-full text-xs file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer" />
            {receiptFile && <div className="mt-1 text-xs text-gray-500">📎 {receiptFile.name} ({(receiptFile.size / 1024).toFixed(1)} KB)</div>}
            {!receiptFile && formData.receipt_url && (
              <a href={formData.receipt_url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 hover:underline mt-1 block">📎 {formData.receipt_name || 'View existing'}</a>
            )}
          </div>
        </div>
      </BaseDialog>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
  )
}
