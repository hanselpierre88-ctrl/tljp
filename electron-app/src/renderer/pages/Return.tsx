import { useState, useEffect, useRef } from 'react'
import { ReturnOrder, ReturnType, ReturnStatus, returnAPI } from '@/api/return'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { MoreVertical, Download, Printer } from 'lucide-react'
import * as XLSX from 'xlsx'

const STATUS_COLORS: Record<ReturnStatus, string> = {
  OPEN: 'bg-yellow-100 text-yellow-800',
  CLOSED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-red-100 text-red-800',
}

const TYPE_COLORS: Record<ReturnType, string> = {
  CUSTOMER: 'bg-blue-100 text-blue-800',
  SUPPLIER: 'bg-purple-100 text-purple-800',
}

const emptyForm = (): Omit<ReturnOrder, 'id' | 'created_at' | 'updated_at' | 'updated_by'> => ({
  return_no: '',
  return_date: new Date().toISOString().split('T')[0],
  return_type: 'CUSTOMER',
  reference_no: '',
  party_name: '',
  reason: '',
  status: 'OPEN',
  notes: '',
  items: [],
})

export const ReturnPage = () => {
  const [data, setData] = useState<ReturnOrder[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<ReturnOrder | null>(null)
  const [formData, setFormData] = useState(emptyForm())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const actionRef = useRef<HTMLDivElement>(null)

  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewHtml, setPreviewHtml] = useState('')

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

  useEffect(() => { loadData() }, [currentPage, rowsPerPage, searchQuery, dateFilter, dateFrom, dateTo, statusFilter, typeFilter])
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
        ? await returnAPI.search(searchQuery, currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined, typeFilter !== 'all' ? typeFilter : undefined)
        : await returnAPI.getAll(currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined, typeFilter !== 'all' ? typeFilter : undefined)
      setData(result.data); setTotalItems(result.total)
    } catch (e: any) { setToast({ message: `Failed to load: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  const handleOpenDialog = async (item?: ReturnOrder) => {
    if (item) {
      setEditingItem(item); setFormData({ ...item })
    } else {
      setEditingItem(null)
      const return_no = await returnAPI.generateReturnNo('CUSTOMER')
      setFormData({ ...emptyForm(), return_no })
    }
    setIsDialogOpen(true)
  }

  const handleTypeChange = async (type: ReturnType) => {
    const return_no = await returnAPI.generateReturnNo(type)
    setFormData(f => ({ ...f, return_type: type, return_no }))
  }

  const handleSave = async () => {
    if (!formData.return_no || !formData.party_name || !formData.return_date) {
      setToast({ message: 'Return No, Party Name, dan Date wajib diisi', type: 'error' }); return
    }
    try {
      if (editingItem) await returnAPI.update(editingItem.id, formData)
      else await returnAPI.create(formData)
      setIsDialogOpen(false); setEditingItem(null); loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this return record?')) return
    try { await returnAPI.delete(id); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.size || !window.confirm(`Delete ${selectedIds.size} items?`)) return
    try { await returnAPI.bulkDelete(Array.from(selectedIds)); setSelectedIds(new Set()); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleExport = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getDateRange()
      const all = await returnAPI.exportAll(searchQuery.trim() || undefined, from, to, statusFilter !== 'all' ? statusFilter : undefined, typeFilter !== 'all' ? typeFilter : undefined)
      const ws = XLSX.utils.json_to_sheet(all.map((r, i) => ({
        'NO': i + 1, 'Return No': r.return_no, 'Date': r.return_date,
        'Type': r.return_type, 'Reference No': r.reference_no,
        'Party Name': r.party_name, 'Reason': r.reason,
        'Status': r.status, 'Items': r.items.length, 'Notes': r.notes,
        'Created At': new Date(r.created_at).toLocaleDateString('id-ID'),
      })))
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Return')
      XLSX.writeFile(wb, `return_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${all.length} records`, type: 'success' })
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
  }

  const fmt = (d: string | null) => d ? new Date(d).toLocaleDateString('id-ID') : '-'

  const handlePrint = async (item: ReturnOrder) => {
    try {
      const toBase64 = async (url: string) => {
        try { const res = await fetch(url); const blob = await res.blob(); return new Promise<string>(resolve => { const r = new FileReader(); r.onloadend = () => resolve(r.result as string); r.onerror = () => resolve(''); r.readAsDataURL(blob) }) }
        catch { return '' }
      }
      const logo = await toBase64('/tljp.png')
      const { generateBacHtml } = await import('@/pdf/bac-pdf-template')
      const html = generateBacHtml({
        logo,
        company: { companyName: 'PT. TRIMA LAKSANA JAYA PRATAMA', address: 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi' },
        returnData: {
          returnNo: item.return_no,
          sourceType: item.return_type === 'CUSTOMER' ? 'SO' : 'PO',
          sourceNo: item.reference_no || '-',
          productName: item.items[0]?.product_name || '',
          productKode: item.items[0]?.product_code || '',
          qty: item.items[0]?.qty || 0,
          unit: item.items[0]?.unit || 'PCS',
          reason: item.reason,
          notes: item.notes,
          created: item.created_at,
          items: item.items.map(it => ({ product_code: it.product_code, product_name: it.product_name, qty: it.qty, unit: it.unit, reason: it.reason })),
        },
        sourceData: {
          customer: item.return_type === 'CUSTOMER' ? item.party_name : undefined,
          supplier: item.return_type === 'SUPPLIER' ? item.party_name : undefined,
        },
      })
      setPreviewHtml(html); setPreviewOpen(true)
    } catch (e: any) { setToast({ message: `Print failed: ${e.message}`, type: 'error' }) }
  }

  return (
    <TableLayout
      title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex-1 min-w-0">
            <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search Return No, Party, Reference..." />
          </div>
          <select value={typeFilter} onChange={e => { setTypeFilter(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32">
            <option value="all">All Types</option>
            <option value="CUSTOMER">Customer</option>
            <option value="SUPPLIER">Supplier</option>
          </select>
          <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32">
            <option value="all">All Status</option>
            <option value="OPEN">Open</option>
            <option value="CLOSED">Closed</option>
            <option value="CANCELLED">Cancelled</option>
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
              <th className="w-32">RETURN NO</th>
              <th className="w-20">DATE</th>
              <th className="w-20">TYPE</th>
              <th className="w-28">REFERENCE NO</th>
              <th className="w-40">PARTY NAME</th>
              <th className="w-12">ITEMS</th>
              <th className="w-40">REASON</th>
              <th className="w-16">STATUS</th>
              <th className="w-20">CREATED</th>
              <th className="w-14">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id}>
                <td className="w-8"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={e => { const s = new Set(selectedIds); e.target.checked ? s.add(item.id) : s.delete(item.id); setSelectedIds(s) }} className="cursor-pointer" /></td>
                <td className="w-7 text-xs">{startIndex + index + 1}</td>
                <td className="w-32 truncate text-xs font-medium text-blue-700" title={item.return_no}>{item.return_no}</td>
                <td className="w-20 text-xs">{fmt(item.return_date)}</td>
                <td className="w-20"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${TYPE_COLORS[item.return_type]}`}>{item.return_type}</span></td>
                <td className="w-28 truncate text-xs" title={item.reference_no}>{item.reference_no || '-'}</td>
                <td className="w-40 truncate text-xs font-medium" title={item.party_name}>{item.party_name}</td>
                <td className="w-12 text-center text-xs">{item.items?.length || 0}</td>
                <td className="w-40 truncate text-xs" title={item.reason}>{item.reason || '-'}</td>
                <td className="w-16"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[item.status]}`}>{item.status}</span></td>
                <td className="w-20 text-xs">{fmt(item.created_at)}</td>
                <td className="w-14">
                  <div className="relative" ref={openActionId === item.id ? actionRef : null}>
                    <button onClick={() => setOpenActionId(openActionId === item.id ? null : item.id)} className="p-1 rounded hover:bg-gray-100 border border-gray-300"><MoreVertical size={14} /></button>
                    {openActionId === item.id && (
                      <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[130px]">
                        <button onClick={() => { handleOpenDialog(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50">Edit</button>
                        <button onClick={() => { handlePrint(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-purple-50 text-purple-700">🖨️ Print BAC</button>
                        {item.status === 'OPEN' && (
                          <button onClick={async () => { await returnAPI.update(item.id, { status: 'CLOSED' }); loadData(); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 text-green-700">✓ Close</button>
                        )}
                        {item.status === 'OPEN' && (
                          <button onClick={async () => { await returnAPI.update(item.id, { status: 'CANCELLED' }); loadData(); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-orange-50 text-orange-600">✕ Cancel</button>
                        )}
                        <button onClick={() => { handleDelete(item.id); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600">Delete</button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {emptyRows.map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-6">{Array(12).fill(null).map((_, i) => <td key={i}>&nbsp;</td>)}</tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && !isLoading && <div className="text-center py-8 text-gray-500">No return records found</div>}
      </div>

      {/* Add / Edit Dialog */}
      <BaseDialog
        isOpen={isDialogOpen}
        title={editingItem ? `Edit Return — ${editingItem.return_no}` : 'Add Return'}
        onClose={() => { setIsDialogOpen(false); setEditingItem(null) }}
        maxWidth="max-w-5xl"
        actions={
          <>
            <button onClick={() => { setIsDialogOpen(false); setEditingItem(null) }} className="btn btn-secondary">Cancel</button>
            <button onClick={handleSave} className="btn btn-primary">Save</button>
          </>
        }
      >
        <div className="flex gap-4">
          {/* Left: header info */}
          <div className="space-y-2 w-52 flex-shrink-0">
            <h3 className="font-semibold text-sm text-gray-700">Return Info</h3>
            <div>
              <label className="text-xs text-gray-500">Return Type</label>
              <select
                value={formData.return_type}
                onChange={e => { if (!editingItem) handleTypeChange(e.target.value as ReturnType); else setFormData(f => ({ ...f, return_type: e.target.value as ReturnType })) }}
                className="w-full px-2 py-1 border rounded text-xs bg-white"
              >
                <option value="CUSTOMER">Customer Return</option>
                <option value="SUPPLIER">Supplier Return</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500">Return No</label>
              <input type="text" value={formData.return_no} onChange={e => setFormData(f => ({ ...f, return_no: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
            <div>
              <label className="text-xs text-gray-500">Return Date</label>
              <input type="date" value={formData.return_date} onChange={e => setFormData(f => ({ ...f, return_date: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
            <div>
              <label className="text-xs text-gray-500">{formData.return_type === 'CUSTOMER' ? 'Customer Name' : 'Supplier Name'}</label>
              <input type="text" value={formData.party_name} onChange={e => setFormData(f => ({ ...f, party_name: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="Party name..." />
            </div>
            <div>
              <label className="text-xs text-gray-500">{formData.return_type === 'CUSTOMER' ? 'SO / Invoice No' : 'PO No'}</label>
              <input type="text" value={formData.reference_no} onChange={e => setFormData(f => ({ ...f, reference_no: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="Reference number..." />
            </div>
            <div>
              <label className="text-xs text-gray-500">Reason</label>
              <input type="text" value={formData.reason} onChange={e => setFormData(f => ({ ...f, reason: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="Return reason..." />
            </div>
            <div>
              <label className="text-xs text-gray-500">Status</label>
              <select value={formData.status} onChange={e => setFormData(f => ({ ...f, status: e.target.value as ReturnStatus }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                <option value="OPEN">OPEN</option>
                <option value="CLOSED">CLOSED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500">Notes</label>
              <textarea value={formData.notes} onChange={e => setFormData(f => ({ ...f, notes: e.target.value }))} rows={3} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
          </div>

          {/* Right: items table */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-sm text-gray-700">Items <span className="text-gray-400 font-normal text-xs">({formData.items.length})</span></h3>
              <button type="button"
                onClick={() => setFormData(f => ({ ...f, items: [...f.items, { product_code: '', product_name: '', qty: 0, unit: 'PCS', reason: '' }] }))}
                className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">+ Add Item</button>
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: '440px' }}>
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-gray-100 z-10">
                  <tr>
                    <th className="border px-1 py-1 text-left w-20">Code</th>
                    <th className="border px-1 py-1 text-left">Product Name</th>
                    <th className="border px-1 py-1 text-center w-16">Qty</th>
                    <th className="border px-1 py-1 text-center w-12">Unit</th>
                    <th className="border px-1 py-1 text-left w-36">Reason</th>
                    <th className="border px-1 py-1 w-6"></th>
                  </tr>
                </thead>
                <tbody>
                  {formData.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="border px-1 py-0.5">
                        <input type="text" value={item.product_code} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], product_code: e.target.value }; setFormData(f => ({ ...f, items })) }} className="w-full border-0 outline-none text-xs" placeholder="Code" />
                      </td>
                      <td className="border px-1 py-0.5">
                        <input type="text" value={item.product_name} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], product_name: e.target.value }; setFormData(f => ({ ...f, items })) }} className="w-full border-0 outline-none text-xs" placeholder="Product name" />
                      </td>
                      <td className="border px-1 py-0.5">
                        <input type="number" value={item.qty || ''} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], qty: parseInt(e.target.value) || 0 }; setFormData(f => ({ ...f, items })) }} className="w-full border-0 outline-none text-xs text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                      </td>
                      <td className="border px-1 py-0.5">
                        <input type="text" value={item.unit} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], unit: e.target.value }; setFormData(f => ({ ...f, items })) }} className="w-full border-0 outline-none text-xs text-center" />
                      </td>
                      <td className="border px-1 py-0.5">
                        <input type="text" value={item.reason} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], reason: e.target.value }; setFormData(f => ({ ...f, items })) }} className="w-full border-0 outline-none text-xs" placeholder="Item reason" />
                      </td>
                      <td className="border px-1 py-0.5 text-center">
                        <button type="button" onClick={() => setFormData(f => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))} className="text-red-500 hover:text-red-700 font-bold text-xs">✕</button>
                      </td>
                    </tr>
                  ))}
                  {formData.items.length === 0 && (
                    <tr><td colSpan={6} className="border px-2 py-6 text-center text-gray-400">No items yet — click "+ Add Item"</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </BaseDialog>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* BAC Preview */}
      {previewOpen && (
        <div className="fixed inset-0 z-[9999] bg-black bg-opacity-60 flex flex-col">
          <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
            <span className="font-semibold text-sm">BAC Preview</span>
            <div className="flex items-center gap-3">
              <button onClick={() => { const iframe = document.getElementById('bac-preview-iframe') as HTMLIFrameElement; iframe?.contentWindow?.print() }} className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 flex items-center gap-2"><Printer size={14} /> Print</button>
              <button onClick={() => { setPreviewOpen(false); setPreviewHtml('') }} className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500">✕ Close</button>
            </div>
          </div>
          <div className="flex-1 overflow-auto bg-gray-700 flex justify-center py-4">
            <iframe id="bac-preview-iframe" srcDoc={previewHtml} className="bg-white shadow-2xl" style={{ width: '210mm', height: '297mm', border: 'none' }} title="BAC Preview" />
          </div>
        </div>
      )}
    </TableLayout>
  )
}
