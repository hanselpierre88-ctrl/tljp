import { useState, useEffect, useRef } from 'react'
import { WorkOrder, workOrderAPI } from '@/api/workOrder'
import { supabase } from '@/services/supabase'
import { productPackagingAPI } from '@/api/productPackaging'
import { customerAPI } from '@/api/customer'
import { materialAPI } from '@/api/material'
import { purchaseOrderAPI } from '@/api/purchaseOrder'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { SearchableSelect } from '@/renderer/components/Common/SearchableSelect'
import { Download, Upload, MoreVertical } from 'lucide-react'
import * as XLSX from 'xlsx'

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'bg-yellow-100 text-yellow-800',
  CLOSED: 'bg-gray-100 text-gray-600',
}

const emptyForm = () => ({
  work_order_number: '',
  order_number: '',
  status: 'OPEN',
  customer_name: '',
  product_code: '',
  product_name: '',
  pad_code: '',
  quantity: 0,
  progress: 0,
  schedule_pr: '',
  schedule_start: '',
  schedule_end: '',
  schedule_delivery: '',
  pr_status: 'UNSENT',
  notes: '',
})

export const PPICPage = () => {
  const [activeTab, setActiveTab] = useState<'work_order' | 'schedule'>('work_order')
  const [scheduleMonth, setScheduleMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
  const [scheduleData, setScheduleData] = useState<WorkOrder[]>([])
  const [scheduleSearch, setScheduleSearch] = useState('')
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState('all')
  const [spkPreviewOpen, setSpkPreviewOpen] = useState(false)
  const [spkPreviewHtml, setSpkPreviewHtml] = useState('')
  const [spkPreviewItem, setSpkPreviewItem] = useState<WorkOrder | null>(null)
  const [bomDialogOpen, setBomDialogOpen] = useState(false)
  const [bomWorkOrder, setBomWorkOrder] = useState<WorkOrder | null>(null)
  const [bomItems, setBomItems] = useState<Array<{ material_code: string; nama_material: string; ratio: string }>>([])
  const [newBomItem, setNewBomItem] = useState({ material_code: '', nama_material: '', ratio: '' })
  const [materialsList, setMaterialsList] = useState<any[]>([])

  const loadScheduleData = async () => {
    try {
      const [y, m] = scheduleMonth.split('-').map(Number)
      const from = `${y}-${String(m).padStart(2,'0')}-01`
      const lastDay = new Date(y, m, 0).getDate()
      const to = `${y}-${String(m).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}`
      const { data, error } = await supabase
        .from('work_order')
        .select('*')
        .or(`and(schedule_start.lte.${to},schedule_end.gte.${from}),schedule_delivery.gte.${from},schedule_delivery.lte.${to}`)
        .order('schedule_start', { ascending: true, nullsFirst: false })
      if (error) throw error
      setScheduleData((data || []) as WorkOrder[])
    } catch (e: any) {
      console.error('Schedule load error:', e)
      setScheduleData([])
    }
  }

  useEffect(() => {
    if (activeTab === 'schedule') loadScheduleData()
  }, [activeTab, scheduleMonth])

  useEffect(() => {
    materialAPI.getAll(1, 10000).then(r => setMaterialsList(r.data)).catch(() => {})
  }, [])

  const getDotColor = (wo: WorkOrder, day: number): string | null => {
    const [y, m] = scheduleMonth.split('-').map(Number)
    const date = new Date(y, m - 1, day)
    const dateStr = `${y}-${String(m).padStart(2,'0')}-${String(day).padStart(2,'0')}`

    if (wo.status === 'CLOSED') return 'red'

    const deliveryStr = wo.schedule_delivery?.split('T')[0]
    if (deliveryStr === dateStr) return 'yellow'

    const startStr = wo.schedule_start?.split('T')[0]
    const endStr = wo.schedule_end?.split('T')[0]
    if (startStr && endStr && dateStr >= startStr && dateStr <= endStr) return 'green'

    return null
  }
  const [data, setData] = useState<WorkOrder[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<WorkOrder | null>(null)
  const [formData, setFormData] = useState(emptyForm())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const actionRef = useRef<HTMLDivElement>(null)

  const parseDate = (val: any): string => {
    if (!val) return ''
    const str = val.toString().trim()
    const parts = str.split('/')
    if (parts.length === 3) {
      const [d, m, y] = parts
      return `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`
    }
    return str
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsImporting(true); setIsImportDialogOpen(false)
    setToast({ message: 'Importing...', type: 'info' })
    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const bytes = new Uint8Array(event.target?.result as ArrayBuffer)
        const wb = XLSX.read(bytes, { type: 'array' })
        const jsonData = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }) as any[]
        console.log('Import keys:', jsonData[0] ? Object.keys(jsonData[0]) : [])
        const getF = (row: any, ...keys: string[]) => { for (const k of keys) { if (row[k] !== undefined && row[k] !== '') return row[k] } return '' }
        const validRows = jsonData.filter(r => getF(r, 'SPK No', 'SPK NO', 'spk_no', 'Work Order').toString().trim() !== '')
        let success = 0, failed = 0
        for (let i = 0; i < validRows.length; i += 10) {
          const results = await Promise.allSettled(validRows.slice(i, i + 10).map(row =>
            workOrderAPI.create({
              work_order_number: getF(row, 'SPK No', 'SPK NO', 'spk_no', 'Work Order').toString().trim(),
              order_number: getF(row, 'SO No', 'Order Number', 'order_number') || '',
              status: getF(row, 'Status', 'status') || 'OPEN',
              customer_name: getF(row, 'Customer', 'customer_name').toString().trim(),
              product_code: getF(row, 'Product Code', 'product_code').toString().trim(),
              product_name: getF(row, 'Product Name', 'product_name').toString().trim(),
              pad_code: getF(row, 'Pad Code', 'pad_code') || '',
              quantity: parseInt(getF(row, 'Qty', 'Quantity', 'qty') || 0),
              progress: parseInt(getF(row, 'Progress', 'progress') || 0),
              schedule_pr: getF(row, 'Schedule PR', 'schedule_pr') || '',
              schedule_start: parseDate(getF(row, 'Schedule Date', 'schedule_start', 'Schedule Start')),
              schedule_end: parseDate(getF(row, 'Schedule End Date', 'schedule_end', 'Schedule End')),
              schedule_delivery: parseDate(getF(row, 'Schedule Delivery', 'schedule_delivery')),
              pr_status: getF(row, 'PR Status', 'pr_status') || 'UNSENT',
              notes: getF(row, 'Notes', 'notes') || '',
            })
          ))
          results.forEach(r => r.status === 'fulfilled' ? success++ : failed++)
          setToast({ message: `Imported ${success}/${validRows.length}...`, type: 'info' })
          if (i + 10 < validRows.length) await new Promise(r => setTimeout(r, 100))
        }
        setIsImporting(false); loadData()
        setToast({ message: failed > 0 ? `Imported ${success}, ${failed} failed` : `Imported ${success} records`, type: failed > 0 ? 'error' : 'success' })
        e.target.value = ''
      } catch (err: any) {
        setIsImporting(false)
        setToast({ message: `Import failed: ${err.message}`, type: 'error' })
      }
    }
    reader.readAsArrayBuffer(file)
  }

  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [customDateFrom, setCustomDateFrom] = useState('')
  const [customDateTo, setCustomDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [products, setProducts] = useState<any[]>([])
  const [customers, setCustomers] = useState<any[]>([])

  const productOptions = products.map(p => ({ value: p.product_code, label: `${p.product_code} — ${p.product_name}`, sublabel: p.product_name }))
  const customerOptions = customers.map(c => ({ value: c.customer_name, label: c.customer_name, sublabel: c.customer_code }))

  // Set of product_codes that have BOM defined
  const bomAvailableSet = new Set(
    products.filter(p => Array.isArray(p.bom) && p.bom.length > 0).map(p => p.product_code)
  )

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
    productPackagingAPI.getAll(1, 10000).then(r => setProducts(r.data)).catch(() => {})
    customerAPI.getAll(1, 10000).then(r => setCustomers(r.data)).catch(() => {})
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
        ? await workOrderAPI.search(searchQuery, currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
        : await workOrderAPI.getAll(currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      setData(result.data); setTotalItems(result.total)
    } catch (e: any) {
      setToast({ message: `Failed to load: ${e.message}`, type: 'error' })
    } finally { setIsLoading(false) }
  }

  const handleOpenDialog = (item?: WorkOrder) => {
    if (item) {
      setEditingItem(item)
      setFormData({
        work_order_number: item.work_order_number, order_number: item.order_number || '',
        status: item.status, customer_name: item.customer_name,
        product_code: item.product_code, product_name: item.product_name,
        pad_code: item.pad_code, quantity: item.quantity, progress: item.progress,
        schedule_pr: item.schedule_pr, schedule_start: item.schedule_start?.split('T')[0] || '',
        schedule_end: item.schedule_end?.split('T')[0] || '',
        schedule_delivery: item.schedule_delivery?.split('T')[0] || '',
        pr_status: item.pr_status || 'UNSENT',
        notes: item.notes,
      })
    } else {
      setEditingItem(null); setFormData(emptyForm())
    }
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    try {
      if (editingItem) await workOrderAPI.update(editingItem.id, formData)
      else await workOrderAPI.create(formData)
      setIsDialogOpen(false); setEditingItem(null); loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed to save: ${e.message}`, type: 'error' }) }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure?')) return
    try { await workOrderAPI.delete(id); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.size || !window.confirm(`Delete ${selectedIds.size} items?`)) return
    try { await workOrderAPI.bulkDelete(Array.from(selectedIds)); setSelectedIds(new Set()); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleExport = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getDateRange()
      const all = await workOrderAPI.exportAll(searchQuery.trim() || undefined, from, to)
      const ws = XLSX.utils.json_to_sheet(all.map((item, i) => ({
        'NO': i + 1, 'Work Order': item.work_order_number, 'Status': item.status,
        'Customer': item.customer_name, 'Product Code': item.product_code,
        'Product Name': item.product_name, 'Pad Code': item.pad_code,
        'Quantity': item.quantity, 'Progress': item.progress,
        'Schedule PR': item.schedule_pr, 'Schedule Start': item.schedule_start,
        'Schedule End': item.schedule_end, 'Notes': item.notes,
        'Created At': new Date(item.created_at).toLocaleDateString('id-ID'),
      })))
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Work Order')
      XLSX.writeFile(wb, `work_order_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${all.length} records`, type: 'success' })
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
  }

  const fetchProdPkg = async (productCode: string) => {
    const { data, error } = await supabase
      .from('product_packaging')
      .select('*')
      .eq('product_code', productCode)
      .maybeSingle()
    if (error) console.error('Error fetching product:', error)
    return data || null
  }

  const handleTogglePR = async (item: WorkOrder, newStatus: 'SENT' | 'UNSENT') => {
    try {
      // If marking as SENT, check BOM first
      if (newStatus === 'SENT') {
        let prodPkg = null

        if (item.product_code) {
          prodPkg = await fetchProdPkg(item.product_code)
        }

        // Always open BOM dialog so user can review / edit before sending
        const existingBom = Array.isArray(prodPkg?.bom) ? prodPkg.bom : []
        setBomWorkOrder(item)
        setBomItems(existingBom.map((b: any) => ({ material_code: b.material_code, nama_material: b.nama_material, ratio: b.ratio })))
        setNewBomItem({ material_code: '', nama_material: '', ratio: '' })
        setBomDialogOpen(true)
        return
      }

      await workOrderAPI.update(item.id, { pr_status: newStatus })
      loadData()
      setToast({ message: `PR status → ${newStatus}`, type: 'success' })
    } catch (e: any) {
      setToast({ message: `Failed: ${e.message}`, type: 'error' })
    }
  }

  const createPOFromBOM = async (item: WorkOrder, bom: any[]) => {
    for (const bomItem of bom) {
      const materialCode = bomItem.material_code
      const ratio = parseFloat(bomItem.ratio) || 1
      const poQty = Math.ceil(item.quantity * ratio)

      let materials = null
      try {
        const { data } = await supabase
          .from('material')
          .select('*')
          .ilike('material_code', materialCode)
          .single()
        materials = data
      } catch {}

      if (materials) {
        const poNumber = await purchaseOrderAPI.generatePONumber()
        await purchaseOrderAPI.create({
          po_number: poNumber,
          supplier: materials.supplier_name || '',
          order_number: item.order_number,
          spk_no: item.work_order_number,
          material_item: bomItem.nama_material,
          material_id: materialCode,
          qty: poQty,
          price: materials.price || 0,
          payment_terms: 'TOP',
          top_days: 30,
          status: 'OPEN',
          receipt_date: null,
          purchase_reason: `WO: ${item.work_order_number}`,
          notes: `Product: ${item.product_name}, Qty: ${item.quantity}, Ratio: ${ratio}`,
        })
      }
    }
  }

  const handleBOMSave = async (sendPR: boolean = false) => {
    if (!bomWorkOrder || bomItems.length === 0) {
      setToast({ message: 'Please add at least one material to BOM', type: 'error' })
      return
    }

    try {
      // Update ProductPackaging with BOM - find by product_code
      let prodPkg = null

      if (bomWorkOrder.product_code) {
        prodPkg = await fetchProdPkg(bomWorkOrder.product_code)
      }

      const mappedBom = bomItems.map(item => ({ kode: item.material_code, ...item }))
      if (prodPkg) {
        await productPackagingAPI.update(prodPkg.id, { bom: mappedBom })
      } else {
        await productPackagingAPI.create({
          product_code: bomWorkOrder.product_code || '',
          product_name: bomWorkOrder.product_name || '',
          pad_code: bomWorkOrder.pad_code || '',
          customer_name: bomWorkOrder.customer_name || '',
          bom: mappedBom,
          unit: '',
          category: '',
          price: 0,
          harga_beli: 0,
        })
      }

      // Create PO records only if sendPR is true
      if (sendPR) {
        await createPOFromBOM(bomWorkOrder, bomItems)
        await workOrderAPI.update(bomWorkOrder.id, { pr_status: 'SENT' })
      }

      setBomDialogOpen(false)
      setBomWorkOrder(null)
      setBomItems([])
      setNewBomItem({ material_code: '', nama_material: '', ratio: '' })
      loadData()
      setToast({ message: sendPR ? 'BOM saved and PR sent successfully' : 'BOM saved successfully', type: 'success' })
    } catch (e: any) {
      setToast({ message: `Failed: ${e.message}`, type: 'error' })
    }
  }

  const handleBOMAddItem = () => {
    if (!newBomItem.material_code || !newBomItem.nama_material || !newBomItem.ratio) {
      setToast({ message: 'Please fill all BOM fields', type: 'error' })
      return
    }
    setBomItems([...bomItems, newBomItem])
    setNewBomItem({ material_code: '', nama_material: '', ratio: '' })
    setToast({ message: 'Material added', type: 'success' })
  }

  const handleBOMRemoveItem = (index: number) => {
    setBomItems(bomItems.filter((_, i) => i !== index))
  }

  const handlePrintSPK = async (item: WorkOrder) => {
    try {
      const { generateWOHtml } = await import('@/pdf/wo-pdf-template')
      const toBase64 = async (url: string): Promise<string> => {
        try {
          const res = await fetch(url)
          const blob = await res.blob()
          return new Promise(resolve => {
            const reader = new FileReader()
            reader.onloadend = () => resolve(reader.result as string)
            reader.onerror = () => resolve('')
            reader.readAsDataURL(blob)
          })
        } catch { return '' }
      }
      const logoBase64 = await toBase64('/tljp.png')
      const html = generateWOHtml({
        logo: logoBase64,
        company: {
          companyName: 'PT. TRIMA LAKSANA JAYA PRATAMA',
          address: 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi',
        },
        wo: {
          id: item.work_order_number,
          soNo: item.order_number,
          customer: item.customer_name,
          product: item.product_name,
          kode: item.product_code,
          unit: 'PCS',
          qty: item.quantity,
          status: item.status,
          createdAt: item.created_at,
          docs: {
            scheduleDate: item.schedule_start || undefined,
            scheduleEndDate: item.schedule_end || undefined,
          },
        },
        so: { soNo: item.order_number, customer: item.customer_name },
      })
      setSpkPreviewHtml(html)
      setSpkPreviewItem(item)
      setSpkPreviewOpen(true)
    } catch (e: any) {
      setToast({ message: `Failed to generate SPK: ${e.message}`, type: 'error' })
    }
  }

  const handleSelectProduct = (code: string) => {
    const p = products.find(p => p.product_code === code)
    if (p) setFormData(f => ({ ...f, product_code: p.product_code, product_name: p.product_name, pad_code: p.pad_code || '', customer_name: p.customer_name || f.customer_name }))
  }

  return (
    <TableLayout
      title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex border border-gray-200 rounded-lg overflow-hidden flex-shrink-0">
            <button onClick={() => setActiveTab('work_order')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'work_order' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>PPIC</button>
            <button onClick={() => setActiveTab('schedule')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'schedule' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>Schedule</button>
          </div>
          {activeTab === 'work_order' ? (
            <>
              <div className="flex-1 min-w-0">
                <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search by WO Number, Customer, Product, Status..." />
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
            </>
          ) : (
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <input
                type="month"
                value={scheduleMonth}
                onChange={e => setScheduleMonth(e.target.value)}
                className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <SearchBar
                  value={scheduleSearch}
                  onChange={setScheduleSearch}
                  placeholder="Filter by WO number, customer, item..."
                />
              </div>
              <select value={scheduleStatusFilter} onChange={e => setScheduleStatusFilter(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-28">
                <option value="all">All Status</option>
                <option value="OPEN">Open</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
          )}
        </div>
      }
      actions={activeTab === 'work_order' ? (
        <>
          <select value={rowsPerPage} onChange={e => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1) }} className="px-3 py-2 border border-gray-300 rounded-lg text-sm w-24">
            <option value={20}>20</option><option value={50}>50</option><option value={100}>100</option>
          </select>
          <button onClick={() => handleOpenDialog()} className="btn btn-primary whitespace-nowrap">+ Add New</button>
          <button onClick={handleExport} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap">
            <Download size={18} /> Export
          </button>
          <button onClick={() => setIsImportDialogOpen(true)} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap">
            <Upload size={18} /> Import
          </button>
        </>
      ) : undefined}
      pagination={activeTab === 'work_order' ? <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={totalItems} startIndex={startIndex} endIndex={endIndex} onPageChange={setCurrentPage} /> : undefined}
    >
      {activeTab === 'work_order' && selectedIds.size > 0 && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center justify-between">
          <span className="text-sm text-blue-800">{selectedIds.size} selected</span>
          <button onClick={handleBulkDelete} className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700">Delete Selected</button>
        </div>
      )}

      {activeTab === 'work_order' && <div className="table-container">
        <table className="table table-fixed w-full">
          <thead>
            <tr>
              <th className="w-12"><input type="checkbox" checked={data.length > 0 && selectedIds.size === data.length} ref={el => { if (el) el.indeterminate = selectedIds.size > 0 && selectedIds.size < data.length }} onChange={e => setSelectedIds(e.target.checked ? new Set(data.map(i => i.id)) : new Set())} className="cursor-pointer" /></th>
              <th className="w-10">NO</th>
              <th className="w-32">SPK NO</th>
              <th className="w-32">ORDER NO</th>
              <th className="w-20">STATUS</th>
              <th className="w-32">CUSTOMER</th>
              <th className="w-20">PRODUCT CODE</th>
              <th className="w-40">PRODUCT NAME</th>
              <th className="w-16">PAD CODE</th>
              <th className="w-14">QTY</th>
              <th className="w-12">BOM</th>
              <th className="w-28">SCHED. START</th>
              <th className="w-28">SCHED. END</th>
              <th className="w-28">DELIVERY</th>
              <th className="w-20">PR STATUS</th>
              <th className="w-24">CREATED AT</th>
              <th className="w-20">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id}>
                <td className="w-12"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={e => { const s = new Set(selectedIds); e.target.checked ? s.add(item.id) : s.delete(item.id); setSelectedIds(s) }} className="cursor-pointer" /></td>
                <td className="w-10">{startIndex + index + 1}</td>
                <td className="w-32 truncate text-xs font-medium" title={item.work_order_number}>{item.work_order_number}</td>
                <td className="w-32 truncate text-xs text-blue-700" title={item.order_number}>{item.order_number}</td>
                <td className="w-20">
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[item.status] || 'bg-gray-100'}`}>{item.status}</span>
                </td>
                <td className="w-32 truncate text-xs" title={item.customer_name}>{item.customer_name}</td>
                <td className="w-20 truncate text-xs">{item.product_code}</td>
                <td className="w-40 truncate text-xs" title={item.product_name}>{item.product_name}</td>
                <td className="w-16 truncate text-xs">{item.pad_code}</td>
                <td className="w-14 text-right text-xs">{item.quantity?.toLocaleString('id-ID')}</td>
                <td className="w-12 text-center">
                  {bomAvailableSet.has(item.product_code) ? (
                    <button
                      onClick={() => { handleTogglePR(item, 'SENT') }}
                      title="BOM tersedia — klik untuk Send PR"
                      className="inline-flex items-center gap-1 text-xs text-green-700 hover:text-green-900"
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block flex-shrink-0"></span>
                    </button>
                  ) : (
                    <span title="BOM belum ada" className="w-2.5 h-2.5 rounded-full bg-gray-300 inline-block"></span>
                  )}
                </td>
                <td className="w-28 px-1">
                  <input type="date" defaultValue={item.schedule_start?.split('T')[0] || ''} onBlur={async e => {
                    if (e.target.value !== (item.schedule_start?.split('T')[0] || '')) {
                      await workOrderAPI.update(item.id, { schedule_start: e.target.value || null }); loadData()
                    }
                  }} className="w-full border-0 bg-transparent text-xs focus:outline-none focus:bg-blue-50 rounded px-1 cursor-pointer" />
                </td>
                <td className="w-28 px-1">
                  <input type="date" defaultValue={item.schedule_end?.split('T')[0] || ''} onBlur={async e => {
                    if (e.target.value !== (item.schedule_end?.split('T')[0] || '')) {
                      await workOrderAPI.update(item.id, { schedule_end: e.target.value || null }); loadData()
                    }
                  }} className="w-full border-0 bg-transparent text-xs focus:outline-none focus:bg-blue-50 rounded px-1 cursor-pointer" />
                </td>
                <td className="w-28 px-1">
                  <input type="date" defaultValue={item.schedule_delivery?.split('T')[0] || ''} onBlur={async e => {
                    if (e.target.value !== (item.schedule_delivery?.split('T')[0] || '')) {
                      await workOrderAPI.update(item.id, { schedule_delivery: e.target.value || null }); loadData()
                    }
                  }} className="w-full border-0 bg-transparent text-xs focus:outline-none focus:bg-blue-50 rounded px-1 cursor-pointer" />
                </td>
                <td className="w-20">
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                    item.pr_status === 'SENT' ? 'bg-green-100 text-green-800' :
                    item.pr_status === 'UNSENT' ? 'bg-orange-100 text-orange-700' :
                    'bg-gray-100 text-gray-400'
                  }`}>
                    {item.pr_status || '—'}
                  </span>
                </td>
                <td className="w-24 text-xs">{new Date(item.created_at).toLocaleDateString('id-ID')}</td>
                <td className="w-20">
                  <div className="relative" ref={openActionId === item.id ? actionRef : null}>
                    <button onClick={() => setOpenActionId(openActionId === item.id ? null : item.id)} className="p-1.5 rounded hover:bg-gray-100 border border-gray-300">
                      <MoreVertical size={14} />
                    </button>
                    {openActionId === item.id && (
                      <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[140px]">
                        <button onClick={() => { handleOpenDialog(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50">Edit</button>
                        <button onClick={() => { handlePrintSPK(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-purple-50 text-purple-700">🖨️ Print SPK</button>
                        {item.pr_status !== 'SENT' ? (
                          <button onClick={() => { handleTogglePR(item, 'SENT'); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 text-green-700">✓ Send PR</button>
                        ) : (
                          <button onClick={() => { handleTogglePR(item, 'UNSENT'); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-orange-50 text-orange-600">✗ Unsend PR</button>
                        )}
                        <button onClick={() => { handleDelete(item.id); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600">Delete</button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {emptyRows.map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-8">
                {Array(16).fill(null).map((_, i) => <td key={i}>&nbsp;</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && !isLoading && <div className="text-center py-8 text-gray-500">No data found</div>}
      </div>}

      {/* Add/Edit Dialog */}
      <BaseDialog isOpen={isDialogOpen} title={editingItem ? 'Edit Work Order' : 'Add Work Order'} onClose={() => { setIsDialogOpen(false); setEditingItem(null) }} maxWidth="max-w-4xl"
        actions={
          <>
            <button onClick={() => { setIsDialogOpen(false); setEditingItem(null) }} className="btn btn-secondary">Cancel</button>
            <button onClick={handleSave} className="btn btn-primary">Save</button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <h3 className="font-semibold text-sm text-gray-800">Work Order Info</h3>
            <input type="text" placeholder="Work Order Number (auto if empty)" value={formData.work_order_number} onChange={e => setFormData({ ...formData, work_order_number: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="text" placeholder="Order Number (from Sales Order)" value={formData.order_number} onChange={e => setFormData({ ...formData, order_number: e.target.value })} className="w-full px-2 py-1 border rounded text-xs bg-gray-50" readOnly={!!editingItem} />
            <select value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })} className="w-full px-2 py-1 border rounded text-xs bg-white">
              <option value="OPEN">OPEN</option>
              <option value="CLOSED">CLOSED</option>
            </select>
            <SearchableSelect options={customerOptions} value={formData.customer_name} onChange={val => setFormData({ ...formData, customer_name: val })} placeholder="Select customer..." />
            <input type="text" placeholder="Or type customer name" value={formData.customer_name} onChange={e => setFormData({ ...formData, customer_name: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-gray-500">Progress (%)</label>
                <input type="number" min={0} max={100} value={formData.progress} onChange={e => setFormData({ ...formData, progress: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
              <div>
                <label className="text-xs text-gray-500">Schedule PR</label>
                <input type="text" placeholder="e.g. PR-001" value={formData.schedule_pr} onChange={e => setFormData({ ...formData, schedule_pr: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-gray-500">Schedule Start</label>
                <input type="date" value={formData.schedule_start} onChange={e => setFormData({ ...formData, schedule_start: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
              <div>
                <label className="text-xs text-gray-500">Schedule End</label>
                <input type="date" value={formData.schedule_end} onChange={e => setFormData({ ...formData, schedule_end: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
            </div>
            <div>
              <label className="text-xs text-gray-500">Schedule Delivery</label>
              <input type="date" value={formData.schedule_delivery} onChange={e => setFormData({ ...formData, schedule_delivery: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
            <div>
              <label className="text-xs text-gray-500">PR to Purchasing</label>
              <div className="flex gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, pr_status: 'SENT' })}
                  className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${formData.pr_status === 'SENT' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-600 border-gray-300 hover:border-green-400'}`}
                >
                  ✓ SENT
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, pr_status: 'UNSENT' })}
                  className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${formData.pr_status === 'UNSENT' ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-300 hover:border-orange-400'}`}
                >
                  ✗ UNSENT
                </button>
              </div>
            </div>
            {formData.schedule_start && formData.schedule_end && formData.schedule_delivery && formData.pr_status === 'SENT' && (
              <div className="bg-green-50 border border-green-200 rounded p-2 text-xs text-green-700">
                ✓ All fields filled + PR Sent → Status will auto-close on save
              </div>
            )}
            <textarea placeholder="Notes" value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" rows={2} />
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-sm text-gray-800">Product</h3>
            <SearchableSelect options={productOptions} value={formData.product_code} onChange={handleSelectProduct} placeholder="Select product..." />
            <input type="text" placeholder="Product Code" value={formData.product_code} onChange={e => setFormData({ ...formData, product_code: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="text" placeholder="Product Name" value={formData.product_name} onChange={e => setFormData({ ...formData, product_name: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="text" placeholder="Pad Code" value={formData.pad_code} onChange={e => setFormData({ ...formData, pad_code: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <div>
              <label className="text-xs text-gray-500">Quantity</label>
              <input type="number" value={formData.quantity || ''} onChange={e => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
          </div>
        </div>
      </BaseDialog>

      {/* Import Dialog */}
      <BaseDialog isOpen={isImportDialogOpen} title="Import Work Order from Excel" onClose={() => setIsImportDialogOpen(false)}
        actions={
          <>
            <button onClick={() => setIsImportDialogOpen(false)} className="btn btn-secondary">Cancel</button>
            <button onClick={() => {
              const fi = document.getElementById('wo-import-file') as HTMLInputElement
              if (fi?.files?.[0]) handleImport({ target: fi } as any)
              else setToast({ message: 'Please select a file first', type: 'error' })
            }} className="btn btn-primary" disabled={isImporting}>
              {isImporting ? 'Importing...' : 'Import'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">Upload Excel (.xlsx) with columns: <b>SPK No</b>, Order Number, Customer, Product Code, Product Name, Qty, Unit, Progress, Remaining, Status, Schedule Date, Schedule End Date, Created Date, Notes</p>
          <input id="wo-import-file" type="file" accept=".xlsx,.xls" className="w-full px-3 py-2 border rounded-lg" />
        </div>
      </BaseDialog>

      {/* BOM Input Dialog */}
      <BaseDialog isOpen={bomDialogOpen} title={`BOM — ${bomWorkOrder?.product_name}`} onClose={() => { setBomDialogOpen(false); setBomWorkOrder(null) }} maxWidth="max-w-2xl"
        actions={<><button onClick={() => { setBomDialogOpen(false); setBomWorkOrder(null) }} className="btn btn-secondary">Cancel</button><button onClick={() => handleBOMSave(false)} className="btn btn-secondary">Save Only</button><button onClick={() => handleBOMSave(true)} className="btn btn-primary">Save & Send PR</button></>}
      >
        <div className="space-y-3">
          {bomItems.length === 0 && (
            <div className="text-sm text-gray-600 bg-blue-50 p-2 rounded">
              No BOM found for this product. Please add materials and their ratios below:
            </div>
          )}

          {bomItems.length > 0 && (
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-3 py-2 text-left">Material Code</th>
                    <th className="px-3 py-2 text-left">Material Name</th>
                    <th className="px-3 py-2 text-right w-24">Ratio</th>
                    <th className="px-3 py-2 text-center w-12">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {bomItems.map((item, idx) => (
                    <tr key={idx} className="border-t">
                      <td className="px-3 py-2">{item.material_code}</td>
                      <td className="px-3 py-2">{item.nama_material}</td>
                      <td className="px-3 py-2 text-right">{item.ratio}</td>
                      <td className="px-3 py-2 text-center">
                        <button onClick={() => handleBOMRemoveItem(idx)} className="text-red-600 hover:text-red-800 font-bold">✕</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="bg-gray-50 p-3 rounded border space-y-2">
            <div className="text-xs font-semibold text-gray-700">Add New Material</div>
            <select onChange={e => {
              const selected = materialsList.find(m => m.id === e.target.value)
              if (selected) {
                setNewBomItem({ material_code: selected.material_code, nama_material: selected.material_name, ratio: '' })
              }
            }} className="w-full px-2 py-1 border rounded text-xs bg-white">
              <option value="">Select Material...</option>
              {materialsList.map(m => <option key={m.id} value={m.id}>{m.material_name} ({m.material_code})</option>)}
            </select>
            <div className="text-xs text-gray-500 py-1">Or enter manually:</div>
            <input type="text" placeholder="Material Code" value={newBomItem.material_code} onChange={e => setNewBomItem({ ...newBomItem, material_code: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="text" placeholder="Material Name" value={newBomItem.nama_material} onChange={e => setNewBomItem({ ...newBomItem, nama_material: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="number" placeholder="Ratio (e.g., 0.5, 1, 2)" step="0.1" value={newBomItem.ratio} onChange={e => setNewBomItem({ ...newBomItem, ratio: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <button onClick={handleBOMAddItem} className="w-full px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">+ Add Material</button>
          </div>
        </div>
      </BaseDialog>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* SPK Preview Modal */}
      {spkPreviewOpen && (
        <div className="fixed inset-0 z-[9999] bg-black bg-opacity-60 flex flex-col">
          <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
            <span className="font-semibold text-sm">SPK Preview — {spkPreviewItem?.work_order_number}</span>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  const iframe = document.getElementById('spk-preview-iframe') as HTMLIFrameElement
                  iframe?.contentWindow?.print()
                }}
                className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 flex items-center gap-2"
              >
                🖨️ Print
              </button>
              <button
                onClick={() => {
                  const blob = new Blob([spkPreviewHtml], { type: 'text/html' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = `${spkPreviewItem?.work_order_number || 'spk'}.html`
                  a.click()
                  URL.revokeObjectURL(url)
                }}
                className="px-4 py-1.5 bg-green-600 text-white rounded text-sm hover:bg-green-700 flex items-center gap-2"
              >
                💾 Save
              </button>
              <button
                onClick={() => { setSpkPreviewOpen(false); setSpkPreviewHtml('') }}
                className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500"
              >
                ✕ Close
              </button>
            </div>
          </div>
          <iframe
            id="spk-preview-iframe"
            srcDoc={spkPreviewHtml}
            className="flex-1 w-full bg-white"
            title="SPK Preview"
          />
        </div>
      )}

      {/* Schedule Gantt View */}
      {activeTab === 'schedule' && (() => {
        const [y, m] = scheduleMonth.split('-').map(Number)
        const daysInMonth = new Date(y, m, 0).getDate()
        const days = Array.from({ length: daysInMonth }, (_, i) => i + 1)
        const filteredSchedule = scheduleData.filter(wo => {
          const matchSearch = !scheduleSearch.trim() ||
            wo.work_order_number?.toLowerCase().includes(scheduleSearch.toLowerCase()) ||
            wo.order_number?.toLowerCase().includes(scheduleSearch.toLowerCase()) ||
            wo.customer_name?.toLowerCase().includes(scheduleSearch.toLowerCase()) ||
            wo.product_name?.toLowerCase().includes(scheduleSearch.toLowerCase())
          const matchStatus = scheduleStatusFilter === 'all' || wo.status === scheduleStatusFilter
          return matchSearch && matchStatus
        })
        return (
          <div className="flex flex-col h-full">
            <div className="overflow-auto flex-1">
              <table className="text-xs border-collapse" style={{ minWidth: `${144 + 144 + 160 + 128 + 64 + daysInMonth * 32}px` }}>
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-30 bg-gradient-to-r from-gray-50 to-gray-100 px-2 py-2 text-left w-36 border-b border-r border-gray-200 font-semibold text-gray-700">WO Number</th>
                    <th className="sticky left-36 top-0 z-30 bg-gradient-to-r from-gray-50 to-gray-100 px-2 py-2 text-left w-36 border-b border-r border-gray-200 font-semibold text-gray-700">Order No</th>
                    <th className="sticky top-0 z-20 bg-gradient-to-r from-gray-50 to-gray-100 px-2 py-2 text-left w-40 border-b border-r border-gray-200 font-semibold text-gray-700">Item</th>
                    <th className="sticky top-0 z-20 bg-gradient-to-r from-gray-50 to-gray-100 px-2 py-2 text-left w-32 border-b border-r border-gray-200 font-semibold text-gray-700">Customer</th>
                    <th className="sticky top-0 z-20 bg-gradient-to-r from-gray-50 to-gray-100 px-2 py-2 text-right w-16 border-b border-r border-gray-200 font-semibold text-gray-700">Qty</th>
                    {days.map(d => (
                      <th key={d} className="sticky top-0 z-20 bg-gradient-to-r from-gray-50 to-gray-100 px-1 py-2 text-center w-8 border-b border-r border-gray-200 font-normal text-gray-600">{d}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredSchedule.length === 0 ? (
                    <tr><td colSpan={5 + daysInMonth} className="text-center py-8 text-gray-400">No data for this month</td></tr>
                  ) : filteredSchedule.map((wo, idx) => (
                    <tr key={wo.id} className={idx % 2 === 0 ? 'bg-white hover:bg-blue-50' : 'bg-gray-50 hover:bg-blue-50'}>
                      <td className="sticky left-0 z-10 bg-inherit px-2 py-1.5 font-medium text-blue-700 border-b border-r border-gray-200 truncate max-w-[144px]" title={wo.work_order_number}>{wo.work_order_number}</td>
                      <td className="sticky left-36 z-10 bg-inherit px-2 py-1.5 text-gray-700 border-b border-r border-gray-200 truncate max-w-[144px]" title={wo.order_number}>{wo.order_number}</td>
                      <td className="px-2 py-1.5 text-gray-800 border-b border-r border-gray-200 truncate max-w-[160px]" title={wo.product_name}>{wo.product_name}</td>
                      <td className="px-2 py-1.5 text-gray-700 border-b border-r border-gray-200 truncate max-w-[128px]" title={wo.customer_name}>{wo.customer_name}</td>
                      <td className="px-2 py-1.5 text-right text-gray-700 border-b border-r border-gray-200">{wo.quantity?.toLocaleString('id-ID')}</td>
                      {days.map(d => {
                        const color = getDotColor(wo, d)
                        return (
                          <td key={d} className="px-1 py-1.5 text-center border-b border-r border-gray-100">
                            {color ? (
                              <span className={`inline-block w-3 h-3 rounded-full ${
                                color === 'green' ? 'bg-green-500' :
                                color === 'yellow' ? 'bg-yellow-400' :
                                'bg-red-500'
                              }`} />
                            ) : null}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center gap-4 px-3 py-2 bg-gray-50 text-xs text-gray-500 border-t border-gray-200 flex-shrink-0">
              <span className="text-gray-400">{filteredSchedule.length} of {scheduleData.length} work orders</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> Production</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-yellow-400 inline-block" /> Delivery</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-red-500 inline-block" /> Closed</span>
            </div>
          </div>
        )
      })()}
    </TableLayout>
  )
}
