import { useState, useEffect, useRef } from 'react'
import { PurchaseOrder, purchaseOrderAPI } from '@/api/purchaseOrder'
import { supplierAPI } from '@/api/supplier'
import { materialAPI } from '@/api/material'
import { supabase } from '@/services/supabase'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download, Upload, MoreVertical, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'bg-yellow-100 text-yellow-800',
  CLOSED: 'bg-green-100 text-green-800',
}

const emptyForm = () => ({
  po_number: '',
  supplier: '',
  order_number: '',
  spk_no: '',
  material_item: '',
  material_id: '',
  qty: 0,
  price: 0,
  payment_terms: 'TOP',
  top_days: 30,
  status: 'OPEN',
  receipt_date: '',
  purchase_reason: '',
  notes: '',
})

export const PurchasingPage = () => {
  const [data, setData] = useState<PurchaseOrder[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<PurchaseOrder | null>(null)
  const [formData, setFormData] = useState(emptyForm())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [printSelectOpen, setPrintSelectOpen] = useState(false)
  const [printItem, setPrintItem] = useState<PurchaseOrder | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewHtml, setPreviewHtml] = useState('')
  const [previewTitle, setPreviewTitle] = useState('')
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [materials, setMaterials] = useState<any[]>([])
  const [grnOpen, setGrnOpen] = useState(false)
  const [grnItem, setGrnItem] = useState<PurchaseOrder | null>(null)
  const [grnData, setGrnData] = useState({ receipt_date: '', sj_notes: '', actual_qty: '' })
  const [grnFile, setGrnFile] = useState<File | null>(null)
  const [grnUploading, setGrnUploading] = useState(false)
  const [sjViewOpen, setSjViewOpen] = useState(false)
  const [sjViewUrl, setSjViewUrl] = useState('')
  const actionRef = useRef<HTMLDivElement>(null)

  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [customDateFrom, setCustomDateFrom] = useState('')
  const [customDateTo, setCustomDateTo] = useState('')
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
    if (dateFilter === 'custom' && customDateFrom && customDateTo) return { from: customDateFrom, to: customDateTo }
    return {}
  }

  useEffect(() => { loadData() }, [currentPage, rowsPerPage, searchQuery, dateFilter, customDateFrom, customDateTo, statusFilter])
  useEffect(() => {
    supplierAPI.getAll(1, 10000).then(r => setSuppliers(r.data)).catch(() => {})
    materialAPI.getAll(1, 10000).then(r => setMaterials(r.data)).catch(() => {})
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
        ? await purchaseOrderAPI.search(searchQuery, currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
        : await purchaseOrderAPI.getAll(currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      setData(result.data); setTotalItems(result.total)
    } catch (e: any) { setToast({ message: `Failed to load: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  const handleOpenDialog = (item?: PurchaseOrder) => {
    if (item) {
      setEditingItem(item)
      setFormData({
        po_number: item.po_number, supplier: item.supplier, order_number: item.order_number,
        spk_no: item.spk_no, material_item: item.material_item, material_id: item.material_id,
        qty: item.qty, price: item.price, payment_terms: item.payment_terms, top_days: item.top_days,
        status: item.status, receipt_date: item.receipt_date?.split('T')[0] || '',
        purchase_reason: item.purchase_reason, notes: item.notes,
      })
    } else {
      setEditingItem(null); setFormData(emptyForm())
    }
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    try {
      let po_number = formData.po_number.trim()
      if (!po_number) po_number = await purchaseOrderAPI.generatePONumber()
      const payload = { ...formData, po_number, receipt_date: formData.receipt_date || null }
      if (editingItem) await purchaseOrderAPI.update(editingItem.id, payload)
      else await purchaseOrderAPI.create(payload)
      setIsDialogOpen(false); setEditingItem(null); loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleGRN = async (item: PurchaseOrder) => {
    setGrnItem(item)
    setGrnData({ receipt_date: new Date().toISOString().split('T')[0], sj_notes: '', actual_qty: String(item.qty) })
    setGrnFile(null)
    setGrnOpen(true)
  }

  const handleGRNSave = async () => {
    if (!grnItem || !grnData.receipt_date) {
      setToast({ message: 'Receipt date is required', type: 'error' })
      return
    }
    try {
      setGrnUploading(true)
      let sj_file_url = grnItem.sj_file_url || ''

      if (grnFile) {
        const ext = grnFile.name.split('.').pop()
        const path = `sj/${grnItem.po_number}_${Date.now()}.${ext}`

        // Auto-create bucket if not exists
        const { data: buckets } = await supabase.storage.listBuckets()
        if (!buckets?.find(b => b.name === 'purchase-docs')) {
          await supabase.storage.createBucket('purchase-docs', { public: true })
        }

        const { error: upErr } = await supabase.storage.from('purchase-docs').upload(path, grnFile, { upsert: true })
        if (upErr) throw upErr
        const { data: urlData } = supabase.storage.from('purchase-docs').getPublicUrl(path)
        sj_file_url = urlData.publicUrl
      }

      await purchaseOrderAPI.update(grnItem.id, {
        status: 'CLOSED',
        receipt_date: grnData.receipt_date,
        notes: grnItem.notes + (grnData.sj_notes ? `\n[GRN] SJ Notes: ${grnData.sj_notes}` : ''),
        sj_file_url: sj_file_url || undefined,
        actual_qty: grnData.actual_qty ? parseInt(grnData.actual_qty) : undefined,
      })
      setGrnOpen(false)
      setGrnItem(null)
      setGrnFile(null)
      loadData()
      // Trigger inventory_material: tambah receive_po_grn
      if (grnData.actual_qty && parseInt(grnData.actual_qty) > 0) {
        try {
          const { triggerMaterialReceive } = await import('@/utils/inventory-triggers')
          await triggerMaterialReceive(
            grnItem.material_id,
            grnItem.material_item,
            grnItem.supplier,
            parseInt(grnData.actual_qty)
          )
        } catch (e) { console.error('Inventory trigger failed:', e) }
      }
      setToast({ message: 'GRN recorded successfully', type: 'success' })
    } catch (e: any) {
      setToast({ message: `Failed: ${e.message}`, type: 'error' })
    } finally {
      setGrnUploading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure?')) return
    try { await purchaseOrderAPI.delete(id); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.size || !window.confirm(`Delete ${selectedIds.size} items?`)) return
    try { await purchaseOrderAPI.bulkDelete(Array.from(selectedIds)); setSelectedIds(new Set()); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleExport = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getDateRange()
      const all = await purchaseOrderAPI.exportAll(searchQuery.trim() || undefined, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      const ws = XLSX.utils.json_to_sheet(all.map((item, i) => ({
        'NO': i+1, 'PO Number': item.po_number, 'Supplier': item.supplier,
        'Order Number': item.order_number, 'SPK No': item.spk_no,
        'Material Item': item.material_item, 'Material ID': item.material_id,
        'Qty': item.qty, 'Price': item.price, 'Total': item.total,
        'Payment Terms': item.payment_terms, 'TOP Days': item.top_days,
        'Status': item.status, 'Receipt Date': item.receipt_date,
        'Purchase Reason': item.purchase_reason, 'Notes': item.notes,
        'Created At': new Date(item.created_at).toLocaleDateString('id-ID'),
      })))
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Purchase Order')
      XLSX.writeFile(wb, `purchase_order_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${all.length} records`, type: 'success' })
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
  }

  const handlePrint = (item: PurchaseOrder) => { setPrintItem(item); setPrintSelectOpen(true) }

  const handleGeneratePreview = async (type: 'po' | 'po_sheet') => {
    if (!printItem) return
    setPrintSelectOpen(false)
    const toBase64 = async (url: string) => {
      try { const res = await fetch(url); const blob = await res.blob(); return new Promise<string>(resolve => { const r = new FileReader(); r.onloadend = () => resolve(r.result as string); r.onerror = () => resolve(''); r.readAsDataURL(blob) }) }
      catch { return '' }
    }
    const logo = await toBase64('/tljp.png')

    // Lookup supplier detail: material_code → supplier_name → address + phone
    let supplierAddress = ''
    let supplierPhone = ''
    let supplierName = printItem.supplier || ''
    try {
      const { data: matData } = await supabase
        .from('material')
        .select('supplier_name')
        .eq('material_code', printItem.material_id)
        .maybeSingle()

      console.log('[PO Print] material_id:', printItem.material_id, '→ matData:', matData)

      const supplierNameToLookup = (matData?.supplier_name && matData.supplier_name.trim())
        ? matData.supplier_name.trim()
        : printItem.supplier?.trim()

      console.log('[PO Print] supplierNameToLookup:', supplierNameToLookup)

      if (supplierNameToLookup) {
        let { data: supData } = await supabase
          .from('supplier')
          .select('supplier_name, address, phone')
          .eq('supplier_name', supplierNameToLookup)
          .maybeSingle()

        if (!supData) {
          const { data: supData2 } = await supabase
            .from('supplier')
            .select('supplier_name, address, phone')
            .ilike('supplier_name', `%${supplierNameToLookup}%`)
            .limit(1)
          supData = supData2?.[0] || null
        }

        if (!supData) {
          const { data: supData3 } = await supabase
            .from('supplier')
            .select('supplier_name, address, phone')
            .ilike('supplier_code', `%${supplierNameToLookup}%`)
            .limit(1)
          supData = supData3?.[0] || null
        }

        console.log('[PO Print] supData:', supData)

        if (supData) {
          supplierName = supData.supplier_name || supplierNameToLookup
          supplierAddress = supData.address || ''
          supplierPhone = supData.phone || ''
        } else {
          supplierName = supplierNameToLookup
        }
      }
    } catch (e) { console.error('[PO Print] lookup error:', e) }

    let html = ''
    if (type === 'po') {
      const { generatePOHtml } = await import('@/pdf/po-pdf-template')
      html = generatePOHtml(logo, { ...printItem, supplier: supplierName, supplierAddress, supplierPhone } as any)
      setPreviewTitle(`PO - ${printItem.po_number}`)
    } else {
      const { generatePOSheetHtml } = await import('@/pdf/po-sheet-template')
      html = generatePOSheetHtml(logo, { ...printItem, supplier: supplierName, supplierAddress, supplierPhone } as any)
      setPreviewTitle(`PO Sheet - ${printItem.po_number}`)
    }
    setPreviewHtml(html); setPreviewOpen(true)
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
        const valid = rows.filter(r => getF(r, 'PO Number', 'po_number').toString().trim() !== '')
        let success = 0, failed = 0
        for (let i = 0; i < valid.length; i += 10) {
          const results = await Promise.allSettled(valid.slice(i, i+10).map(row => purchaseOrderAPI.create({
            po_number: getF(row, 'PO Number', 'po_number').toString().trim(),
            supplier: getF(row, 'Supplier', 'supplier') || '',
            order_number: getF(row, 'Order Number', 'order_number') || '',
            spk_no: getF(row, 'SPK No', 'spk_no') || '',
            material_item: getF(row, 'Material Item', 'material_item') || '',
            material_id: getF(row, 'Material ID', 'material_id') || '',
            qty: parseInt(getF(row, 'Qty', 'qty') || 0),
            price: parseFloat(getF(row, 'Price', 'price') || 0),
            payment_terms: getF(row, 'Payment Terms', 'payment_terms') || 'TOP',
            top_days: parseInt(getF(row, 'TOP Days', 'top_days') || 30),
            status: getF(row, 'Status', 'status') || 'OPEN',
            receipt_date: getF(row, 'Receipt Date', 'receipt_date') || null,
            purchase_reason: getF(row, 'Purchase Reason', 'purchase_reason') || '',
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

  return (
    <TableLayout
      title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex-1 min-w-0">
            <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search by PO Number, Supplier, Material, SPK..." />
          </div>
          <select value={dateFilter} onChange={e => { setDateFilter(e.target.value as DateFilter); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32">
            <option value="all">All Dates</option>
            <option value="this_month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="custom">Custom</option>
          </select>
          <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-28">
            <option value="all">All Status</option>
            <option value="OPEN">Open</option>
            <option value="CLOSED">Closed</option>
          </select>
          {dateFilter === 'custom' && (
            <>
              <input type="date" value={customDateFrom} onChange={e => { setCustomDateFrom(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-36" />
              <span className="text-gray-400 text-sm flex-shrink-0">–</span>
              <input type="date" value={customDateTo} onChange={e => { setCustomDateTo(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-36" />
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
              <th className="w-20">PO NUMBER</th>
              <th className="w-20">SUPPLIER</th>
              <th className="w-20">ORDER NUMBER</th>
              <th className="w-16">SPK NO</th>
              <th className="w-24">MATERIAL ITEM</th>
              <th className="w-16">MATERIAL ID</th>
              <th className="w-12">QTY</th>
              <th className="w-12">ACTUAL</th>
              <th className="w-16">PRICE</th>
              <th className="w-16">TOTAL</th>
              <th className="w-14">TERMS</th>
              <th className="w-12">TOP</th>
              <th className="w-14">STATUS</th>
              <th className="w-16">RECEIPT DATE</th>
              <th className="w-16">CREATED AT</th>
              <th className="w-20">REASON</th>
              <th className="w-16">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id}>
                <td className="w-8"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={e => { const s = new Set(selectedIds); e.target.checked ? s.add(item.id) : s.delete(item.id); setSelectedIds(s) }} className="cursor-pointer" /></td>
                <td className="w-7 text-xs">{startIndex + index + 1}</td>
                <td className="w-20 truncate text-xs font-medium text-blue-700" title={item.po_number}>{item.po_number}</td>
                <td className="w-20 truncate text-xs" title={item.supplier}>{item.supplier}</td>
                <td className="w-20 truncate text-xs" title={item.order_number}>{item.order_number}</td>
                <td className="w-16 truncate text-xs" title={item.spk_no}>{item.spk_no}</td>
                <td className="w-24 truncate text-xs" title={item.material_item}>{item.material_item}</td>
                <td className="w-16 truncate text-xs">{item.material_id}</td>
                <td className="w-12 text-right text-xs">{item.qty?.toLocaleString('id-ID')}</td>
                <td className="w-12 text-right text-xs">
                  {item.actual_qty != null
                    ? <span className={item.actual_qty < item.qty ? 'text-orange-600 font-semibold' : 'text-green-700 font-semibold'}>{item.actual_qty.toLocaleString('id-ID')}</span>
                    : <span className="text-gray-300">-</span>}
                </td>
                <td className="w-16 text-right text-xs">Rp {item.price?.toLocaleString('id-ID')}</td>
                <td className="w-16 text-right text-xs font-semibold">Rp {item.total?.toLocaleString('id-ID')}</td>
                <td className="w-14 text-xs">{item.payment_terms}</td>
                <td className="w-12 text-xs text-center">{item.top_days}d</td>
                <td className="w-14"><span className={`px-1 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[item.status] || 'bg-gray-100'}`}>{item.status}</span></td>
                <td className="w-16 text-xs">{item.receipt_date ? new Date(item.receipt_date).toLocaleDateString('id-ID') : '-'}</td>
                <td className="w-16 text-xs">{new Date(item.created_at).toLocaleDateString('id-ID')}</td>
                <td className="w-20 truncate text-xs" title={item.purchase_reason}>{item.purchase_reason}</td>
                <td className="w-16">
                  <div className="relative" ref={openActionId === item.id ? actionRef : null}>
                    <button onClick={() => setOpenActionId(openActionId === item.id ? null : item.id)} className="p-1 rounded hover:bg-gray-100 border border-gray-300"><MoreVertical size={14} /></button>
                    {openActionId === item.id && (
                      <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[140px]">
                        <button onClick={() => { handleOpenDialog(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50">Edit</button>
                        <button onClick={() => { handlePrint(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-purple-50 text-purple-700">🖨️ Print</button>
                        {item.status === 'OPEN' && <button onClick={() => { handleGRN(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 text-blue-700">📦 GRN</button>}
                        {item.sj_file_url && <button onClick={() => { setSjViewUrl(item.sj_file_url!); setSjViewOpen(true); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 text-green-700">📄 View SJ</button>}
                        <button onClick={() => { handleDelete(item.id); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600">Delete</button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {emptyRows.map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-6">{Array(19).fill(null).map((_, i) => <td key={i}>&nbsp;</td>)}</tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && !isLoading && <div className="text-center py-8 text-gray-500">No data found</div>}
      </div>

      {/* Add/Edit Dialog */}
      <BaseDialog isOpen={isDialogOpen} title={editingItem ? 'Edit Purchase Order' : 'Add Purchase Order'} onClose={() => { setIsDialogOpen(false); setEditingItem(null) }} maxWidth="max-w-4xl"
        actions={<><button onClick={() => { setIsDialogOpen(false); setEditingItem(null) }} className="btn btn-secondary">Cancel</button><button onClick={handleSave} className="btn btn-primary">Save</button></>}
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <h3 className="font-semibold text-sm text-gray-800">PO Information</h3>
            <input type="text" placeholder="PO Number (auto if empty)" value={formData.po_number} onChange={e => setFormData({ ...formData, po_number: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <select value={formData.supplier} onChange={e => setFormData({ ...formData, supplier: e.target.value })} className="w-full px-2 py-1 border rounded text-xs bg-white">
              <option value="">Select Supplier</option>
              {suppliers.map(s => <option key={s.id} value={s.supplier_name}>{s.supplier_name}</option>)}
            </select>
            <input type="text" placeholder="Or type supplier manually" value={formData.supplier} onChange={e => setFormData({ ...formData, supplier: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="text" placeholder="Order Number" value={formData.order_number} onChange={e => setFormData({ ...formData, order_number: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="text" placeholder="SPK No" value={formData.spk_no} onChange={e => setFormData({ ...formData, spk_no: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-gray-500">Payment Terms</label>
                <select value={formData.payment_terms} onChange={e => setFormData({ ...formData, payment_terms: e.target.value })} className="w-full px-2 py-1 border rounded text-xs bg-white">
                  <option value="TOP">TOP</option><option value="CBD">CBD</option><option value="COD">COD</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500">TOP Days</label>
                <input type="number" value={formData.top_days} onChange={e => setFormData({ ...formData, top_days: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-gray-500">Status</label>
                <select value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })} className="w-full px-2 py-1 border rounded text-xs bg-white">
                  <option value="OPEN">OPEN</option><option value="CLOSED">CLOSED</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500">Receipt Date</label>
                <input type="date" value={formData.receipt_date} onChange={e => setFormData({ ...formData, receipt_date: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
            </div>
            <input type="text" placeholder="Purchase Reason" value={formData.purchase_reason} onChange={e => setFormData({ ...formData, purchase_reason: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <textarea placeholder="Notes" value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" rows={2} />
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold text-sm text-gray-800">Material</h3>
            <select onChange={e => {
              const selected = materials.find(m => m.id === e.target.value)
              if (selected) {
                setFormData({
                  ...formData,
                  material_id: selected.material_code,
                  material_item: selected.material_name,
                  price: selected.price,
                  supplier: selected.supplier_name || formData.supplier,
                })
              }
            }} className="w-full px-2 py-1 border rounded text-xs bg-white">
              <option value="">Select Material</option>
              {materials.map(m => <option key={m.id} value={m.id}>{m.material_name} ({m.material_code})</option>)}
            </select>
            <div className="text-xs text-gray-500 py-1">Or enter manually below:</div>
            <input type="text" placeholder="Material Code (auto-filled)" value={formData.material_id} onChange={e => setFormData({ ...formData, material_id: e.target.value })} className="w-full px-2 py-1 border rounded text-xs bg-gray-50" />
            <input type="text" placeholder="Material Name" value={formData.material_item} onChange={e => setFormData({ ...formData, material_item: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <div>
              <label className="text-xs text-gray-500">Qty</label>
              <input type="number" value={formData.qty || ''} onChange={e => setFormData({ ...formData, qty: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
            <div>
              <label className="text-xs text-gray-500">Price (Rp)</label>
              <input type="number" value={formData.price || ''} onChange={e => setFormData({ ...formData, price: parseFloat(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
            <div className="bg-blue-50 border border-blue-200 p-2 rounded text-xs">
              Total: Rp {(formData.qty * formData.price).toLocaleString('id-ID')}
            </div>
          </div>
        </div>
      </BaseDialog>

      {/* Print Select Dialog */}
      <BaseDialog isOpen={printSelectOpen} title="Choose Print Template" onClose={() => setPrintSelectOpen(false)} actions={<button onClick={() => setPrintSelectOpen(false)} className="btn btn-secondary">Cancel</button>}>
        <div className="grid grid-cols-2 gap-4 py-2">
          <button onClick={() => handleGeneratePreview('po')} className="flex flex-col items-center gap-3 p-6 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all">
            <span className="text-3xl">📄</span>
            <div className="text-center"><div className="font-semibold text-sm">Purchase Order</div><div className="text-xs text-gray-500 mt-1">Dokumen PO ke supplier</div></div>
          </button>
          <button onClick={() => handleGeneratePreview('po_sheet')} className="flex flex-col items-center gap-3 p-6 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all">
            <span className="text-3xl">🗒️</span>
            <div className="text-center"><div className="font-semibold text-sm">Purchase Requisition</div><div className="text-xs text-gray-500 mt-1">Form permintaan pembelian</div></div>
          </button>
        </div>
      </BaseDialog>

      {/* Import Dialog */}
      <BaseDialog isOpen={isImportDialogOpen} title="Import Purchase Order" onClose={() => setIsImportDialogOpen(false)}
        actions={<><button onClick={() => { const ws = XLSX.utils.json_to_sheet([{ 'PO Number': 'PO-260422-N55NF', 'Supplier': 'PT. KATI KARTIKA MURNI', 'Order Number': '928493828409', 'SPK No': '', 'Material Item': 'SHEET 194 X 63.8 CM', 'Material ID': 'MTR-001', 'Qty': 500, 'Price': 10000, 'Payment Terms': 'TOP', 'TOP Days': 30, 'Status': 'OPEN', 'Receipt Date': '', 'Purchase Reason': 'project', 'Notes': '' }]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Template'); XLSX.writeFile(wb, 'po_template.xlsx') }} className="btn btn-secondary flex items-center gap-2"><FileDown size={18} /> Template</button><button onClick={() => setIsImportDialogOpen(false)} className="btn btn-secondary">Cancel</button><button onClick={() => { const fi = document.getElementById('po-import-file') as HTMLInputElement; if (fi?.files?.[0]) handleImport({ target: fi } as any); else setToast({ message: 'Select a file first', type: 'error' }) }} className="btn btn-primary" disabled={isImporting}>{isImporting ? 'Importing...' : 'Import'}</button></>}
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">Upload Excel (.xlsx) with columns: PO Number, Supplier, Order Number, SPK No, Material Item, Material ID, Qty, Price, Payment Terms, TOP Days, Status, Receipt Date, Purchase Reason, Notes</p>
          <input id="po-import-file" type="file" accept=".xlsx,.xls" className="w-full px-3 py-2 border rounded-lg" />
        </div>
      </BaseDialog>

      {/* Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-[9999] bg-black bg-opacity-60 flex flex-col">
          <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
            <span className="font-semibold text-sm">{previewTitle}</span>
            <div className="flex items-center gap-3">
              <button onClick={() => { const iframe = document.getElementById('po-preview-iframe') as HTMLIFrameElement; iframe?.contentWindow?.print() }} className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">🖨️ Print</button>
              <button onClick={() => { const blob = new Blob([previewHtml], { type: 'text/html' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${previewTitle}.html`; a.click(); URL.revokeObjectURL(url) }} className="px-4 py-1.5 bg-green-600 text-white rounded text-sm hover:bg-green-700">💾 Save</button>
              <button onClick={() => { setPreviewOpen(false); setPreviewHtml('') }} className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500">✕ Close</button>
            </div>
          </div>
          <iframe id="po-preview-iframe" srcDoc={previewHtml} className="flex-1 w-full bg-white" title="PO Preview" />
        </div>
      )}

      <BaseDialog isOpen={grnOpen} title="Goods Received Note (GRN)" onClose={() => { setGrnOpen(false); setGrnItem(null); setGrnFile(null) }}
        actions={<><button onClick={() => { setGrnOpen(false); setGrnItem(null); setGrnFile(null) }} className="btn btn-secondary">Cancel</button><button onClick={handleGRNSave} className="btn btn-primary" disabled={grnUploading}>{grnUploading ? 'Uploading...' : 'Save GRN'}</button></>}
      >
        {grnItem && (
          <div className="space-y-4">
            <div className="bg-gray-50 p-3 rounded">
              <div className="text-xs text-gray-600">
                <div className="font-semibold">{grnItem.po_number}</div>
                <div>{grnItem.material_item}</div>
                <div>Qty: {grnItem.qty}, Supplier: {grnItem.supplier}</div>
              </div>
            </div>
            <div>
              <label className="text-sm font-semibold text-gray-800">Receipt Date</label>
              <input type="date" value={grnData.receipt_date} onChange={e => setGrnData({ ...grnData, receipt_date: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm mt-1" />
            </div>
            <div>
              <label className="text-sm font-semibold text-gray-800">Actual Qty Received</label>
              <div className="flex items-center gap-2 mt-1">
                <input type="number" value={grnData.actual_qty} onChange={e => setGrnData({ ...grnData, actual_qty: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="0" min={0} />
                <span className="text-xs text-gray-500 whitespace-nowrap">PO Qty: {grnItem?.qty?.toLocaleString('id-ID')}</span>
              </div>
              {grnData.actual_qty && grnItem && parseInt(grnData.actual_qty) < grnItem.qty && (
                <p className="text-xs text-orange-600 mt-1">⚠️ Kurang {(grnItem.qty - parseInt(grnData.actual_qty)).toLocaleString('id-ID')} dari PO</p>
              )}
            </div>
            <div>
              <label className="text-sm font-semibold text-gray-800">Delivery Note / SJ Notes</label>
              <textarea placeholder="Enter SJ number, date received, or any notes about delivery..." value={grnData.sj_notes} onChange={e => setGrnData({ ...grnData, sj_notes: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm mt-1" rows={2} />
            </div>
            <div>
              <label className="text-sm font-semibold text-gray-800">Upload SJ Document</label>
              <div className="mt-1 space-y-2">
                <input type="file" accept="image/*,.pdf" onChange={e => setGrnFile(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 border rounded-lg text-sm" />
                {grnFile && <p className="text-xs text-blue-600">📎 {grnFile.name}</p>}
                {!grnFile && grnItem.sj_file_url && (
                  <p className="text-xs text-green-600">✅ SJ sudah ada — upload baru untuk mengganti</p>
                )}
              </div>
            </div>
          </div>
        )}
      </BaseDialog>

      {/* SJ View Modal */}
      {sjViewOpen && sjViewUrl && (
        <div className="fixed inset-0 z-[9999] bg-black bg-opacity-70 flex flex-col">
          <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
            <span className="font-semibold text-sm">📄 Surat Jalan</span>
            <div className="flex items-center gap-3">
              <a href={sjViewUrl} target="_blank" rel="noreferrer" className="px-4 py-1.5 bg-green-600 text-white rounded text-sm hover:bg-green-700">⬇️ Download</a>
              <button onClick={() => { setSjViewOpen(false); setSjViewUrl('') }} className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500">✕ Close</button>
            </div>
          </div>
          {sjViewUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
            <div className="flex-1 flex items-center justify-center bg-gray-800 p-4">
              <img src={sjViewUrl} alt="Surat Jalan" className="max-h-full max-w-full object-contain rounded shadow-lg" />
            </div>
          ) : (
            <iframe src={sjViewUrl} className="flex-1 w-full bg-white" title="Surat Jalan" />
          )}
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
  )
}
