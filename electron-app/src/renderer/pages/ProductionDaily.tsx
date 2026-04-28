import { useState, useEffect, useRef } from 'react'
import { ProductionDaily, productionDailyAPI } from '@/api/productionDaily'
import { workOrderAPI } from '@/api/workOrder'
import { productPackagingAPI } from '@/api/productPackaging'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { MoreVertical, Download, Upload, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

const emptyForm = (): Omit<ProductionDaily, 'id' | 'created_at' | 'updated_at' | 'updated_by'> => ({
  spk_no: '', product_code: '', product_name: '', target_qty: 0, unit: 'PCS',
  production_date: new Date().toISOString().split('T')[0],
  start_prod: null, end_prod: null, status: 'OPEN',
  shift_1: 0, shift_2: 0, shift_3: 0,
  wip_cutting: 0, wip_slitter: 0, wip_die_cut: 0, wip_central_rotary: 0,
  wip_long_way: 0, wip_sablon: 0, wip_stitching: 0,
  result_fg: 0, result_file_url: null, notes: '',
})

export const ProductionDailyPage = () => {
  const [data, setData] = useState<ProductionDaily[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<ProductionDaily | null>(null)
  const [formData, setFormData] = useState(emptyForm())
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewHtml, setPreviewHtml] = useState('')
  const [resultViewOpen, setResultViewOpen] = useState(false)
  const [resultViewUrl, setResultViewUrl] = useState('')
  const [resultUploadOpen, setResultUploadOpen] = useState(false)
  const [resultUploadItem, setResultUploadItem] = useState<ProductionDaily | null>(null)
  const [resultFile, setResultFile] = useState<File | null>(null)
  const [resultUploading, setResultUploading] = useState(false)
  const [prevResultFg, setPrevResultFg] = useState(0)
  const [workOrders, setWorkOrders] = useState<any[]>([])
  const [products, setProducts] = useState<any[]>([])
  const [spkSearch, setSpkSearch] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const [showSpkDropdown, setShowSpkDropdown] = useState(false)
  const [showProductDropdown, setShowProductDropdown] = useState(false)
  const actionRef = useRef<HTMLDivElement>(null)

  const totalPages = Math.ceil(totalItems / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems)
  const emptyRows = Array(Math.max(0, rowsPerPage - data.length)).fill(null)

  useEffect(() => { loadData() }, [currentPage, rowsPerPage, searchQuery, dateFilter, dateFrom, dateTo])
  useEffect(() => {
    workOrderAPI.getAll(1, 10000).then(r => setWorkOrders(r.data)).catch(() => {})
    productPackagingAPI.getAll(1, 10000).then(r => setProducts(r.data)).catch(() => {})
  }, [])
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (actionRef.current && !actionRef.current.contains(e.target as Node)) setOpenActionId(null)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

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

  const loadData = async () => {
    try {
      setIsLoading(true)
      const { from, to } = getDateRange()
      const result = searchQuery.trim()
        ? await productionDailyAPI.search(searchQuery, currentPage, rowsPerPage, from, to)
        : await productionDailyAPI.getAll(currentPage, rowsPerPage, from, to)
      setData(result.data); setTotalItems(result.total)
    } catch (e: any) { setToast({ message: `Failed to load: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  const handleExport = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getDateRange()
      const all = searchQuery.trim()
        ? await productionDailyAPI.search(searchQuery, 1, 99999, from, to)
        : await productionDailyAPI.getAll(1, 99999, from, to)
      const ws = XLSX.utils.json_to_sheet(all.data.map((item, i) => ({
        'NO': i+1, 'SPK No': item.spk_no, 'Product Code': item.product_code,
        'Product Name': item.product_name, 'Target Qty': item.target_qty, 'Unit': item.unit,
        'Production Date': item.production_date, 'Shift 1': item.shift_1, 'Shift 2': item.shift_2, 'Shift 3': item.shift_3,
        'WIP Cutting': item.wip_cutting, 'WIP Slitter': item.wip_slitter, 'WIP Die Cut': item.wip_die_cut,
        'WIP Central Rotary': item.wip_central_rotary, 'WIP Long Way': item.wip_long_way,
        'WIP Sablon': item.wip_sablon, 'WIP Stitching': item.wip_stitching,
        'Result FG': item.result_fg, 'Notes': item.notes,
      })))
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Production Daily')
      XLSX.writeFile(wb, `production_daily_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${all.data.length} records`, type: 'success' })
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setIsImporting(true); setIsImportDialogOpen(false)
    setToast({ message: 'Importing...', type: 'info' })
    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const bytes = new Uint8Array(event.target?.result as ArrayBuffer)
        const wb = XLSX.read(bytes, { type: 'array' })
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }) as any[]
        const getF = (row: any, ...keys: string[]) => { for (const k of keys) { if (row[k] !== undefined && row[k] !== '') return row[k] } return '' }
        const valid = rows.filter(r => getF(r, 'SPK No', 'spk_no').toString().trim() !== '')
        let success = 0, failed = 0
        for (let i = 0; i < valid.length; i += 10) {
          const results = await Promise.allSettled(valid.slice(i, i+10).map(row => productionDailyAPI.create({
            spk_no: getF(row, 'SPK No', 'spk_no').toString().trim(),
            product_code: getF(row, 'Product Code', 'product_code') || '',
            product_name: getF(row, 'Product Name', 'product_name') || '',
            target_qty: parseInt(getF(row, 'Target Qty', 'target_qty') || 0),
            unit: getF(row, 'Unit', 'unit') || 'PCS',
            production_date: getF(row, 'Production Date', 'production_date') || new Date().toISOString().split('T')[0],
            start_prod: getF(row, 'Start Prod', 'start_prod') || null,
            end_prod: getF(row, 'End Prod', 'end_prod') || null,
            status: getF(row, 'Status', 'status') || 'OPEN',
            shift_1: parseInt(getF(row, 'Shift 1', 'shift_1') || 0),
            shift_2: parseInt(getF(row, 'Shift 2', 'shift_2') || 0),
            shift_3: parseInt(getF(row, 'Shift 3', 'shift_3') || 0),
            wip_cutting: parseInt(getF(row, 'WIP Cutting', 'wip_cutting') || 0),
            wip_slitter: parseInt(getF(row, 'WIP Slitter', 'wip_slitter') || 0),
            wip_die_cut: parseInt(getF(row, 'WIP Die Cut', 'wip_die_cut') || 0),
            wip_central_rotary: parseInt(getF(row, 'WIP Central Rotary', 'wip_central_rotary') || 0),
            wip_long_way: parseInt(getF(row, 'WIP Long Way', 'wip_long_way') || 0),
            wip_sablon: parseInt(getF(row, 'WIP Sablon', 'wip_sablon') || 0),
            wip_stitching: parseInt(getF(row, 'WIP Stitching', 'wip_stitching') || 0),
            result_fg: parseInt(getF(row, 'Result FG', 'result_fg') || 0),
            result_file_url: null,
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

  const handleOpenDialog = (item?: ProductionDaily) => {
    if (item) {
      setEditingItem(item)
      setFormData({ ...item })
      setPrevResultFg(item.result_fg || 0)
    } else {
      setEditingItem(null)
      setFormData(emptyForm())
      setPrevResultFg(0)
    }
    setSpkSearch('')
    setProductSearch('')
    setShowSpkDropdown(false)
    setShowProductDropdown(false)
    setIsDialogOpen(true)
  }

  const handleSelectSPK = (wo: any) => {
    setFormData(f => ({
      ...f,
      spk_no: wo.work_order_number,
      product_code: wo.product_code || '',
      product_name: wo.product_name || '',
      target_qty: wo.quantity || 0,
      unit: wo.unit || 'PCS',
      start_prod: wo.schedule_start ? wo.schedule_start.split('T')[0] : null,
      end_prod: wo.schedule_end ? wo.schedule_end.split('T')[0] : null,
    }))
    setSpkSearch('')
    setShowSpkDropdown(false)
  }

  const handleSelectProduct = (p: any) => {
    setFormData(f => ({
      ...f,
      product_code: p.product_code,
      product_name: p.product_name,
      unit: p.unit || 'PCS',
    }))
    setProductSearch('')
    setShowProductDropdown(false)
  }

  const handleSave = async () => {
    if (!formData.spk_no || !formData.production_date) {
      setToast({ message: 'SPK No dan Production Date wajib diisi', type: 'error' }); return
    }
    try {
      const newResultFg = formData.result_fg || 0
      const delta = newResultFg - prevResultFg
      // Auto-close jika result_fg >= target_qty
      const updatedForm = {
        ...formData,
        status: newResultFg > 0 && newResultFg >= (formData.target_qty || 0) ? 'CLOSED' : formData.status,
      }
      if (editingItem) await productionDailyAPI.update(editingItem.id, updatedForm)
      else await productionDailyAPI.create(updatedForm)
      // Trigger inventory_product receive jika result_fg bertambah
      if (delta > 0 && formData.product_code) {
        try {
          const { supabase } = await import('@/services/supabase')
          const { data: existing } = await supabase.from('inventory_product').select('id, receive_po_grn').eq('product_code', formData.product_code).maybeSingle()
          if (existing) {
            await supabase.from('inventory_product').update({ receive_po_grn: (existing.receive_po_grn || 0) + delta, updated_at: new Date().toISOString(), updated_by: 'System' }).eq('id', existing.id)
          } else {
            await supabase.from('inventory_product').insert([{ product_code: formData.product_code, product_name: formData.product_name, customer_name: '', description: '', category: '', unit: formData.unit || 'PCS', price: 0, stock_p1: 0, stock_p2: 0, receive_po_grn: delta, outgoing_production: 0, warning_stock: 0, return_stock: 0, updated_at: new Date().toISOString(), updated_by: 'System' }])
          }
        } catch (e) { console.error('Inventory trigger failed:', e) }
      }
      setIsDialogOpen(false); setEditingItem(null); loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handlePrintWO = async (item: ProductionDaily) => {
    try {
      const { workOrderAPI } = await import('@/api/workOrder')
      const woList = await workOrderAPI.getAll(1, 1000)
      const wo = woList.data.find(w => w.work_order_number === item.spk_no)
      if (!wo) { setToast({ message: 'WO data tidak ditemukan', type: 'error' }); return }
      const toBase64 = async (url: string) => {
        try { const res = await fetch(url); const blob = await res.blob(); return new Promise<string>(resolve => { const r = new FileReader(); r.onloadend = () => resolve(r.result as string); r.onerror = () => resolve(''); r.readAsDataURL(blob) }) }
        catch { return '' }
      }
      const logo = await toBase64('/tljp.png')
      const { generateWOHtml } = await import('@/pdf/wo-pdf-template')
      const html = generateWOHtml({
        logo,
        company: { companyName: 'PT. TRIMA LAKSANA JAYA PRATAMA', address: 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi' },
        wo: { id: wo.work_order_number, soNo: wo.order_number, customer: wo.customer_name, product: wo.product_name, kode: wo.product_code, unit: 'PCS', qty: wo.quantity, status: wo.status, createdAt: wo.created_at, docs: { scheduleDate: wo.schedule_start || undefined, scheduleEndDate: wo.schedule_end || undefined } },
        so: { soNo: wo.order_number, customer: wo.customer_name },
      })
      setPreviewHtml(html); setPreviewOpen(true)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleResultUploadSave = async () => {
    if (!resultUploadItem) return
    try {
      setResultUploading(true)
      let result_file_url = resultUploadItem.result_file_url || ''
      if (resultFile) {
        const { supabase } = await import('@/services/supabase')
        const ext = resultFile.name.split('.').pop()
        const path = `results/${resultUploadItem.spk_no}_${Date.now()}.${ext}`
        const { error: upErr } = await supabase.storage.from('purchase-docs').upload(path, resultFile, { upsert: true })
        if (upErr) throw upErr
        const { data: urlData } = supabase.storage.from('purchase-docs').getPublicUrl(path)
        result_file_url = urlData.publicUrl
      }
      await productionDailyAPI.update(resultUploadItem.id, { result_file_url: result_file_url || undefined })
      setResultUploadOpen(false); setResultUploadItem(null); setResultFile(null); loadData()
      setToast({ message: 'Result saved', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setResultUploading(false) }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this record?')) return
    try { await productionDailyAPI.delete(id); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const f = (key: keyof typeof formData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFormData({ ...formData, [key]: e.target.type === 'number' ? parseInt(e.target.value) || 0 : e.target.value })

  return (
    <TableLayout
      title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className="font-bold text-gray-800 whitespace-nowrap text-sm">Production Daily</span>
          <div className="flex-1 min-w-0">
            <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search SPK No, Product Code, Product Name..." />
          </div>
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
          <button onClick={() => setIsImportDialogOpen(true)} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap"><Upload size={18} /> Import</button>
        </>
      }
      pagination={<Pagination currentPage={currentPage} totalPages={totalPages} totalItems={totalItems} startIndex={startIndex} endIndex={endIndex} onPageChange={setCurrentPage} />}
    >
      <div className="table-container">
        <table className="table table-fixed w-full">
          <thead>
            <tr>
              <th className="w-8">NO</th>
              <th className="w-28">SPK NO</th>
              <th className="w-20">PRODUCT CODE</th>
              <th className="w-32">PRODUCT NAME</th>
              <th className="w-14">TARGET</th>
              <th className="w-10">UNIT</th>
              <th className="w-24">DATE</th>
              <th className="w-20">START PROD</th>
              <th className="w-20">END PROD</th>
              <th className="w-14">STATUS</th>
              <th className="w-14">CUTTING</th>
              <th className="w-14">SLITTER</th>
              <th className="w-14">DIE CUT</th>
              <th className="w-16">C.ROTARY</th>
              <th className="w-14">L.WAY</th>
              <th className="w-14">SABLON</th>
              <th className="w-16">STITCHING</th>
              <th className="w-14">RESULT FG</th>
              <th className="w-20">NOTES</th>
              <th className="w-16">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id}>
                <td className="w-8 text-xs">{startIndex + index + 1}</td>
                <td className="w-28 truncate text-xs font-medium text-blue-700" title={item.spk_no}>{item.spk_no}</td>
                <td className="w-20 truncate text-xs">{item.product_code}</td>
                <td className="w-32 truncate text-xs" title={item.product_name}>{item.product_name}</td>
                <td className="w-14 text-right text-xs">{item.target_qty?.toLocaleString('id-ID')}</td>
                <td className="w-10 text-xs">{item.unit}</td>
                <td className="w-24 text-xs">{item.production_date ? new Date(item.production_date).toLocaleDateString('id-ID') : '-'}</td>
                <td className="w-20 text-xs">{item.start_prod ? new Date(item.start_prod).toLocaleDateString('id-ID') : '-'}</td>
                <td className="w-20 text-xs">{item.end_prod ? new Date(item.end_prod).toLocaleDateString('id-ID') : '-'}</td>
                <td className="w-14"><span className={`px-1 py-0.5 rounded text-xs font-medium ${item.status === 'CLOSED' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>{item.status || 'OPEN'}</span></td>
                <td className="w-14 text-right text-xs">{item.wip_cutting}</td>
                <td className="w-14 text-right text-xs">{item.wip_slitter}</td>
                <td className="w-14 text-right text-xs">{item.wip_die_cut}</td>
                <td className="w-16 text-right text-xs">{item.wip_central_rotary}</td>
                <td className="w-14 text-right text-xs">{item.wip_long_way}</td>
                <td className="w-14 text-right text-xs">{item.wip_sablon}</td>
                <td className="w-16 text-right text-xs">{item.wip_stitching}</td>
                <td className="w-14 text-right text-xs font-semibold text-green-700">{item.result_fg}</td>
                <td className="w-20 truncate text-xs" title={item.notes}>{item.notes}</td>
                <td className="w-14">
                  <div className="relative" ref={openActionId === item.id ? actionRef : null}>
                    <button onClick={() => setOpenActionId(openActionId === item.id ? null : item.id)} className="p-1 rounded hover:bg-gray-100 border border-gray-300"><MoreVertical size={14} /></button>
                    {openActionId === item.id && (
                      <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[140px]">
                        <button onClick={() => { handleOpenDialog(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50">Edit</button>
                        <button onClick={() => { handlePrintWO(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-purple-50 text-purple-700">🖨️ Print WO</button>
                        {item.result_file_url && <button onClick={() => { setResultViewUrl(item.result_file_url!); setResultViewOpen(true); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 text-blue-700">📄 View Result</button>}
                        <button onClick={() => { setResultUploadItem(item); setResultFile(null); setResultUploadOpen(true); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 text-green-700">💾 Save Result</button>
                        <button onClick={() => { handleDelete(item.id); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600">Delete</button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {emptyRows.map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-6">{Array(20).fill(null).map((_, i) => <td key={i}>&nbsp;</td>)}</tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && !isLoading && <div className="text-center py-8 text-gray-500">No data found</div>}
      </div>

      {/* Add/Edit Dialog */}
      <BaseDialog isOpen={isDialogOpen} title={editingItem ? 'Edit Production Daily' : 'Add Production Daily'}
        onClose={() => { setIsDialogOpen(false); setEditingItem(null) }} maxWidth="max-w-4xl"
        actions={<><button onClick={() => { setIsDialogOpen(false); setEditingItem(null) }} className="btn btn-secondary">Cancel</button><button onClick={handleSave} className="btn btn-primary">Save</button></>}
      >
        <div className="grid grid-cols-2 gap-4">
          {/* Left column */}
          <div className="space-y-2">
            <h3 className="font-semibold text-sm text-gray-700">Production Info</h3>

            {/* SPK No with search */}
            <div className="relative">
              <label className="text-xs text-gray-500">SPK No</label>
              <input type="text" placeholder="Cari atau ketik SPK No..."
                value={showSpkDropdown ? spkSearch : formData.spk_no}
                onFocus={() => { setSpkSearch(''); setShowSpkDropdown(true) }}
                onChange={e => {
                  setSpkSearch(e.target.value)
                  setFormData({ ...formData, spk_no: e.target.value })
                  setShowSpkDropdown(true)
                }}
                onBlur={() => setTimeout(() => setShowSpkDropdown(false), 150)}
                className="w-full px-2 py-1 border rounded text-xs" />
              {showSpkDropdown && (
                <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-40 overflow-y-auto">
                  {workOrders
                    .filter(wo => !spkSearch || wo.work_order_number?.toLowerCase().includes(spkSearch.toLowerCase()) || wo.product_name?.toLowerCase().includes(spkSearch.toLowerCase()))
                    .slice(0, 10)
                    .map(wo => (
                      <button key={wo.id} onMouseDown={() => handleSelectSPK(wo)}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b last:border-0">
                        <span className="font-medium">{wo.work_order_number}</span>
                        <span className="text-gray-500 ml-2">{wo.product_name}</span>
                      </button>
                    ))}
                  {workOrders.filter(wo => !spkSearch || wo.work_order_number?.toLowerCase().includes(spkSearch.toLowerCase())).length === 0 && (
                    <div className="px-3 py-2 text-xs text-gray-400">Tidak ada SPK — ketik manual</div>
                  )}
                </div>
              )}
            </div>

            {/* Product Code + Name with search */}
            <div className="relative">
              <label className="text-xs text-gray-500">Product Code / Name</label>
              <input type="text" placeholder="Cari atau ketik product..."
                value={showProductDropdown ? productSearch : `${formData.product_code}${formData.product_name ? ' — ' + formData.product_name : ''}`}
                onFocus={() => { setProductSearch(''); setShowProductDropdown(true) }}
                onChange={e => {
                  setProductSearch(e.target.value)
                  setFormData({ ...formData, product_code: e.target.value, product_name: '' })
                  setShowProductDropdown(true)
                }}
                onBlur={() => setTimeout(() => setShowProductDropdown(false), 150)}
                className="w-full px-2 py-1 border rounded text-xs" />
              {showProductDropdown && (
                <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-40 overflow-y-auto">
                  {products
                    .filter(p => !productSearch || p.product_code?.toLowerCase().includes(productSearch.toLowerCase()) || p.product_name?.toLowerCase().includes(productSearch.toLowerCase()))
                    .slice(0, 10)
                    .map(p => (
                      <button key={p.id} onMouseDown={() => handleSelectProduct(p)}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b last:border-0">
                        <span className="font-medium">{p.product_code}</span>
                        <span className="text-gray-500 ml-2">{p.product_name}</span>
                      </button>
                    ))}
                  {products.filter(p => !productSearch || p.product_code?.toLowerCase().includes(productSearch.toLowerCase()) || p.product_name?.toLowerCase().includes(productSearch.toLowerCase())).length === 0 && (
                    <div className="px-3 py-2 text-xs text-gray-400">Tidak ada — ketik manual</div>
                  )}
                </div>
              )}
            </div>
            {/* Manual override fields */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-gray-500">Product Code (manual)</label>
                <input type="text" value={formData.product_code} onChange={f('product_code')} className="w-full px-2 py-1 border rounded text-xs bg-gray-50" />
              </div>
              <div>
                <label className="text-xs text-gray-500">Product Name (manual)</label>
                <input type="text" value={formData.product_name} onChange={f('product_name')} className="w-full px-2 py-1 border rounded text-xs bg-gray-50" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-gray-500">Target Qty</label>
                <input type="number" value={formData.target_qty || ''} onChange={f('target_qty')} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
              <div>
                <label className="text-xs text-gray-500">Unit</label>
                <input type="text" value={formData.unit} onChange={f('unit')} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
            </div>
            <div>
              <label className="text-xs text-gray-500">Production Date</label>
              <input type="date" value={formData.production_date} onChange={f('production_date')} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-gray-500">Start Production</label>
                <input type="date" value={formData.start_prod || ''} onChange={e => setFormData({ ...formData, start_prod: e.target.value || null })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
              <div>
                <label className="text-xs text-gray-500">End Production</label>
                <input type="date" value={formData.end_prod || ''} onChange={e => setFormData({ ...formData, end_prod: e.target.value || null })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
            </div>
            <div>
              <label className="text-xs text-gray-500">Status</label>
              <select value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })} className="w-full px-2 py-1 border rounded text-xs bg-white">
                <option value="OPEN">OPEN</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
            <h3 className="font-semibold text-sm text-gray-700 pt-2">Shift</h3>
            <div className="grid grid-cols-3 gap-2">
              {(['shift_1','shift_2','shift_3'] as const).map((s, i) => (
                <div key={s}>
                  <label className="text-xs text-gray-500">Shift {i+1}</label>
                  <input type="number" value={formData[s] || ''} onChange={f(s)} className="w-full px-2 py-1 border rounded text-xs" />
                </div>
              ))}
            </div>

            <div>
              <label className="text-xs text-gray-500">Notes</label>
              <textarea value={formData.notes} onChange={f('notes')} rows={2} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
          </div>

          {/* Right column */}
          <div className="space-y-2">
            <h3 className="font-semibold text-sm text-gray-700">Work In Progress (WIP)</h3>
            {([
              ['wip_cutting', 'Cutting'],
              ['wip_slitter', 'Slitter'],
              ['wip_die_cut', 'Die Cut'],
              ['wip_central_rotary', 'Central Rotary'],
              ['wip_long_way', 'Long Way'],
              ['wip_sablon', 'Sablon'],
              ['wip_stitching', 'Stitching'],
            ] as [keyof typeof formData, string][]).map(([key, label]) => (
              <div key={key}>
                <label className="text-xs text-gray-500">{label}</label>
                <input type="number" value={(formData[key] as number) || ''} onChange={f(key)} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
            ))}

            <div className="pt-2 border-t">
              <label className="text-xs font-semibold text-gray-700">Result FG</label>
              <input type="number" value={formData.result_fg || ''} onChange={f('result_fg')} className="w-full px-2 py-1 border-2 border-green-400 rounded text-xs font-semibold" />
            </div>
          </div>
        </div>
      </BaseDialog>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Print WO Preview */}
      {previewOpen && (
        <div className="fixed inset-0 z-[9999] bg-black bg-opacity-60 flex flex-col">
          <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
            <span className="font-semibold text-sm">WO Preview</span>
            <div className="flex items-center gap-3">
              <button onClick={() => { const iframe = document.getElementById('prod-wo-iframe') as HTMLIFrameElement; iframe?.contentWindow?.print() }} className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">🖨️ Print</button>
              <button onClick={() => { setPreviewOpen(false); setPreviewHtml('') }} className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500">✕ Close</button>
            </div>
          </div>
          <iframe id="prod-wo-iframe" srcDoc={previewHtml} className="flex-1 w-full bg-white" title="WO Preview" />
        </div>
      )}

      {/* View Result */}
      {resultViewOpen && resultViewUrl && (
        <div className="fixed inset-0 z-[9999] bg-black bg-opacity-70 flex flex-col">
          <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
            <span className="font-semibold text-sm">📄 Result Document</span>
            <div className="flex items-center gap-3">
              <a href={resultViewUrl} target="_blank" rel="noreferrer" className="px-4 py-1.5 bg-green-600 text-white rounded text-sm hover:bg-green-700">⬇️ Download</a>
              <button onClick={() => { setResultViewOpen(false); setResultViewUrl('') }} className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500">✕ Close</button>
            </div>
          </div>
          {resultViewUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i)
            ? <div className="flex-1 flex items-center justify-center bg-gray-800 p-4"><img src={resultViewUrl} alt="Result" className="max-h-full max-w-full object-contain rounded shadow-lg" /></div>
            : <iframe src={resultViewUrl} className="flex-1 w-full bg-white" title="Result" />}
        </div>
      )}

      {/* Save Result Upload */}
      <BaseDialog isOpen={resultUploadOpen} title="Save Result Document" onClose={() => { setResultUploadOpen(false); setResultUploadItem(null); setResultFile(null) }}
        actions={<><button onClick={() => { setResultUploadOpen(false); setResultUploadItem(null); setResultFile(null) }} className="btn btn-secondary">Cancel</button><button onClick={handleResultUploadSave} className="btn btn-primary" disabled={resultUploading}>{resultUploading ? 'Uploading...' : 'Save'}</button></>}
      >
        <div className="space-y-3">
          {resultUploadItem && <div className="bg-gray-50 p-3 rounded text-xs text-gray-600"><div className="font-semibold">{resultUploadItem.spk_no}</div><div>{resultUploadItem.product_name}</div></div>}
          <div>
            <label className="text-sm font-semibold text-gray-800">Upload Result File</label>
            <input type="file" accept="image/*,.pdf" onChange={e => setResultFile(e.target.files?.[0] || null)} className="w-full px-3 py-2 border rounded-lg text-sm mt-1" />
            {resultFile && <p className="text-xs text-blue-600 mt-1">📎 {resultFile.name}</p>}
            {!resultFile && resultUploadItem?.result_file_url && <p className="text-xs text-green-600 mt-1">✅ File sudah ada — upload baru untuk mengganti</p>}
          </div>
        </div>
      </BaseDialog>

      {/* Import Dialog */}
      <BaseDialog isOpen={isImportDialogOpen} title="Import Production Daily" onClose={() => setIsImportDialogOpen(false)}
        actions={<>
          <button onClick={() => { const ws = XLSX.utils.json_to_sheet([{ 'SPK No': 'SPK/260422/00001', 'Product Code': 'KRT001', 'Product Name': 'BOX A', 'Target Qty': 500, 'Unit': 'PCS', 'Production Date': '2026-04-22', 'Shift 1': 100, 'Shift 2': 100, 'Shift 3': 0, 'WIP Cutting': 0, 'WIP Slitter': 0, 'WIP Die Cut': 0, 'WIP Central Rotary': 0, 'WIP Long Way': 0, 'WIP Sablon': 0, 'WIP Stitching': 0, 'Result FG': 200, 'Notes': '' }]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Template'); XLSX.writeFile(wb, 'production_daily_template.xlsx') }} className="btn btn-secondary flex items-center gap-2"><FileDown size={18} /> Template</button>
          <button onClick={() => setIsImportDialogOpen(false)} className="btn btn-secondary">Cancel</button>
          <button onClick={() => { const fi = document.getElementById('prod-import-file') as HTMLInputElement; if (fi?.files?.[0]) handleImport({ target: fi } as any); else setToast({ message: 'Select a file first', type: 'error' }) }} className="btn btn-primary" disabled={isImporting}>{isImporting ? 'Importing...' : 'Import'}</button>
        </>}
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">Upload Excel (.xlsx) dengan kolom: SPK No, Product Code, Product Name, Target Qty, Unit, Production Date, Shift 1, Shift 2, Shift 3, WIP Cutting, WIP Slitter, WIP Die Cut, WIP Central Rotary, WIP Long Way, WIP Sablon, WIP Stitching, Result FG, Notes</p>
          <input id="prod-import-file" type="file" accept=".xlsx,.xls" className="w-full px-3 py-2 border rounded-lg" />
        </div>
      </BaseDialog>
    </TableLayout>
  )
}
