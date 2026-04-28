import { useState, useEffect, useRef } from 'react'
import { DeliveryNote, deliveryNoteAPI } from '@/api/deliveryNote'
import { salesOrderAPI } from '@/api/salesOrder'
import { workOrderAPI } from '@/api/workOrder'
import { sjRecapAPI, SJRecap } from '@/api/sjRecap'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { MoreVertical, Download, Upload, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'bg-yellow-100 text-yellow-800',
  CLOSED: 'bg-green-100 text-green-800',
}

const emptyForm = (): Omit<DeliveryNote, 'id' | 'created_at' | 'updated_at' | 'updated_by'> => ({
  sj_no: '', delivery_date: new Date().toISOString().split('T')[0],
  order_number: '', customer: '', product_code: '', product_name: '',
  qty: 0, unit: 'PCS', spk_no: '', driver: '', vehicle_no: '',
  status: 'OPEN', signed_doc: false, received_date: null, notes: '', description: '',
  dn_items: [], signed_file_url: '', signed_file_name: '',
})

export const DeliveryNotePage = () => {
  const [data, setData] = useState<DeliveryNote[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<DeliveryNote | null>(null)
  const [formData, setFormData] = useState(emptyForm())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [printSelectOpen, setPrintSelectOpen] = useState(false)
  const [printItem, setPrintItem] = useState<DeliveryNote | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewHtml, setPreviewHtml] = useState('')

  // Signed SJ upload
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false)
  const [uploadTarget, setUploadTarget] = useState<DeliveryNote | null>(null)
  const [signedFile, setSignedFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [salesOrders, setSalesOrders] = useState<any[]>([])
  const [workOrders, setWorkOrders] = useState<any[]>([])
  const [soSearch, setSoSearch] = useState('')
  const [showSoDropdown, setShowSoDropdown] = useState(false)
  const actionRef = useRef<HTMLDivElement>(null)

  const totalPages = Math.ceil(totalItems / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems)
  const emptyRows = Array(Math.max(0, rowsPerPage - data.length)).fill(null)

  useEffect(() => { loadData() }, [currentPage, rowsPerPage, searchQuery, dateFilter, dateFrom, dateTo, statusFilter])
  useEffect(() => {
    salesOrderAPI.exportAll().then(r => setSalesOrders(r)).catch(() => {})
    workOrderAPI.exportAll().then(r => setWorkOrders(r)).catch(() => {})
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
        ? await deliveryNoteAPI.search(searchQuery, currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
        : await deliveryNoteAPI.getAll(currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      setData(result.data); setTotalItems(result.total)
    } catch (e: any) { setToast({ message: `Failed to load: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  const handleOpenDialog = async (item?: DeliveryNote) => {
    if (item) {
      setEditingItem(item); setFormData({ ...item })
    } else {
      setEditingItem(null)
      const sj_no = await deliveryNoteAPI.generateSJNo()
      setFormData({ ...emptyForm(), sj_no })
    }
    setSoSearch(''); setShowSoDropdown(false)
    setIsDialogOpen(true)
  }

  const handleSelectSO = (so: any) => {
    const wo = workOrders.find(w => w.order_number === so.order_number)
    const allSoLines = salesOrders.filter(s => s.order_number === so.order_number)
    const autoItems = allSoLines.map(s => ({
      product_code: s.product_code || '',
      product_name: s.product_name || '',
      qty: s.remaining ?? s.quantity ?? 0,  // default = remaining
      unit: s.unit || 'PCS',
      description: '',
      _so_id: s.id,           // untuk update remaining saat save
      _remaining: s.remaining ?? s.quantity ?? 0,
      _order_qty: s.quantity ?? 0,
    }))
    setFormData(f => ({
      ...f,
      order_number: so.order_number,
      customer: so.customer_name || '',
      product_code: allSoLines[0]?.product_code || '',
      product_name: allSoLines[0]?.product_name || '',
      qty: allSoLines[0]?.remaining ?? allSoLines[0]?.quantity ?? 0,
      unit: allSoLines[0]?.unit || 'PCS',
      spk_no: wo?.work_order_number || '',
      delivery_date: wo?.schedule_delivery ? wo.schedule_delivery.split('T')[0] : f.delivery_date,
      dn_items: autoItems,
    }))
    setSoSearch(''); setShowSoDropdown(false)
  }

  const handleSave = async () => {
    if (!formData.sj_no || !formData.delivery_date) {
      setToast({ message: 'SJ No dan Delivery Date wajib diisi', type: 'error' }); return
    }
    try {
      if (editingItem) await deliveryNoteAPI.update(editingItem.id, formData)
      else await deliveryNoteAPI.create(formData)

      // Update remaining di SO per item yang di-checked dan punya _so_id
      const checkedItems = formData.dn_items.filter((it: any) => it._checked !== false && it._so_id)
      if (checkedItems.length > 0) {
        const { salesOrderAPI } = await import('@/api/salesOrder')
        await Promise.allSettled(checkedItems.map(async (it: any) => {
          const newRemaining = Math.max(0, (it._remaining ?? 0) - (it.qty || 0))
          await salesOrderAPI.update(it._so_id, { remaining: newRemaining })
        }))
      }

      setIsDialogOpen(false); setEditingItem(null); loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this record?')) return
    try { await deliveryNoteAPI.delete(id); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handlePrint = (item: DeliveryNote) => { setPrintItem(item); setPrintSelectOpen(true) }

  const handleUploadSigned = (item: DeliveryNote) => {
    setUploadTarget(item); setSignedFile(null); setUploadDialogOpen(true); setOpenActionId(null)
  }

  const handleSaveSignedFile = async () => {
    if (!uploadTarget || !signedFile) { setToast({ message: 'Please select a file', type: 'error' }); return }
    setIsUploading(true)
    try {
      const { url, name } = await deliveryNoteAPI.uploadSignedFile(uploadTarget.sj_no, signedFile)
      await deliveryNoteAPI.update(uploadTarget.id, {
        signed_file_url: url,
        signed_file_name: name,
        signed_doc: true,
        status: 'CLOSED',
      })
      setUploadDialogOpen(false); setUploadTarget(null); setSignedFile(null)
      loadData()
      setToast({ message: 'Signed SJ uploaded successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Upload failed: ${e.message}`, type: 'error' }) }
    finally { setIsUploading(false) }
  }

  const handleGeneratePreview = async (templateKey: string) => {
    if (!printItem) return
    setPrintSelectOpen(false)
    try {
      const toBase64 = async (url: string) => {
        try { const res = await fetch(url); const blob = await res.blob(); return new Promise<string>(resolve => { const r = new FileReader(); r.onloadend = () => resolve(r.result as string); r.onerror = () => resolve(''); r.readAsDataURL(blob) }) }
        catch { return '' }
      }
      const logo = await toBase64('/tljp.png')
      const params = {
        logo,
        company: { companyName: 'PT. TRIMA LAKSANA JAYA PRATAMA', address: 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi' },
        item: {
          soNo: printItem.order_number,
          customer: printItem.customer,
          product: printItem.product_name,
          qty: printItem.qty,
          qtyProduced: printItem.qty,
          sjDate: printItem.delivery_date,
          soLines: printItem.dn_items && printItem.dn_items.length > 0
            ? printItem.dn_items.filter((it: any) => it._checked !== false).map(it => ({ itemSku: it.product_code, productName: it.product_name, qty: it.qty, description: it.description }))
            : [{ itemSku: printItem.product_code, productName: printItem.product_name, qty: printItem.qty, spkNo: printItem.spk_no, description: printItem.description }],
          items: printItem.dn_items && printItem.dn_items.length > 0
            ? printItem.dn_items.filter((it: any) => it._checked !== false).map(it => ({ product: it.product_name, productCode: it.product_code, qty: it.qty, unit: it.unit, description: it.description, soNo: printItem.order_number }))
            : [{ product: printItem.product_name, productCode: printItem.product_code, qty: printItem.qty, unit: printItem.unit, spkNo: printItem.spk_no, soNo: printItem.order_number, description: printItem.description }],
          specNote: printItem.notes,
        },
        sjData: { sjNo: printItem.sj_no, sjDate: printItem.delivery_date, driver: printItem.driver, vehicleNo: printItem.vehicle_no },
        products: [],
      }
      let html = ''
      const { generatePackagingRecapHtmlByTemplate } = await import('@/pdf/packaging-delivery-recap-templates')
      const templateId = templateKey === 'recap_1' ? 1 : templateKey === 'recap_2' ? 2 : templateKey === 'recap_3' ? 3 : 4
      html = generatePackagingRecapHtmlByTemplate(templateId, params)
      setPreviewHtml(html); setPreviewOpen(true)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.size || !window.confirm(`Delete ${selectedIds.size} items?`)) return
    try { await deliveryNoteAPI.bulkDelete(Array.from(selectedIds)); setSelectedIds(new Set()); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleExport = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getDateRange()
      const all = await deliveryNoteAPI.exportAll(searchQuery.trim() || undefined, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      const ws = XLSX.utils.json_to_sheet(all.map((item, i) => ({
        'NO': i+1, 'SJ No': item.sj_no, 'Delivery Date': item.delivery_date,
        'Order Number': item.order_number, 'Customer': item.customer,
        'Product Code': item.product_code, 'Product Name': item.product_name,
        'Qty': item.qty, 'Unit': item.unit, 'SPK No': item.spk_no,
        'Driver': item.driver, 'Vehicle No': item.vehicle_no,
        'Status': item.status, 'Signed Doc': item.signed_doc ? 'Yes' : 'No',
        'Received Date': item.received_date || '', 'Notes': item.notes,
      })))
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Delivery Note')
      XLSX.writeFile(wb, `delivery_note_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${all.length} records`, type: 'success' })
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setIsImporting(true); setIsImportDialogOpen(false)
    setToast({ message: 'Importing...', type: 'info' })

    // Parse date dari berbagai format: DD/MM/YYYY, YYYY-MM-DD, Excel serial
    const parseDate = (val: any): string => {
      if (!val) return new Date().toISOString().split('T')[0]
      const s = val.toString().trim()
      // Excel serial number
      if (/^\d{5}$/.test(s)) {
        const d = new Date((parseInt(s) - 25569) * 86400 * 1000)
        return d.toISOString().split('T')[0]
      }
      // DD/MM/YYYY
      const ddmm = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
      if (ddmm) return `${ddmm[3]}-${ddmm[2].padStart(2,'0')}-${ddmm[1].padStart(2,'0')}`
      // YYYY-MM-DD already
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10)
      return new Date().toISOString().split('T')[0]
    }
    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const bytes = new Uint8Array(event.target?.result as ArrayBuffer)
        const wb = XLSX.read(bytes, { type: 'array' })
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }) as any[]
        console.log('[DN Import] First row keys:', rows[0] ? Object.keys(rows[0]) : 'no rows')
        console.log('[DN Import] First row:', rows[0])
        const getF = (row: any, ...keys: string[]) => { for (const k of keys) { if (row[k] !== undefined && row[k] !== '') return row[k] } return '' }
        const valid = rows.filter(r => getF(r, 'SJ No', 'sj_no', 'SJ NO', 'SJNO', 'Sj No').toString().trim() !== '')
        console.log('[DN Import] Total rows:', rows.length, 'Valid:', valid.length)
        let success = 0, failed = 0
        for (let i = 0; i < valid.length; i += 10) {
          const results = await Promise.allSettled(valid.slice(i, i+10).map(row => deliveryNoteAPI.create({
            sj_no: getF(row, 'SJ No', 'SJ NO', 'sj_no').toString().trim(),
            delivery_date: parseDate(getF(row, 'Delivery Date', 'DELIVERY DATE', 'delivery_date')),
            order_number: getF(row, 'Order Number', 'SO NO', 'SO No', 'order_number') || '',
            customer: getF(row, 'Customer', 'CUSTOMER', 'customer') || '',
            product_code: getF(row, 'Product Code', 'PRODUCT CODE', 'product_code') || '',
            product_name: getF(row, 'Product Name', 'PRODUCT NAME', 'product_name') || '',
            qty: parseInt(getF(row, 'Qty', 'QTY', 'qty') || 0),
            unit: getF(row, 'Unit', 'UNIT', 'unit') || 'PCS',
            spk_no: getF(row, 'SPK No', 'SPK NO', 'spk_no') || '',
            driver: getF(row, 'Driver', 'DRIVER', 'driver') || '',
            vehicle_no: getF(row, 'Vehicle No', 'VEHICLE NO', 'vehicle_no') || '',
            status: getF(row, 'Status', 'STATUS', 'status') || 'OPEN',
            signed_doc: getF(row, 'Signed Doc', 'SIGNED DOC', 'signed_doc').toString().toLowerCase() === 'yes',
            received_date: parseDate(getF(row, 'Received Date', 'RECEIVED DATE', 'received_date')) || null,
            notes: getF(row, 'Notes', 'NOTES', 'notes') || '',
            description: '',
            dn_items: [],
            signed_file_url: '',
            signed_file_name: '',
          })))
          results.forEach(r => {
            if (r.status === 'fulfilled') success++
            else { failed++; console.error('[DN Import] Row failed:', r.reason?.message || r.reason) }
          })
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
  const f = (key: keyof typeof formData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setFormData({ ...formData, [key]: e.target.type === 'number' ? parseInt((e.target as HTMLInputElement).value) || 0 : e.target.value })

  // ── Recap Tab State ──────────────────────────────────────────────
  type ActiveTab = 'delivery_note' | 'recap' | 'history'
  const [activeTab, setActiveTab] = useState<ActiveTab>('delivery_note')
  const [recapCustomer, setRecapCustomer] = useState('')
  const [recapCustomerSearch, setRecapCustomerSearch] = useState('')
  const [showRecapCustomerDropdown, setShowRecapCustomerDropdown] = useState(false)
  const [recapItems, setRecapItems] = useState<Array<{
    product_code: string; product_name: string; qty: number; unit: string; description: string
    sj_no?: string; order_number?: string; _checked: boolean
  }>>([])
  const [recapPreviewOpen, setRecapPreviewOpen] = useState(false)
  const [recapPreviewHtml, setRecapPreviewHtml] = useState('')
  const [recapTemplateOpen, setRecapTemplateOpen] = useState(false)
  const [recapDriver, setRecapDriver] = useState('')
  const [recapVehicle, setRecapVehicle] = useState('')
  const [recapDate, setRecapDate] = useState(new Date().toISOString().split('T')[0])
  // History state
  const [historyData, setHistoryData] = useState<SJRecap[]>([])
  const [historyTotal, setHistoryTotal] = useState(0)
  const [historyPage, setHistoryPage] = useState(1)
  const [historySearch, setHistorySearch] = useState('')
  const [historyLoading, setHistoryLoading] = useState(false)
  const historyRowsPerPage = 20
  const [editRecapOpen, setEditRecapOpen] = useState(false)
  const [editRecapData, setEditRecapData] = useState<SJRecap | null>(null)

  // Unique customers from DN + SO
  const allCustomers = Array.from(new Set([
    ...data.map(d => d.customer).filter(Boolean),
    ...salesOrders.map((s: any) => s.customer_name).filter(Boolean),
  ])).sort()

  const loadHistory = async () => {
    try {
      setHistoryLoading(true)
      const result = historySearch.trim()
        ? await sjRecapAPI.search(historySearch, historyPage, historyRowsPerPage)
        : await sjRecapAPI.getAll(historyPage, historyRowsPerPage)
      setHistoryData(result.data); setHistoryTotal(result.total)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setHistoryLoading(false) }
  }

  const handleReprintRecap = async (recap: SJRecap) => {
    try {
      const toBase64 = async (url: string) => {
        try { const res = await fetch(url); const blob = await res.blob(); return new Promise<string>(resolve => { const r = new FileReader(); r.onloadend = () => resolve(r.result as string); r.onerror = () => resolve(''); r.readAsDataURL(blob) }) }
        catch { return '' }
      }
      const logo = await toBase64('/tljp.png')
      const params = {
        logo,
        company: { companyName: 'PT. TRIMA LAKSANA JAYA PRATAMA', address: 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi' },
        item: {
          soNo: recap.po_nos.join(', '),
          customer: recap.customer,
          sjDate: recap.recap_date,
          items: recap.items.map(it => ({ product: it.product_name, productCode: it.product_code, qty: it.qty, unit: it.unit, description: it.description, soNo: it.order_number })),
          soLines: recap.items.map(it => ({ itemSku: it.product_code, productName: it.product_name, qty: it.qty, description: it.description })),
          specNote: recap.notes,
          sjList: recap.sj_list,
          poNos: recap.po_nos,
        },
        sjData: { sjNo: recap.sj_recap_no, sjDate: recap.recap_date, driver: recap.driver, vehicleNo: recap.vehicle_no },
        products: [],
      }
      const { generatePackagingRecapHtmlByTemplate } = await import('@/pdf/packaging-delivery-recap-templates')
      const html = generatePackagingRecapHtmlByTemplate(recap.template_id || 1, params)
      setRecapPreviewHtml(html); setRecapPreviewOpen(true)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleEditRecapSave = async () => {
    if (!editRecapData) return
    try {
      const { id, created_at, updated_at, updated_by, ...payload } = editRecapData
      await sjRecapAPI.update(id, payload)
      setEditRecapOpen(false); setEditRecapData(null)
      loadHistory()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleRecapSelectCustomer = async (customer: string) => {
    setRecapCustomer(customer)
    setRecapCustomerSearch('')
    setShowRecapCustomerDropdown(false)
    try {
      // Fetch ALL DN untuk customer ini (bukan cuma page yang aktif)
      const allDN = await deliveryNoteAPI.exportAll(undefined, undefined, undefined, undefined)
      const customerDN = allDN.filter(d => d.customer === customer)

      const dnItems = customerDN.flatMap(d => {
        if (d.dn_items && (d.dn_items as any[]).length > 0) {
          return (d.dn_items as any[]).map(it => ({
            product_code: it.product_code || d.product_code,
            product_name: it.product_name || d.product_name,
            qty: it.qty || d.qty,
            unit: it.unit || d.unit,
            description: it.description || '',
            sj_no: d.sj_no,
            order_number: d.order_number,
            _checked: true,
          }))
        }
        return [{
          product_code: d.product_code,
          product_name: d.product_name,
          qty: d.qty,
          unit: d.unit,
          description: '',
          sj_no: d.sj_no,
          order_number: d.order_number,
          _checked: true,
        }]
      })

      const soItems = salesOrders
        .filter((s: any) => s.customer_name === customer)
        .map((s: any) => ({
          product_code: s.product_code || '',
          product_name: s.product_name || '',
          qty: s.quantity || 0,
          unit: s.unit || 'PCS',
          description: '',
          sj_no: '',
          order_number: s.order_number,
          _checked: false,
        }))

      // Merge, deduplicate by product_code+order_number+sj_no
      const seen = new Set<string>()
      const merged = [...dnItems, ...soItems].filter(it => {
        const key = `${it.product_code}|${it.order_number}|${it.sj_no}`
        if (seen.has(key)) return false
        seen.add(key); return true
      })
      setRecapItems(merged)
    } catch (e: any) {
      setToast({ message: `Failed to load data: ${e.message}`, type: 'error' })
    }
  }

  const handleSaveRecapToHistory = async () => {
    const checkedItems = recapItems.filter(it => it._checked)
    if (checkedItems.length === 0) { setToast({ message: 'Pilih minimal 1 item', type: 'error' }); return }
    try {
      const recapSjNo = await deliveryNoteAPI.generateSJNo()
      const sjList = checkedItems.map(it => it.sj_no || '')
      const poNos = [...new Set(checkedItems.map(it => it.order_number).filter(Boolean))]
      await sjRecapAPI.create({
        sj_recap_no: recapSjNo,
        recap_date: recapDate,
        customer: recapCustomer,
        driver: recapDriver,
        vehicle_no: recapVehicle,
        template_id: 1,
        items: checkedItems.map(it => ({ product_code: it.product_code, product_name: it.product_name, qty: it.qty, unit: it.unit, description: it.description, sj_no: it.sj_no, order_number: it.order_number })),
        sj_list: sjList as string[],
        po_nos: poNos as string[],
        notes: '',
      })
      setToast({ message: `Saved to history: ${recapSjNo}`, type: 'success' })
      if (activeTab === 'history') loadHistory()
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleRecapPrint = async (templateKey: string) => {
    setRecapTemplateOpen(false)
    try {
      const toBase64 = async (url: string) => {
        try { const res = await fetch(url); const blob = await res.blob(); return new Promise<string>(resolve => { const r = new FileReader(); r.onloadend = () => resolve(r.result as string); r.onerror = () => resolve(''); r.readAsDataURL(blob) }) }
        catch { return '' }
      }
      const logo = await toBase64('/tljp.png')
      const checkedItems = recapItems.filter(it => it._checked)

      // Generate SJ Recap number
      const recapSjNo = await deliveryNoteAPI.generateSJNo()

      // sjList = SJ No per item (untuk template 'sj' description)
      const sjList = checkedItems.map(it => it.sj_no || '')
      // poNos = unique order numbers
      const poNos = [...new Set(checkedItems.map(it => it.order_number).filter(Boolean))]

      const params = {
        logo,
        company: { companyName: 'PT. TRIMA LAKSANA JAYA PRATAMA', address: 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi' },
        item: {
          soNo: poNos.join(', '),
          customer: recapCustomer,
          sjDate: recapDate,
          items: checkedItems.map(it => ({
            product: it.product_name,
            productCode: it.product_code,
            qty: it.qty,
            unit: it.unit,
            description: it.description,
            soNo: it.order_number,
          })),
          soLines: checkedItems.map(it => ({ itemSku: it.product_code, productName: it.product_name, qty: it.qty, description: it.description })),
          specNote: '',
          sjList,   // per-item SJ numbers untuk template 'sj'
          poNos,    // unique PO numbers untuk template 'po'
        },
        sjData: { sjNo: recapSjNo, sjDate: recapDate, driver: recapDriver, vehicleNo: recapVehicle },
        products: [],
      }
      const { generatePackagingRecapHtmlByTemplate } = await import('@/pdf/packaging-delivery-recap-templates')
      const templateId = templateKey === 'recap_1' ? 1 : templateKey === 'recap_2' ? 2 : templateKey === 'recap_3' ? 3 : 4
      const html = generatePackagingRecapHtmlByTemplate(templateId, params)

      // Save to history
      try {
        await sjRecapAPI.create({
          sj_recap_no: recapSjNo,
          recap_date: recapDate,
          customer: recapCustomer,
          driver: recapDriver,
          vehicle_no: recapVehicle,
          template_id: templateId,
          items: checkedItems.map(it => ({ product_code: it.product_code, product_name: it.product_name, qty: it.qty, unit: it.unit, description: it.description, sj_no: it.sj_no, order_number: it.order_number })),
          sj_list: sjList as string[],
          po_nos: poNos as string[],
          notes: '',
        })
        // Refresh history jika sedang di tab history
        if (activeTab === 'history') loadHistory()
      } catch (e) { console.error('Failed to save recap history:', e) }

      setRecapPreviewHtml(html); setRecapPreviewOpen(true)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  return (
    <TableLayout title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex border border-gray-200 rounded-lg overflow-hidden flex-shrink-0">
            <button onClick={() => setActiveTab('delivery_note')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'delivery_note' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>Delivery Note</button>
            <button onClick={() => setActiveTab('recap')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'recap' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>Recap</button>
            <button onClick={() => { setActiveTab('history'); loadHistory() }} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'history' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>History Recap</button>
          </div>
          {activeTab === 'delivery_note' && <>
          <div className="flex-1 min-w-0">
            <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search SJ No, Order No, Customer, Product..." />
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
              <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
              <span className="text-gray-400 text-sm">–</span>
              <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
            </>
          )}
          </>}
        </div>
      }
      actions={
        activeTab === 'delivery_note' ? (
        <>
          <select value={rowsPerPage} onChange={e => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1) }} className="px-3 py-2 border border-gray-300 rounded-lg text-sm w-24">
            <option value={20}>20</option><option value={50}>50</option><option value={100}>100</option>
          </select>
          <button onClick={() => handleOpenDialog()} className="btn btn-primary whitespace-nowrap">+ Add New</button>
          <button onClick={handleExport} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap"><Download size={18} /> Export</button>
          <button onClick={() => setIsImportDialogOpen(true)} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap"><Upload size={18} /> Import</button>
        </>
        ) : (
        <></>
        )
      }
      pagination={activeTab === 'delivery_note' ? <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={totalItems} startIndex={startIndex} endIndex={endIndex} onPageChange={setCurrentPage} /> : undefined}
    >
      {selectedIds.size > 0 && activeTab === 'delivery_note' && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center justify-between">
          <span className="text-sm text-blue-800">{selectedIds.size} selected</span>
          <button onClick={handleBulkDelete} className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700">Delete Selected</button>
        </div>
      )}
      {activeTab === 'delivery_note' && <div className="table-container">
        <table className="table table-fixed w-full">
          <thead>
            <tr>
              <th className="w-8"><input type="checkbox" checked={data.length > 0 && selectedIds.size === data.length} ref={el => { if (el) el.indeterminate = selectedIds.size > 0 && selectedIds.size < data.length }} onChange={e => setSelectedIds(e.target.checked ? new Set(data.map(i => i.id)) : new Set())} className="cursor-pointer" /></th>
              <th className="w-7">NO</th>
              <th className="w-24">SJ NO</th>
              <th className="w-20">DELIVERY DATE</th>
              <th className="w-24">ORDER NUMBER</th>
              <th className="w-28">CUSTOMER</th>
              <th className="w-20">PRODUCT CODE</th>
              <th className="w-32">PRODUCT NAME</th>
              <th className="w-12">QTY</th>
              <th className="w-10">UNIT</th>
              <th className="w-24">SPK NO</th>
              <th className="w-20">DRIVER</th>
              <th className="w-20">VEHICLE NO</th>
              <th className="w-14">STATUS</th>
              <th className="w-16">SIGNED DOC</th>
              <th className="w-20">RECEIVED DATE</th>
              <th className="w-20">SIGNED FILE</th>
              <th className="w-14">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id}>
                <td className="w-8"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={e => { const s = new Set(selectedIds); e.target.checked ? s.add(item.id) : s.delete(item.id); setSelectedIds(s) }} className="cursor-pointer" /></td>
                <td className="w-7 text-xs">{startIndex + index + 1}</td>
                <td className="w-24 truncate text-xs font-medium text-blue-700" title={item.sj_no}>{item.sj_no}</td>
                <td className="w-20 text-xs">{fmt(item.delivery_date)}</td>
                <td className="w-24 truncate text-xs" title={item.order_number}>{item.order_number}</td>
                <td className="w-28 truncate text-xs" title={item.customer}>{item.customer}</td>
                <td className="w-20 truncate text-xs">{item.product_code}</td>
                <td className="w-32 truncate text-xs" title={item.product_name}>{item.product_name}</td>
                <td className="w-12 text-right text-xs">{item.qty?.toLocaleString('id-ID')}</td>
                <td className="w-10 text-xs">{item.unit}</td>
                <td className="w-24 truncate text-xs" title={item.spk_no}>{item.spk_no}</td>
                <td className="w-20 truncate text-xs">{item.driver}</td>
                <td className="w-20 truncate text-xs">{item.vehicle_no}</td>
                <td className="w-14"><span className={`px-1 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[item.status] || 'bg-gray-100'}`}>{item.status}</span></td>
                <td className="w-16 text-xs text-center">{item.signed_doc ? <span className="text-green-700 font-semibold">Yes</span> : <span className="text-gray-400">No</span>}</td>
                <td className="w-20 text-xs">{fmt(item.received_date)}</td>
                <td className="w-20 text-xs text-center">
                  {item.signed_file_url
                    ? <a href={item.signed_file_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline" title={item.signed_file_name}>📎 View</a>
                    : <span className="text-gray-400">-</span>}
                </td>
                <td className="w-14">
                  <div className="relative" ref={openActionId === item.id ? actionRef : null}>
                    <button onClick={() => setOpenActionId(openActionId === item.id ? null : item.id)} className="p-1 rounded hover:bg-gray-100 border border-gray-300"><MoreVertical size={14} /></button>
                    {openActionId === item.id && (
                      <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[120px]">
                        <button onClick={() => { handleOpenDialog(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50">Edit</button>
                        <button onClick={() => { handlePrint(item); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-purple-50 text-purple-700">🖨️ Print</button>
                        <button onClick={() => handleUploadSigned(item)} className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 text-blue-700">📎 Upload Signed SJ</button>
                        {item.signed_file_url && (
                          <a href={item.signed_file_url} target="_blank" rel="noreferrer" onClick={() => setOpenActionId(null)} className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 text-green-700 flex items-center gap-1 block">👁️ View Signed SJ</a>
                        )}
                        <button onClick={() => { handleDelete(item.id); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600">Delete</button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {emptyRows.map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-6">{Array(17).fill(null).map((_, i) => <td key={i}>&nbsp;</td>)}</tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && !isLoading && <div className="text-center py-8 text-gray-500">No data found</div>}
      </div>}

      {/* ── RECAP TAB ─────────────────────────────────────────────── */}
      {activeTab === 'recap' && (
        <div className="flex flex-col h-full p-3 gap-3">
          {/* Header controls */}
          <div className="flex gap-3 items-end flex-shrink-0 flex-wrap">
            <div className="relative w-64">
              <label className="text-xs text-gray-500 block mb-1">Customer</label>
              <input type="text" placeholder="Cari customer..."
                value={showRecapCustomerDropdown ? recapCustomerSearch : recapCustomer}
                onFocus={() => { setRecapCustomerSearch(''); setShowRecapCustomerDropdown(true) }}
                onChange={e => { setRecapCustomerSearch(e.target.value); setRecapCustomer(e.target.value); setShowRecapCustomerDropdown(true) }}
                onBlur={() => setTimeout(() => setShowRecapCustomerDropdown(false), 150)}
                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm" />
              {showRecapCustomerDropdown && (
                <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-48 overflow-y-auto">
                  {allCustomers.filter(c => !recapCustomerSearch || c.toLowerCase().includes(recapCustomerSearch.toLowerCase())).map(c => (
                    <button key={c} onMouseDown={() => handleRecapSelectCustomer(c)} className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b last:border-0">{c}</button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Recap Date</label>
              <input type="date" value={recapDate} onChange={e => setRecapDate(e.target.value)} className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Driver</label>
              <input type="text" value={recapDriver} onChange={e => setRecapDriver(e.target.value)} className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm w-32" />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Vehicle No</label>
              <input type="text" value={recapVehicle} onChange={e => setRecapVehicle(e.target.value)} className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm w-32" />
            </div>
            {recapCustomer && (
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-xs text-gray-500">{recapItems.filter(it => it._checked).length}/{recapItems.length} dipilih</span>
                <button onClick={handleSaveRecapToHistory} disabled={recapItems.filter(it => it._checked).length === 0}
                  className="btn btn-secondary whitespace-nowrap">� Save to History</button>
                <button onClick={() => setRecapTemplateOpen(true)} disabled={recapItems.filter(it => it._checked).length === 0}
                  className="btn btn-primary whitespace-nowrap">🖨️ Print Recap</button>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="table-container flex-1">
            <table className="table table-fixed w-full">
              <thead>
                <tr>
                  <th className="w-8">
                    <input type="checkbox" checked={recapItems.length > 0 && recapItems.every(it => it._checked)}
                      ref={el => { if (el) el.indeterminate = recapItems.some(it => it._checked) && !recapItems.every(it => it._checked) }}
                      onChange={e => setRecapItems(recapItems.map(it => ({ ...it, _checked: e.target.checked })))} className="cursor-pointer" />
                  </th>
                  <th className="w-7">NO</th>
                  <th className="w-24">SJ NO</th>
                  <th className="w-28">ORDER NO</th>
                  <th className="w-20">CODE</th>
                  <th className="w-48">PRODUCT NAME</th>
                  <th className="w-14">QTY</th>
                  <th className="w-12">UNIT</th>
                  <th className="w-32">DESCRIPTION</th>
                </tr>
              </thead>
              <tbody>
                {recapItems.map((item, idx) => (
                  <tr key={idx} className={!item._checked ? 'opacity-40' : ''}>
                    <td className="w-8">
                      <input type="checkbox" checked={item._checked}
                        onChange={e => { const items = [...recapItems]; items[idx] = { ...items[idx], _checked: e.target.checked }; setRecapItems(items) }}
                        className="cursor-pointer" />
                    </td>
                    <td className="w-7 text-xs">{idx + 1}</td>
                    <td className="w-24 truncate text-xs text-blue-700" title={item.sj_no}>{item.sj_no || '-'}</td>
                    <td className="w-28 truncate text-xs" title={item.order_number}>{item.order_number || '-'}</td>
                    <td className="w-20 text-xs"><input type="text" value={item.product_code} onChange={e => { const items = [...recapItems]; items[idx] = { ...items[idx], product_code: e.target.value }; setRecapItems(items) }} className="w-full border-0 outline-none text-xs bg-transparent" /></td>
                    <td className="w-48 text-xs"><input type="text" value={item.product_name} onChange={e => { const items = [...recapItems]; items[idx] = { ...items[idx], product_name: e.target.value }; setRecapItems(items) }} className="w-full border-0 outline-none text-xs bg-transparent" /></td>
                    <td className="w-14 text-xs"><input type="number" value={item.qty || ''} onChange={e => { const items = [...recapItems]; items[idx] = { ...items[idx], qty: parseInt(e.target.value) || 0 }; setRecapItems(items) }} className="w-full border-0 outline-none text-xs text-right bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></td>
                    <td className="w-12 text-xs text-center">{item.unit}</td>
                    <td className="w-32 text-xs"><input type="text" value={item.description} onChange={e => { const items = [...recapItems]; items[idx] = { ...items[idx], description: e.target.value }; setRecapItems(items) }} className="w-full border-0 outline-none text-xs bg-transparent" /></td>
                  </tr>
                ))}
                {Array(Math.max(0, 10 - recapItems.length)).fill(null).map((_, i) => (
                  <tr key={`empty-${i}`} className="h-6">{Array(9).fill(null).map((_, j) => <td key={j}>&nbsp;</td>)}</tr>
                ))}
              </tbody>
            </table>
            {!recapCustomer && <div className="text-center py-8 text-gray-400">Pilih customer untuk load data</div>}
            {recapCustomer && recapItems.length === 0 && <div className="text-center py-8 text-gray-400">Tidak ada data untuk customer ini</div>}
          </div>
        </div>
      )}

      {/* ── HISTORY RECAP TAB ─────────────────────────────────────── */}
      {activeTab === 'history' && (
        <div className="flex flex-col h-full p-3 gap-3">
          <div className="flex gap-3 items-center flex-shrink-0">
            <div className="flex-1 max-w-sm">
              <SearchBar value={historySearch} onChange={v => { setHistorySearch(v); setHistoryPage(1); setTimeout(loadHistory, 0) }} placeholder="Search SJ Recap No, Customer..." />
            </div>
            <button onClick={loadHistory} className="btn btn-secondary text-sm">🔄 Refresh</button>
            <span className="text-xs text-gray-500">{historyTotal} records</span>
          </div>
          <div className="table-container flex-1">
            <table className="table table-fixed w-full">
              <thead>
                <tr>
                  <th className="w-7">NO</th>
                  <th className="w-32">SJ RECAP NO</th>
                  <th className="w-20">DATE</th>
                  <th className="w-48">CUSTOMER</th>
                  <th className="w-12">ITEMS</th>
                  <th className="w-24">DRIVER</th>
                  <th className="w-24">VEHICLE</th>
                  <th className="w-20">CREATED</th>
                  <th className="w-20">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {historyData.map((recap, idx) => (
                  <tr key={recap.id}>
                    <td className="w-7 text-xs">{(historyPage - 1) * historyRowsPerPage + idx + 1}</td>
                    <td className="w-32 truncate text-xs font-medium text-blue-700" title={recap.sj_recap_no}>{recap.sj_recap_no}</td>
                    <td className="w-20 text-xs">{recap.recap_date ? new Date(recap.recap_date).toLocaleDateString('id-ID') : '-'}</td>
                    <td className="w-48 truncate text-xs" title={recap.customer}>{recap.customer}</td>
                    <td className="w-12 text-center text-xs">{recap.items?.length || 0}</td>
                    <td className="w-24 truncate text-xs">{recap.driver || '-'}</td>
                    <td className="w-24 truncate text-xs">{recap.vehicle_no || '-'}</td>
                    <td className="w-20 text-xs">{new Date(recap.created_at).toLocaleDateString('id-ID')}</td>
                    <td className="w-20">
                      <div className="flex gap-1">
                        <button onClick={() => { setEditRecapData({ ...recap }); setEditRecapOpen(true) }} className="px-2 py-0.5 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">✏️ Edit</button>
                        <button onClick={() => handleReprintRecap(recap)} className="px-2 py-0.5 bg-purple-600 text-white rounded text-xs hover:bg-purple-700">🖨️ Print</button>
                        <button onClick={async () => { if (window.confirm('Delete?')) { await sjRecapAPI.delete(recap.id); loadHistory() } }} className="px-2 py-0.5 bg-red-500 text-white rounded text-xs hover:bg-red-600">✕</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {Array(Math.max(0, 10 - historyData.length)).fill(null).map((_, i) => (
                  <tr key={`empty-${i}`} className="h-6">{Array(9).fill(null).map((_, j) => <td key={j}>&nbsp;</td>)}</tr>
                ))}
              </tbody>
            </table>
            {historyData.length === 0 && !historyLoading && <div className="text-center py-8 text-gray-400">Belum ada history recap</div>}
          </div>
          {historyTotal > historyRowsPerPage && (
            <div className="flex-shrink-0">
              <Pagination currentPage={historyPage} totalPages={Math.ceil(historyTotal / historyRowsPerPage)} totalItems={historyTotal} startIndex={(historyPage-1)*historyRowsPerPage} endIndex={Math.min(historyPage*historyRowsPerPage, historyTotal)} onPageChange={p => { setHistoryPage(p); setTimeout(loadHistory, 0) }} />
            </div>
          )}
        </div>
      )}

      {/* Edit Recap History Dialog */}
      {editRecapData && (
        <BaseDialog isOpen={editRecapOpen} title={`Edit Recap — ${editRecapData.sj_recap_no}`}
          onClose={() => { setEditRecapOpen(false); setEditRecapData(null) }} maxWidth="max-w-5xl"
          actions={<>
            <button onClick={() => { setEditRecapOpen(false); setEditRecapData(null) }} className="btn btn-secondary">Cancel</button>
            <button onClick={handleEditRecapSave} className="btn btn-primary">Save</button>
          </>}
        >
          <div className="flex gap-4">
            {/* Left: header info */}
            <div className="space-y-2 w-48 flex-shrink-0">
              <h3 className="font-semibold text-sm text-gray-700">Info</h3>
              <div><label className="text-xs text-gray-500">SJ Recap No</label>
                <input type="text" value={editRecapData.sj_recap_no} onChange={e => setEditRecapData({ ...editRecapData, sj_recap_no: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" /></div>
              <div><label className="text-xs text-gray-500">Recap Date</label>
                <input type="date" value={editRecapData.recap_date} onChange={e => setEditRecapData({ ...editRecapData, recap_date: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" /></div>
              <div><label className="text-xs text-gray-500">Customer</label>
                <input type="text" value={editRecapData.customer} onChange={e => setEditRecapData({ ...editRecapData, customer: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" /></div>
              <div><label className="text-xs text-gray-500">Driver</label>
                <input type="text" value={editRecapData.driver} onChange={e => setEditRecapData({ ...editRecapData, driver: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" /></div>
              <div><label className="text-xs text-gray-500">Vehicle No</label>
                <input type="text" value={editRecapData.vehicle_no} onChange={e => setEditRecapData({ ...editRecapData, vehicle_no: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" /></div>
              <div><label className="text-xs text-gray-500">Notes</label>
                <textarea value={editRecapData.notes} onChange={e => setEditRecapData({ ...editRecapData, notes: e.target.value })} rows={3} className="w-full px-2 py-1 border rounded text-xs" /></div>
            </div>
            {/* Right: items table */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-2 gap-2">
                <h3 className="font-semibold text-sm text-gray-700">Items <span className="text-gray-400 font-normal text-xs">({editRecapData.items.length})</span></h3>
                <div className="flex items-center gap-2 ml-auto">
                  <select
                    value={editRecapData.template_id}
                    onChange={e => {
                      const tid = parseInt(e.target.value)
                      // auto-fill description sesuai template
                      const items = editRecapData.items.map((it, idx) => {
                        let desc = it.description
                        if (tid === 1 || tid === 3 || tid === 5 || tid === 7) desc = it.sj_no || ''       // SJ-based
                        else if (tid === 2 || tid === 4 || tid === 6 || tid === 8) desc = it.order_number || '' // PO-based
                        return { ...it, description: desc }
                      })
                      setEditRecapData({ ...editRecapData, template_id: tid, items })
                    }}
                    className="px-2 py-1 border border-gray-300 rounded text-xs bg-white"
                  >
                    <option value={1}>Standard (SJ)</option>
                    <option value={2}>Recap + PO</option>
                    <option value={3}>Recap + SJ List</option>
                    <option value={4}>Recap Lengkap</option>
                    <option value={5}>A4 Standard (SJ)</option>
                    <option value={6}>A4 + PO</option>
                    <option value={7}>A4 + SJ List</option>
                    <option value={8}>A4 Lengkap</option>
                  </select>
                  <button type="button" onClick={() => setEditRecapData({ ...editRecapData, items: [...editRecapData.items, { product_code: '', product_name: '', qty: 0, unit: 'PCS', description: '', sj_no: '', order_number: '' }] })}
                    className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">+ Add</button>
                </div>
              </div>
              <div className="overflow-y-auto" style={{ maxHeight: '420px' }}>
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-gray-100 z-10">
                    <tr>
                      <th className="border px-1 py-1 text-left w-20">Code</th>
                      <th className="border px-1 py-1 text-left">Product Name</th>
                      <th className="border px-1 py-1 text-center w-16">Qty</th>
                      <th className="border px-1 py-1 text-center w-12">Unit</th>
                      <th className="border px-1 py-1 text-left w-24">SJ No</th>
                      <th className="border px-1 py-1 text-left w-24">Order No</th>
                      <th className="border px-1 py-1 text-left w-28">Description</th>
                      <th className="border px-1 py-1 w-6"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {editRecapData.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="border px-1 py-0.5"><input type="text" value={item.product_code} onChange={e => { const items = [...editRecapData.items]; items[idx] = { ...items[idx], product_code: e.target.value }; setEditRecapData({ ...editRecapData, items }) }} className="w-full border-0 outline-none text-xs" /></td>
                        <td className="border px-1 py-0.5"><input type="text" value={item.product_name} onChange={e => { const items = [...editRecapData.items]; items[idx] = { ...items[idx], product_name: e.target.value }; setEditRecapData({ ...editRecapData, items }) }} className="w-full border-0 outline-none text-xs" /></td>
                        <td className="border px-1 py-0.5"><input type="number" value={item.qty || ''} onChange={e => { const items = [...editRecapData.items]; items[idx] = { ...items[idx], qty: parseInt(e.target.value) || 0 }; setEditRecapData({ ...editRecapData, items }) }} className="w-full border-0 outline-none text-xs text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></td>
                        <td className="border px-1 py-0.5"><input type="text" value={item.unit} onChange={e => { const items = [...editRecapData.items]; items[idx] = { ...items[idx], unit: e.target.value }; setEditRecapData({ ...editRecapData, items }) }} className="w-full border-0 outline-none text-xs text-center" /></td>
                        <td className="border px-1 py-0.5"><input type="text" value={item.sj_no || ''} onChange={e => { const items = [...editRecapData.items]; items[idx] = { ...items[idx], sj_no: e.target.value }; setEditRecapData({ ...editRecapData, items }) }} className="w-full border-0 outline-none text-xs" /></td>
                        <td className="border px-1 py-0.5"><input type="text" value={item.order_number || ''} onChange={e => { const items = [...editRecapData.items]; items[idx] = { ...items[idx], order_number: e.target.value }; setEditRecapData({ ...editRecapData, items }) }} className="w-full border-0 outline-none text-xs" /></td>
                        <td className="border px-1 py-0.5"><input type="text" value={item.description} onChange={e => { const items = [...editRecapData.items]; items[idx] = { ...items[idx], description: e.target.value }; setEditRecapData({ ...editRecapData, items }) }} className="w-full border-0 outline-none text-xs" /></td>
                        <td className="border px-1 py-0.5 text-center"><button type="button" onClick={() => setEditRecapData({ ...editRecapData, items: editRecapData.items.filter((_, i) => i !== idx) })} className="text-red-500 hover:text-red-700 font-bold text-xs">✕</button></td>
                      </tr>
                    ))}
                    {editRecapData.items.length === 0 && (
                      <tr><td colSpan={8} className="border px-2 py-4 text-center text-gray-400">Belum ada items</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </BaseDialog>
      )}

      {/* Recap Template Select */}
      <BaseDialog isOpen={recapTemplateOpen} title="Pilih Template Recap" onClose={() => setRecapTemplateOpen(false)} maxWidth="max-w-lg"
        actions={<button onClick={() => setRecapTemplateOpen(false)} className="btn btn-secondary">Cancel</button>}
      >
        <div className="grid grid-cols-1 gap-2 py-2">
          {[
            { key: 'recap_1', label: '📋 Recap with PO', desc: 'Packaging recap dengan nomor PO' },
            { key: 'recap_2', label: '📋 Recap with SJ List', desc: 'Packaging recap dengan daftar SJ' },
            { key: 'recap_3', label: '📋 Recap Standard', desc: 'Packaging recap standard' },
            { key: 'recap_4', label: '📋 Recap Complete', desc: 'Packaging recap lengkap' },
          ].map(t => (
            <button key={t.key} onClick={() => handleRecapPrint(t.key)}
              className="flex items-center gap-3 px-4 py-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 text-left transition-all">
              <div><div className="font-semibold text-sm">{t.label}</div><div className="text-xs text-gray-500">{t.desc}</div></div>
            </button>
          ))}
        </div>
      </BaseDialog>

      {/* Recap Preview */}
      {recapPreviewOpen && (
        <div className="fixed inset-0 z-[9999] bg-black bg-opacity-60 flex flex-col">
          <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
            <span className="font-semibold text-sm">Recap Preview — {recapCustomer}</span>
            <div className="flex items-center gap-3">
              <button onClick={() => { const iframe = document.getElementById('recap-preview-iframe') as HTMLIFrameElement; iframe?.contentWindow?.print() }} className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">🖨️ Print</button>
              <button onClick={() => { setRecapPreviewOpen(false); setRecapPreviewHtml('') }} className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500">✕ Close</button>
            </div>
          </div>
          <div className="flex-1 overflow-auto bg-gray-700 flex justify-center py-4">
            <iframe id="recap-preview-iframe" srcDoc={recapPreviewHtml} className="bg-white shadow-2xl" style={{ width: '9.5in', height: '11in', border: 'none' }} title="Recap Preview" />
          </div>
        </div>
      )}

      {/* Add/Edit Dialog */}
      <BaseDialog isOpen={isDialogOpen} title={editingItem ? 'Edit Delivery Note' : 'Add Delivery Note'}
        onClose={() => { setIsDialogOpen(false); setEditingItem(null) }} maxWidth="max-w-7xl"
        actions={<><button onClick={() => { setIsDialogOpen(false); setEditingItem(null) }} className="btn btn-secondary">Cancel</button><button onClick={handleSave} className="btn btn-primary">Save</button></>}
      >
        <div className="flex gap-4">
          {/* Col 1: Delivery Info */}
          <div className="space-y-2 w-48 flex-shrink-0">
            <h3 className="font-semibold text-sm text-gray-700">Delivery Info</h3>
            <div><label className="text-xs text-gray-500">SJ No</label>
              <input type="text" value={formData.sj_no} onChange={f('sj_no')} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Delivery Date</label>
              <input type="date" value={formData.delivery_date} onChange={f('delivery_date')} className="w-full px-2 py-1 border rounded text-xs" /></div>

            {/* Order Number with SO autocomplete */}
            <div className="relative">
              <label className="text-xs text-gray-500">Order Number</label>
              <input type="text" placeholder="Cari atau ketik Order Number..."
                value={showSoDropdown ? soSearch : formData.order_number}
                onFocus={() => { setSoSearch(''); setShowSoDropdown(true) }}
                onChange={e => { setSoSearch(e.target.value); setFormData({ ...formData, order_number: e.target.value }); setShowSoDropdown(true) }}
                onBlur={() => setTimeout(() => setShowSoDropdown(false), 150)}
                className="w-full px-2 py-1 border rounded text-xs" />
              {showSoDropdown && (
                <div className="absolute z-50 w-72 bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-40 overflow-y-auto">
                  {salesOrders.filter(so => !soSearch || so.order_number?.toLowerCase().includes(soSearch.toLowerCase()) || so.customer_name?.toLowerCase().includes(soSearch.toLowerCase()) || so.product_code?.toLowerCase().includes(soSearch.toLowerCase())).slice(0, 15).map(so => {
                    const wo = workOrders.find(w => w.order_number === so.order_number)
                    return (
                      <button key={so.id} onMouseDown={() => handleSelectSO(so)} className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b last:border-0">
                        <div className="font-medium">{so.order_number} <span className="text-gray-400">— {so.customer_name}</span></div>
                        <div className="text-gray-400">{so.product_code} {wo ? `· SPK: ${wo.work_order_number}` : '· SPK: -'}</div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div><label className="text-xs text-gray-500">Customer</label>
              <input type="text" value={formData.customer} onChange={f('customer')} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">SPK No</label>
              <input type="text" value={formData.spk_no} onChange={f('spk_no')} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Driver</label>
              <input type="text" value={formData.driver} onChange={f('driver')} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Vehicle No</label>
              <input type="text" value={formData.vehicle_no} onChange={f('vehicle_no')} className="w-full px-2 py-1 border rounded text-xs" /></div>
          </div>

          {/* Col 2: Status & Info */}
          <div className="space-y-2 w-40 flex-shrink-0">
            <h3 className="font-semibold text-sm text-gray-700">Status & Info</h3>
            <div><label className="text-xs text-gray-500">Status</label>
              <select value={formData.status} onChange={f('status')} className="w-full px-2 py-1 border rounded text-xs bg-white">
                <option value="OPEN">OPEN</option><option value="CLOSED">CLOSED</option>
              </select></div>
            <div className="flex items-center gap-2 pt-1">
              <input type="checkbox" id="signed_doc" checked={formData.signed_doc} onChange={e => setFormData({ ...formData, signed_doc: e.target.checked, status: e.target.checked ? 'CLOSED' : 'OPEN' })} className="cursor-pointer" />
              <label htmlFor="signed_doc" className="text-xs text-gray-700 cursor-pointer">Signed Doc</label>
            </div>
            <div><label className="text-xs text-gray-500">Received Date</label>
              <input type="date" value={formData.received_date || ''} onChange={e => setFormData({ ...formData, received_date: e.target.value || null })} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Keterangan</label>
              <textarea value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} rows={3} className="w-full px-2 py-1 border rounded text-xs" /></div>
          </div>

          {/* Col 3: Items Table — flex-1 melebar */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-sm text-gray-700">Items {formData.dn_items.length > 0 && <span className="text-gray-400 font-normal text-xs">({formData.dn_items.filter((it: any) => it._checked !== false).length}/{formData.dn_items.length})</span>}</h3>
              <button type="button" onClick={() => setFormData({ ...formData, dn_items: [...formData.dn_items, { product_code: '', product_name: '', qty: 0, unit: 'PCS', description: '' }] })}
                className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">+ Add</button>
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: '420px' }}>
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-gray-100 z-10">
                  <tr>
                    <th className="border px-1 py-1 w-7 text-center">✓</th>
                    <th className="border px-1 py-1 text-left w-20">Code</th>
                    <th className="border px-1 py-1 text-left">Product Name</th>
                    <th className="border px-1 py-1 text-center w-16">Qty</th>
                    <th className="border px-1 py-1 text-center w-12">Unit</th>
                    <th className="border px-1 py-1 text-center w-12 text-blue-600">Order</th>
                    <th className="border px-1 py-1 text-center w-12 text-orange-600">Rem</th>
                    <th className="border px-1 py-1 text-left w-28">Description</th>
                    <th className="border px-1 py-1 w-6"></th>
                  </tr>
                </thead>
                <tbody>
                  {formData.dn_items.map((item, idx) => (
                    <tr key={idx} className={(item as any)._checked === false ? 'opacity-40 bg-gray-50' : ''}>
                      <td className="border px-1 py-0.5 text-center">
                        <input type="checkbox" checked={(item as any)._checked !== false}
                          onChange={e => { const items = [...formData.dn_items]; (items[idx] as any)._checked = e.target.checked; setFormData({ ...formData, dn_items: items }) }}
                          className="cursor-pointer" />
                      </td>
                      <td className="border px-1 py-0.5"><input type="text" value={item.product_code} onChange={e => { const items = [...formData.dn_items]; items[idx] = { ...items[idx], product_code: e.target.value }; setFormData({ ...formData, dn_items: items }) }} className="w-full border-0 outline-none text-xs" /></td>
                      <td className="border px-1 py-0.5"><input type="text" value={item.product_name} onChange={e => { const items = [...formData.dn_items]; items[idx] = { ...items[idx], product_name: e.target.value }; setFormData({ ...formData, dn_items: items }) }} className="w-full border-0 outline-none text-xs" /></td>
                      <td className="border px-1 py-0.5"><input type="number" value={item.qty || ''} onChange={e => { const items = [...formData.dn_items]; items[idx] = { ...items[idx], qty: parseInt(e.target.value) || 0 }; setFormData({ ...formData, dn_items: items }) }} className="w-full border-0 outline-none text-xs text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></td>
                      <td className="border px-1 py-0.5"><input type="text" value={item.unit} onChange={e => { const items = [...formData.dn_items]; items[idx] = { ...items[idx], unit: e.target.value }; setFormData({ ...formData, dn_items: items }) }} className="w-full border-0 outline-none text-xs text-center" /></td>
                      <td className="border px-1 py-0.5 text-center text-xs text-blue-600">{(item as any)._order_qty || ''}</td>
                      <td className="border px-1 py-0.5 text-center text-xs">
                        {(item as any)._remaining != null
                          ? (() => {
                              const afterDelivery = Math.max(0, ((item as any)._remaining ?? 0) - (item.qty || 0))
                              return <span className={afterDelivery === 0 ? 'text-green-600' : 'text-orange-600'}>{afterDelivery}</span>
                            })()
                          : <span className="text-orange-600">{item.qty || ''}</span>}
                      </td>
                      <td className="border px-1 py-0.5"><input type="text" value={item.description} onChange={e => { const items = [...formData.dn_items]; items[idx] = { ...items[idx], description: e.target.value }; setFormData({ ...formData, dn_items: items }) }} className="w-full border-0 outline-none text-xs" /></td>
                      <td className="border px-1 py-0.5 text-center"><button type="button" onClick={() => { const items = formData.dn_items.filter((_, i) => i !== idx); setFormData({ ...formData, dn_items: items }) }} className="text-red-500 hover:text-red-700 font-bold text-xs">✕</button></td>
                    </tr>
                  ))}
                  {formData.dn_items.length === 0 && (
                    <tr><td colSpan={9} className="border px-2 py-4 text-center text-gray-400">Pilih Order Number untuk auto-load items</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </BaseDialog>

      {/* Upload Signed SJ Dialog */}
      {uploadTarget && (
        <BaseDialog isOpen={uploadDialogOpen} title={`Upload Signed SJ — ${uploadTarget.sj_no}`}
          onClose={() => { setUploadDialogOpen(false); setUploadTarget(null); setSignedFile(null) }} maxWidth="max-w-sm"
          actions={<>
            <button onClick={() => { setUploadDialogOpen(false); setUploadTarget(null); setSignedFile(null) }} className="btn btn-secondary">Cancel</button>
            <button onClick={handleSaveSignedFile} disabled={isUploading || !signedFile} className="btn btn-primary">{isUploading ? 'Uploading...' : 'Upload'}</button>
          </>}
        >
          <div className="space-y-3">
            <div className="bg-gray-50 rounded-lg p-3 text-xs space-y-1">
              <div><span className="text-gray-500">SJ No:</span> <span className="font-medium">{uploadTarget.sj_no}</span></div>
              <div><span className="text-gray-500">Customer:</span> <span className="font-medium">{uploadTarget.customer}</span></div>
              <div><span className="text-gray-500">Delivery Date:</span> <span>{new Date(uploadTarget.delivery_date).toLocaleDateString('en-GB')}</span></div>
            </div>
            {uploadTarget.signed_file_url && (
              <div className="text-xs text-blue-600">
                Current: <a href={uploadTarget.signed_file_url} target="_blank" rel="noreferrer" className="hover:underline">📎 {uploadTarget.signed_file_name || 'View existing'}</a>
              </div>
            )}
            <div>
              <label className="text-xs text-gray-500 block mb-1">Upload Signed SJ (all formats supported)</label>
              <input type="file" accept="*/*" onChange={e => setSignedFile(e.target.files?.[0] || null)}
                className="w-full text-xs file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer" />
              {signedFile && <div className="mt-1 text-xs text-gray-500">📎 {signedFile.name} ({(signedFile.size / 1024).toFixed(1)} KB)</div>}
            </div>
            <p className="text-xs text-gray-400">Uploading will automatically mark this SJ as Signed Doc = Yes.</p>
          </div>
        </BaseDialog>
      )}

      {/* Print Template Select */}
      <BaseDialog isOpen={printSelectOpen} title="Pilih Template Print" onClose={() => setPrintSelectOpen(false)} maxWidth="max-w-lg"
        actions={<button onClick={() => setPrintSelectOpen(false)} className="btn btn-secondary">Cancel</button>}
      >
        <div className="grid grid-cols-1 gap-2 py-2">
          {[
            { key: 'recap_1', label: '📋 Recap with PO', desc: 'Packaging recap dengan nomor PO di description' },
            { key: 'recap_2', label: '📋 Recap with SJ List', desc: 'Packaging recap dengan daftar SJ' },
            { key: 'recap_3', label: '📋 Recap Standard', desc: 'Packaging recap standard' },
            { key: 'recap_4', label: '📋 Recap Complete', desc: 'Packaging recap lengkap' },
          ].map(t => (
            <button key={t.key} onClick={() => handleGeneratePreview(t.key)}
              className="flex items-center gap-3 px-4 py-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 text-left transition-all">
              <div><div className="font-semibold text-sm">{t.label}</div><div className="text-xs text-gray-500">{t.desc}</div></div>
            </button>
          ))}
        </div>
      </BaseDialog>

      {/* Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-[9999] bg-black bg-opacity-60 flex flex-col">
          <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
            <span className="font-semibold text-sm">Preview — {printItem?.sj_no}</span>
            <div className="flex items-center gap-3">
              <button onClick={() => { const iframe = document.getElementById('dn-preview-iframe') as HTMLIFrameElement; iframe?.contentWindow?.print() }} className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">🖨️ Print</button>
              <button onClick={() => { setPreviewOpen(false); setPreviewHtml('') }} className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500">✕ Close</button>
            </div>
          </div>
          <div className="flex-1 overflow-auto bg-gray-700 flex justify-center py-4">
            <iframe
              id="dn-preview-iframe"
              srcDoc={previewHtml}
              className="bg-white shadow-2xl"
              style={{ width: '9.5in', height: '11in', border: 'none', transformOrigin: 'top center' }}
              title="DN Preview"
            />
          </div>
        </div>
      )}

      {/* Import Dialog */}
      <BaseDialog isOpen={isImportDialogOpen} title="Import Delivery Note" onClose={() => setIsImportDialogOpen(false)}
        actions={<>
          <button onClick={() => { const ws = XLSX.utils.json_to_sheet([{ 'SJ No': 'SJ-260413-IP5WW', 'Delivery Date': '2026-04-09', 'Order Number': '102/MII-PO/03/2026', 'Customer': 'PT. MEIHOKU', 'Product Code': 'KRT033', 'Product Name': 'BOX A', 'Qty': 300, 'Unit': 'PCS', 'SPK No': 'SPK/260413/Z3UJP', 'Driver': '', 'Vehicle No': '', 'Status': 'CLOSED', 'Signed Doc': 'Yes', 'Received Date': '2026-04-13', 'Notes': '' }]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Template'); XLSX.writeFile(wb, 'delivery_note_template.xlsx') }} className="btn btn-secondary flex items-center gap-2"><FileDown size={18} /> Template</button>
          <button onClick={() => setIsImportDialogOpen(false)} className="btn btn-secondary">Cancel</button>
          <button onClick={() => { const fi = document.getElementById('dn-import-file') as HTMLInputElement; if (fi?.files?.[0]) handleImport({ target: fi } as any); else setToast({ message: 'Select a file first', type: 'error' }) }} className="btn btn-primary" disabled={isImporting}>{isImporting ? 'Importing...' : 'Import'}</button>
        </>}
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">Upload Excel (.xlsx) dengan kolom: SJ No, Delivery Date, Order Number, Customer, Product Code, Product Name, Qty, Unit, SPK No, Driver, Vehicle No, Status, Signed Doc (Yes/No), Received Date, Notes</p>
          <input id="dn-import-file" type="file" accept=".xlsx,.xls" className="w-full px-3 py-2 border rounded-lg" />
        </div>
      </BaseDialog>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
  )
}
