import { useState, useEffect, useRef } from 'react'
import { SupplierPayment, SupplierPaymentStatus, PaymentPOItem, supplierPaymentAPI } from '@/api/supplierPayment'
import { supplierAPI } from '@/api/supplier'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { MoreVertical, Download, Upload, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

const STATUS_COLORS: Record<SupplierPaymentStatus, string> = {
  OPEN: 'bg-yellow-100 text-yellow-800',
  CLOSED: 'bg-green-100 text-green-800',
}

const PAYMENT_STATUS_COLORS: Record<string, string> = {
  UNPAID: 'bg-red-100 text-red-700',
  PARTIAL: 'bg-orange-100 text-orange-700',
  PAID: 'bg-green-100 text-green-700',
}

const emptyForm = (): Omit<SupplierPayment, 'id' | 'created_at' | 'updated_at' | 'updated_by'> => ({
  payment_no: '',
  payment_date: new Date().toISOString().split('T')[0],
  supplier: '',
  method: 'Transfer',
  total_amount: 0,
  tax_amount: 0,
  tax_invoice_no: '',
  withholding_tax: 0,
  status: 'OPEN',
  proof_url: '',
  proof_name: '',
  po_items: [],
  notes: '',
})

export const SupplierPaymentPage = () => {
  const [data, setData] = useState<SupplierPayment[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<SupplierPayment | null>(null)
  const [formData, setFormData] = useState(emptyForm())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const actionRef = useRef<HTMLDivElement>(null)

  // Supplier & PO state
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [supplierSearch, setSupplierSearch] = useState('')
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false)
  const [availablePOs, setAvailablePOs] = useState<any[]>([])
  const [loadingPOs, setLoadingPOs] = useState(false)

  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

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

  useEffect(() => { loadData() }, [currentPage, rowsPerPage, searchQuery, dateFilter, dateFrom, dateTo, statusFilter])
  useEffect(() => {
    supplierAPI.getAll(1, 10000).then(r => setSuppliers(r.data)).catch(() => {})
  }, [])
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
      const result = searchQuery.trim()
        ? await supplierPaymentAPI.search(searchQuery, currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
        : await supplierPaymentAPI.getAll(currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      setData(result.data); setTotalItems(result.total)
    } catch (e: any) { setToast({ message: `Failed to load: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  const handleSelectSupplier = async (supplierName: string) => {
    setFormData(f => ({ ...f, supplier: supplierName, po_items: [], total_amount: 0 }))
    setSupplierSearch(''); setShowSupplierDropdown(false)
    setLoadingPOs(true)
    try {
      const pos = await supplierPaymentAPI.getUnpaidPOs(supplierName)
      setAvailablePOs(pos)
    } catch (e: any) { setToast({ message: `Failed to load POs: ${e.message}`, type: 'error' }) }
    finally { setLoadingPOs(false) }
  }

  const recomputeTotal = (items: PaymentPOItem[], tax: number, wht: number) =>
    items.reduce((s, i) => s + i.amount_paid, 0) + tax - wht

  const handleTogglePO = (po: any, checked: boolean) => {
    if (checked) {
      const remaining = (po.total || 0) - (po.paid_amount || 0)
      const newItem: PaymentPOItem = {
        po_id: po.id, po_number: po.po_number, po_total: po.total || 0,
        paid_before: po.paid_amount || 0, amount_paid: remaining, notes: '',
      }
      const items = [...formData.po_items, newItem]
      setFormData(f => ({ ...f, po_items: items, total_amount: recomputeTotal(items, f.tax_amount, f.withholding_tax) }))
    } else {
      const items = formData.po_items.filter(i => i.po_id !== po.id)
      setFormData(f => ({ ...f, po_items: items, total_amount: recomputeTotal(items, f.tax_amount, f.withholding_tax) }))
    }
  }

  const handleUpdatePOAmount = (poId: string, amount: number) => {
    const items = formData.po_items.map(i => i.po_id === poId ? { ...i, amount_paid: amount } : i)
    setFormData(f => ({ ...f, po_items: items, total_amount: recomputeTotal(items, f.tax_amount, f.withholding_tax) }))
  }

  const handleUpdateTax = (key: 'tax_amount' | 'withholding_tax', val: number) => {
    const next = { ...formData, [key]: val }
    setFormData({ ...next, total_amount: recomputeTotal(next.po_items, next.tax_amount, next.withholding_tax) })
  }

  const handleOpenDialog = async (item?: SupplierPayment) => {
    if (item) {
      setEditingItem(item)
      setFormData({ ...item })
      setProofFile(null)
      // Load available POs for this supplier
      setLoadingPOs(true)
      try {
        const pos = await supplierPaymentAPI.getUnpaidPOs(item.supplier)
        // Also include POs already in this payment (they might be PAID now)
        const existingPoIds = item.po_items.map(p => p.po_id)
        const allPos = [...pos]
        // Add back POs that are in this payment but not in unpaid list
        for (const pi of item.po_items) {
          if (!allPos.find(p => p.id === pi.po_id)) {
            allPos.unshift({ id: pi.po_id, po_number: pi.po_number, total: pi.po_total, paid_amount: pi.paid_before, payment_status: 'PARTIAL', supplier: item.supplier, material_item: '', status: 'CLOSED' })
          }
        }
        setAvailablePOs(allPos)
      } catch { setAvailablePOs([]) }
      finally { setLoadingPOs(false) }
    } else {
      setEditingItem(null)
      const payment_no = await supplierPaymentAPI.generatePaymentNo()
      setFormData({ ...emptyForm(), payment_no })
      setAvailablePOs([])
      setProofFile(null)
    }
    setSupplierSearch(''); setShowSupplierDropdown(false)
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    if (!formData.payment_no || !formData.supplier) {
      setToast({ message: 'Payment No dan Supplier wajib diisi', type: 'error' }); return
    }
    if (formData.po_items.length === 0) {
      setToast({ message: 'Pilih minimal 1 PO', type: 'error' }); return
    }
    setIsSaving(true)
    try {
      let proof_url = formData.proof_url; let proof_name = formData.proof_name
      if (proofFile) {
        const uploaded = await supplierPaymentAPI.uploadProof(formData.payment_no, proofFile)
        proof_url = uploaded.url; proof_name = uploaded.name
      }
      const payload = { ...formData, proof_url, proof_name }
      if (editingItem) {
        await supplierPaymentAPI.update(editingItem.id, editingItem.po_items, payload)
      } else {
        await supplierPaymentAPI.create(payload)
      }
      setIsDialogOpen(false); setEditingItem(null); loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsSaving(false) }
  }

  const handleDelete = async (item: SupplierPayment) => {
    if (!window.confirm('Delete this payment? PO paid amounts will be rolled back.')) return
    try {
      await supplierPaymentAPI.delete(item.id, item.po_items)
      loadData(); setToast({ message: 'Deleted', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.size || !window.confirm(`Delete ${selectedIds.size} payments? PO amounts will be rolled back.`)) return
    try {
      await supplierPaymentAPI.bulkDelete(Array.from(selectedIds))
      setSelectedIds(new Set()); loadData(); setToast({ message: 'Deleted', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleStatusChange = async (id: string, status: SupplierPaymentStatus) => {
    try {
      await supplierPaymentAPI.update(id, [], { status })
      loadData(); setOpenActionId(null)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleExport = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getDateRange()
      const all = await supplierPaymentAPI.exportAll(searchQuery.trim() || undefined, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      const rows: any[] = []
      all.forEach((p, i) => {
        if (p.po_items.length === 0) {
          rows.push({ 'NO': i+1, 'Payment No': p.payment_no, 'Date': p.payment_date, 'Supplier': p.supplier, 'Method': p.method, 'Total Amount': p.total_amount, 'Status': p.status, 'PO Number': '', 'PO Total': '', 'Amount Paid': '', 'Notes': p.notes })
        } else {
          p.po_items.forEach((pi, j) => {
            rows.push({ 'NO': j === 0 ? i+1 : '', 'Payment No': j === 0 ? p.payment_no : '', 'Date': j === 0 ? p.payment_date : '', 'Supplier': j === 0 ? p.supplier : '', 'Method': j === 0 ? p.method : '', 'Total Amount': j === 0 ? p.total_amount : '', 'Status': j === 0 ? p.status : '', 'PO Number': pi.po_number, 'PO Total': pi.po_total, 'Amount Paid': pi.amount_paid, 'Notes': j === 0 ? p.notes : pi.notes })
          })
        }
      })
      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Supplier Payment')
      XLSX.writeFile(wb, `supplier_payment_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${all.length} records`, type: 'success' })
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
  }

  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      { 'Payment No': '001/PAY/TLJ/IV/26', 'Date': '2026-04-01', 'Supplier': 'PT. SUPPLIER A', 'Method': 'Transfer', 'Total Amount': 5000000, 'Status': 'CLOSED', 'PO Number': 'PO-001', 'PO Total': 3000000, 'Amount Paid': 3000000, 'Notes': '' },
      { 'Payment No': '001/PAY/TLJ/IV/26', 'Date': '', 'Supplier': '', 'Method': '', 'Total Amount': '', 'Status': '', 'PO Number': 'PO-002', 'PO Total': 2000000, 'Amount Paid': 2000000, 'Notes': '' },
      { 'Payment No': '002/PAY/TLJ/IV/26', 'Date': '2026-04-05', 'Supplier': 'PT. SUPPLIER B', 'Method': 'Giro', 'Total Amount': 1500000, 'Status': 'OPEN', 'PO Number': 'PO-003', 'PO Total': 3000000, 'Amount Paid': 1500000, 'Notes': 'Partial payment' },
    ])
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Template')
    XLSX.writeFile(wb, 'supplier_payment_template.xlsx')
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
        const valid = rows.filter(r => getF(r, 'Payment No', 'payment_no').toString().trim() !== '')
        const grouped = new Map<string, any[]>()
        for (const row of valid) {
          const key = getF(row, 'Payment No', 'payment_no').toString().trim()
          if (!grouped.has(key)) grouped.set(key, [])
          grouped.get(key)!.push(row)
        }
        const payments = Array.from(grouped.entries()).map(([payment_no, rowGroup]) => {
          const first = rowGroup[0]
          const po_items: PaymentPOItem[] = rowGroup
            .filter(r => getF(r, 'PO Number', 'po_number'))
            .map(r => ({
              po_id: '',
              po_number: getF(r, 'PO Number', 'po_number').toString(),
              po_total: parseFloat(getF(r, 'PO Total', 'po_total') || 0),
              paid_before: 0,
              amount_paid: parseFloat(getF(r, 'Amount Paid', 'amount_paid') || 0),
              notes: getF(r, 'Notes', 'notes') || '',
            }))
          return {
            payment_no,
            payment_date: parseDate(getF(first, 'Date', 'payment_date')),
            supplier: getF(first, 'Supplier', 'supplier') || '',
            method: getF(first, 'Method', 'method') || 'Transfer',
            total_amount: parseFloat(getF(first, 'Total Amount', 'total_amount') || 0) || po_items.reduce((s, i) => s + i.amount_paid, 0),
            status: (getF(first, 'Status', 'status') || 'OPEN').toString().toUpperCase() === 'CLOSED' ? 'CLOSED' as const : 'OPEN' as const,
            proof_url: '', proof_name: '',
            tax_amount: parseFloat(getF(first, 'Tax Amount', 'tax_amount') || 0),
            tax_invoice_no: getF(first, 'Tax Invoice No', 'tax_invoice_no') || '',
            withholding_tax: parseFloat(getF(first, 'Withholding Tax', 'withholding_tax') || 0),
            po_items,
            notes: getF(first, 'Notes', 'notes') || '',
          }
        })
        let success = 0, failed = 0
        for (let i = 0; i < payments.length; i += 5) {
          const results = await Promise.allSettled(payments.slice(i, i+5).map(p => supplierPaymentAPI.create(p)))
          results.forEach(r => r.status === 'fulfilled' ? success++ : failed++)
          setToast({ message: `Imported ${success}/${payments.length}...`, type: 'info' })
          if (i + 5 < payments.length) await new Promise(r => setTimeout(r, 150))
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

  const filteredSuppliers = suppliers.filter(s =>
    !supplierSearch || s.supplier_name?.toLowerCase().includes(supplierSearch.toLowerCase())
  ).slice(0, 15)

  return (
    <TableLayout title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex-1 min-w-0">
            <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search Payment No, Supplier..." />
          </div>
          <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32">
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
              <th className="w-36">PAYMENT NO</th>
              <th className="w-20">DATE</th>
              <th className="w-40">SUPPLIER</th>
              <th className="w-20">METHOD</th>
              <th className="w-12">POs</th>
              <th className="w-28">TOTAL AMOUNT</th>
              <th className="w-16">STATUS</th>
              <th className="w-20">PROOF</th>
              <th className="w-14">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id}>
                <td className="w-8"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={e => { const s = new Set(selectedIds); e.target.checked ? s.add(item.id) : s.delete(item.id); setSelectedIds(s) }} className="cursor-pointer" /></td>
                <td className="w-7 text-xs">{startIndex + index + 1}</td>
                <td className="w-36 truncate text-xs font-medium text-blue-700" title={item.payment_no}>{item.payment_no}</td>
                <td className="w-20 text-xs">{fmt(item.payment_date)}</td>
                <td className="w-40 truncate text-xs font-medium" title={item.supplier}>{item.supplier}</td>
                <td className="w-20 text-xs">{item.method}</td>
                <td className="w-12 text-center text-xs">{item.po_items?.length || 0}</td>
                <td className="w-28 text-right text-xs font-semibold">{fmtRp(item.total_amount)}</td>
                <td className="w-16"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[item.status]}`}>{item.status}</span></td>
                <td className="w-20 text-xs">
                  {item.proof_url
                    ? <a href={item.proof_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline truncate block" title={item.proof_name}>📎 {item.proof_name || 'View'}</a>
                    : <span className="text-gray-400">-</span>}
                </td>
                <td className="w-14">
                  <div className="relative" ref={openActionId === item.id ? actionRef : null}>
                    <button onClick={() => setOpenActionId(openActionId === item.id ? null : item.id)} className="p-1 rounded hover:bg-gray-100 border border-gray-300"><MoreVertical size={14} /></button>
                    {openActionId === item.id && (
                      <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[140px]">
                        <button onClick={() => { handleOpenDialog(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50">Edit</button>
                        {item.status === 'OPEN' && <button onClick={() => handleStatusChange(item.id, 'CLOSED')} className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 text-green-700">✓ Mark Closed</button>}
                        {item.status === 'CLOSED' && <button onClick={() => handleStatusChange(item.id, 'OPEN')} className="w-full text-left px-3 py-2 text-xs hover:bg-yellow-50 text-yellow-700">↩ Reopen</button>}
                        <button onClick={() => { handleDelete(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600">Delete</button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {emptyRows.map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-6">{Array(11).fill(null).map((_, i) => <td key={i}>&nbsp;</td>)}</tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && !isLoading && <div className="text-center py-8 text-gray-500">No payments found</div>}
      </div>

      {/* Add / Edit Dialog */}
      <BaseDialog isOpen={isDialogOpen} title={editingItem ? `Edit Payment — ${editingItem.payment_no}` : 'Add Supplier Payment'}
        onClose={() => { setIsDialogOpen(false); setEditingItem(null) }} maxWidth="max-w-6xl"
        actions={<><button onClick={() => { setIsDialogOpen(false); setEditingItem(null) }} className="btn btn-secondary">Cancel</button><button onClick={handleSave} disabled={isSaving} className="btn btn-primary">{isSaving ? 'Saving...' : 'Save'}</button></>}
      >
        <div className="flex gap-4">
          {/* Left: Payment header */}
          <div className="space-y-2 w-52 flex-shrink-0">
            <h3 className="font-semibold text-sm text-gray-700">Payment Info</h3>
            <div><label className="text-xs text-gray-500">Payment No</label>
              <input type="text" value={formData.payment_no} onChange={e => setFormData(f => ({ ...f, payment_no: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Payment Date</label>
              <input type="date" value={formData.payment_date} onChange={e => setFormData(f => ({ ...f, payment_date: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Supplier</label>
              <div className="relative">
                <input type="text" placeholder="Cari supplier..."
                  value={showSupplierDropdown ? supplierSearch : formData.supplier}
                  onFocus={() => { setSupplierSearch(''); setShowSupplierDropdown(true) }}
                  onChange={e => { setSupplierSearch(e.target.value); setShowSupplierDropdown(true) }}
                  onBlur={() => setTimeout(() => setShowSupplierDropdown(false), 150)}
                  className="w-full px-2 py-1 border rounded text-xs" />
                {showSupplierDropdown && (
                  <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-40 overflow-y-auto">
                    {filteredSuppliers.map(s => (
                      <button key={s.id} onMouseDown={() => handleSelectSupplier(s.supplier_name)} className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b last:border-0">{s.supplier_name}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div><label className="text-xs text-gray-500">Payment Method</label>
              <select value={formData.method} onChange={e => setFormData(f => ({ ...f, method: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                <option>Transfer</option><option>Giro</option><option>Cek</option><option>QRIS</option><option>Cash</option><option>Lainnya</option>
              </select></div>
            <div><label className="text-xs text-gray-500">Status</label>
              <select value={formData.status} onChange={e => setFormData(f => ({ ...f, status: e.target.value as SupplierPaymentStatus }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                <option value="OPEN">OPEN</option><option value="CLOSED">CLOSED</option>
              </select></div>
            <div><label className="text-xs text-gray-500">Notes</label>
              <textarea value={formData.notes} onChange={e => setFormData(f => ({ ...f, notes: e.target.value }))} rows={2} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Bukti Transfer</label>
              <input type="file" accept="*/*" onChange={e => setProofFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer" />
              {proofFile && <div className="mt-1 text-xs text-gray-500">📎 {proofFile.name}</div>}
              {!proofFile && formData.proof_url && (
                <a href={formData.proof_url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 hover:underline mt-1 block">📎 {formData.proof_name || 'View existing'}</a>
              )}
            </div>

            {/* Total summary */}
            <div className="bg-gray-50 border rounded p-2 space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-gray-500">Subtotal PO</span><span>{fmtRp(formData.po_items.reduce((s, i) => s + i.amount_paid, 0))}</span></div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500">PPN Masukan</span>
                <input type="number" value={formData.tax_amount || ''} onChange={e => handleUpdateTax('tax_amount', parseFloat(e.target.value) || 0)}
                  className="w-24 px-1 py-0.5 border rounded text-xs text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500">PPh 23 (WHT)</span>
                <input type="number" value={formData.withholding_tax || ''} onChange={e => handleUpdateTax('withholding_tax', parseFloat(e.target.value) || 0)}
                  className="w-24 px-1 py-0.5 border rounded text-xs text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
              </div>
              <div className="flex justify-between font-semibold border-t pt-1"><span>Total Bayar</span><span className="text-blue-700">{fmtRp(formData.total_amount)}</span></div>
            </div>
            <div><label className="text-xs text-gray-500">No. Faktur Pajak</label>
              <input type="text" value={formData.tax_invoice_no} onChange={e => setFormData(f => ({ ...f, tax_invoice_no: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="010.xxx-xx.xxxxxxxx" /></div>
          </div>

          {/* Right: PO selection */}
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <div className="flex items-center justify-between flex-shrink-0">
              <h3 className="font-semibold text-sm text-gray-700">
                PO Selection
                {formData.supplier && <span className="text-gray-400 font-normal text-xs ml-2">— {formData.supplier}</span>}
              </h3>
              {loadingPOs && <span className="text-xs text-gray-400">Loading POs...</span>}
            </div>

            {!formData.supplier && (
              <div className="flex-1 flex items-center justify-center text-gray-400 text-sm border-2 border-dashed rounded-lg">
                Pilih supplier dulu untuk load PO
              </div>
            )}

            {formData.supplier && availablePOs.length === 0 && !loadingPOs && (
              <div className="flex-1 flex items-center justify-center text-gray-400 text-sm border-2 border-dashed rounded-lg">
                Tidak ada PO CLOSED yang belum lunas untuk supplier ini
              </div>
            )}

            {formData.supplier && availablePOs.length > 0 && (
              <div className="overflow-y-auto flex-1" style={{ maxHeight: '440px' }}>
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-gray-100 z-10">
                    <tr>
                      <th className="border px-1 py-1 w-7 text-center">✓</th>
                      <th className="border px-1 py-1 text-left w-32">PO Number</th>
                      <th className="border px-1 py-1 text-left">Material</th>
                      <th className="border px-1 py-1 text-right w-24">PO Total</th>
                      <th className="border px-1 py-1 text-right w-24">Paid Before</th>
                      <th className="border px-1 py-1 text-right w-24">Remaining</th>
                      <th className="border px-1 py-1 text-right w-24">Amount Paid</th>
                      <th className="border px-1 py-1 text-center w-16">Pay Status</th>
                      <th className="border px-1 py-1 text-left w-28">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {availablePOs.map(po => {
                      const selected = formData.po_items.find(i => i.po_id === po.id)
                      const remaining = (po.total || 0) - (po.paid_amount || 0)
                      return (
                        <tr key={po.id} className={selected ? 'bg-blue-50' : ''}>
                          <td className="border px-1 py-0.5 text-center">
                            <input type="checkbox" checked={!!selected} onChange={e => handleTogglePO(po, e.target.checked)} className="cursor-pointer" />
                          </td>
                          <td className="border px-1 py-0.5 font-medium text-blue-700">{po.po_number}</td>
                          <td className="border px-1 py-0.5 truncate max-w-[120px]" title={po.material_item}>{po.material_item || '-'}</td>
                          <td className="border px-1 py-0.5 text-right">{fmtRp(po.total)}</td>
                          <td className="border px-1 py-0.5 text-right text-orange-600">{fmtRp(po.paid_amount || 0)}</td>
                          <td className="border px-1 py-0.5 text-right font-medium">{fmtRp(remaining)}</td>
                          <td className="border px-1 py-0.5">
                            {selected
                              ? <input type="number" value={selected.amount_paid || ''} onChange={e => handleUpdatePOAmount(po.id, parseFloat(e.target.value) || 0)}
                                  className="w-full border-0 outline-none text-xs text-right bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                              : <span className="text-gray-400 text-right block">-</span>}
                          </td>
                          <td className="border px-1 py-0.5 text-center">
                            <span className={`px-1 py-0.5 rounded text-xs ${PAYMENT_STATUS_COLORS[po.payment_status || 'UNPAID']}`}>{po.payment_status || 'UNPAID'}</span>
                          </td>
                          <td className="border px-1 py-0.5">
                            {selected
                              ? <input type="text" value={selected.notes} onChange={e => { const items = formData.po_items.map(i => i.po_id === po.id ? { ...i, notes: e.target.value } : i); setFormData(f => ({ ...f, po_items: items })) }}
                                  className="w-full border-0 outline-none text-xs bg-transparent" placeholder="notes..." />
                              : null}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </BaseDialog>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
  )
}
