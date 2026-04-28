import { useState, useEffect, useRef } from 'react'
import { SalesOrder, salesOrderAPI } from '@/api/salesOrder'
import { workOrderAPI } from '@/api/workOrder'
import { Quotation, QuotationItem, quotationAPI } from '@/api/quotation'
import { productPackagingAPI } from '@/api/productPackaging'
import { customerAPI } from '@/api/customer'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { SearchableSelect } from '@/renderer/components/Common/SearchableSelect'
import { Download, Upload, FileDown, MoreVertical } from 'lucide-react'
import * as XLSX from 'xlsx'

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'bg-green-100 text-green-800',
  CLOSED: 'bg-gray-100 text-gray-700',
}

export const SalesOrderPage = () => {
  const [activeTab, setActiveTab] = useState<'sales_order' | 'quotation'>('sales_order')

  // ── Quotation state ──────────────────────────────────────────────
  const [qData, setQData] = useState<Quotation[]>([])
  const [qTotal, setQTotal] = useState(0)
  const [qSearch, setQSearch] = useState('')
  const [qPage, setQPage] = useState(1)
  const [qRows, setQRows] = useState(20)
  const [qDialogOpen, setQDialogOpen] = useState(false)
  const [qPrintSelectOpen, setQPrintSelectOpen] = useState(false)
  const [qPreviewOpen, setQPreviewOpen] = useState(false)
  const [qPreviewHtml, setQPreviewHtml] = useState('')
  const [qPrintItem, setQPrintItem] = useState<Quotation | null>(null)
  const [qImportDialogOpen, setQImportDialogOpen] = useState(false)
  const [qImporting, setQImporting] = useState(false)
  const [qEditing, setQEditing] = useState<Quotation | null>(null)
  const [qSelectedIds, setQSelectedIds] = useState<Set<string>>(new Set())

  const emptyQItem = (): QuotationItem => ({ no: 1, description: '', qty: 0, uom: 'PCS', unitPrice: 0, amount: 0, note: '' })
  const defaultQForm = () => ({
    quotation_number: '',
    quote_date: new Date().toISOString().split('T')[0],
    customer_name: '',
    customer_address: '',
    attn_to: '',
    contact: '',
    payment_terms: 'TOP (30d)',
    matched_so: '',
    items: [emptyQItem()] as QuotationItem[],
    discount_percent: 0,
    tax_percent: 11,
    remarks: ['Payment terms as stated above', 'Price validity 30 days'] as string[],
    notes: '',
    signature_name: 'M. Ali Audah',
    signature_title: 'Direktur Utama',
    signature_image: '',
  })
  const [qForm, setQForm] = useState(defaultQForm())

  type QDateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [qDateFilter, setQDateFilter] = useState<QDateFilter>('all')
  const [qDateFrom, setQDateFrom] = useState('')
  const [qDateTo, setQDateTo] = useState('')

  const getQDateRange = (): { from?: string; to?: string } => {
    const now = new Date()
    const y = now.getFullYear()
    const m = now.getMonth()
    if (qDateFilter === 'this_month') {
      const lastDay = new Date(y, m + 1, 0).getDate()
      return { from: `${y}-${String(m + 1).padStart(2, '0')}-01`, to: `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}` }
    }
    if (qDateFilter === 'last_month') {
      const lmy = m === 0 ? y - 1 : y
      const lm = m === 0 ? 12 : m
      const lastDay = new Date(lmy, lm, 0).getDate()
      return { from: `${lmy}-${String(lm).padStart(2, '0')}-01`, to: `${lmy}-${String(lm).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}` }
    }
    if (qDateFilter === 'custom' && qDateFrom && qDateTo) return { from: qDateFrom, to: qDateTo }
    return {}
  }

  const qTotalPages = Math.ceil(qTotal / qRows)
  const qStartIndex = (qPage - 1) * qRows
  const qEndIndex = Math.min(qStartIndex + qRows, qTotal)

  useEffect(() => {
    if (activeTab === 'quotation') loadQData()
  }, [activeTab, qPage, qRows, qSearch, qDateFilter, qDateFrom, qDateTo])

  const loadQData = async () => {
    try {
      const { from, to } = getQDateRange()
      const result = qSearch.trim()
        ? await quotationAPI.search(qSearch, qPage, qRows, from, to)
        : await quotationAPI.getAll(qPage, qRows, from, to)
      setQData(result.data)
      setQTotal(result.total)
    } catch (e: any) {
      setToast({ message: `Failed to load quotations: ${e.message}`, type: 'error' })
    }
  }

  const handleQSave = async () => {
    try {
      const items = qForm.items.map((it, i) => ({ ...it, no: i + 1, amount: it.qty * it.unitPrice }))
      let quotation_number = qForm.quotation_number.trim()
      if (!quotation_number) {
        quotation_number = await quotationAPI.generateNumber()
      }
      const payload = { ...qForm, quotation_number, items }
      if (qEditing) await quotationAPI.update(qEditing.id, payload)
      else await quotationAPI.create(payload)
      setQDialogOpen(false); setQEditing(null)
      loadQData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) {
      setToast({ message: `Failed to save: ${e.message}`, type: 'error' })
    }
  }

  const handleQDelete = async (id: string) => {
    if (!window.confirm('Are you sure?')) return
    try {
      await quotationAPI.delete(id)
      loadQData()
      setToast({ message: 'Deleted successfully', type: 'success' })
    } catch (e: any) {
      setToast({ message: `Failed to delete: ${e.message}`, type: 'error' })
    }
  }

  const handleQBulkDelete = async () => {
    if (!qSelectedIds.size || !window.confirm(`Delete ${qSelectedIds.size} quotations?`)) return
    try {
      await quotationAPI.bulkDelete(Array.from(qSelectedIds))
      setQSelectedIds(new Set()); loadQData()
      setToast({ message: 'Deleted successfully', type: 'success' })
    } catch (e: any) {
      setToast({ message: `Failed to delete: ${e.message}`, type: 'error' })
    }
  }

  const handleQOpenDialog = (item?: Quotation) => {
    if (item) {
      setQEditing(item)
      setQForm({
        quotation_number: item.quotation_number,
        quote_date: item.quote_date || new Date().toISOString().split('T')[0],
        customer_name: item.customer_name,
        customer_address: item.customer_address || '',
        attn_to: item.attn_to || '',
        contact: item.contact || '',
        payment_terms: item.payment_terms,
        matched_so: item.matched_so,
        items: item.items?.length ? item.items : [emptyQItem()],
        discount_percent: item.discount_percent || 0,
        tax_percent: item.tax_percent ?? 11,
        remarks: item.remarks?.length ? item.remarks : ['Payment terms as stated above'],
        notes: item.notes,
        signature_name: (item as any).signature_name || 'M. Alauddin',
        signature_title: (item as any).signature_title || 'Direktur Utama',
        signature_image: (item as any).signature_image || '',
      })
    } else {
      setQEditing(null)
      setQForm(defaultQForm())
    }
    setQDialogOpen(true)
  }

  const handleQPrint = (item: Quotation) => {
    setQPrintItem(item)
    setQPrintSelectOpen(true)
  }

  const handleQGeneratePreview = async (template: '6ply' | 'a4') => {
    if (!qPrintItem) return
    setQPrintSelectOpen(false)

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

    const [logoBase64, defaultTtd] = await Promise.all([
      toBase64('/tljp.png'),
      toBase64('/ttdPakAli.png'),
    ])

    const item = qPrintItem
    const signatureImage = (item as any).signature_image || defaultTtd
    const signatureName = (item as any).signature_name || 'M. Alauddin'
    const signatureTitle = (item as any).signature_title || 'Direktur Utama'

    const qData = {
      quoteNo: item.quotation_number,
      quoteDate: item.quote_date,
      customerName: item.customer_name,
      customerAddress: item.customer_address,
      attnTo: item.attn_to,
      contact: item.contact,
      items: (item.items || []).map((it, i) => ({ no: i + 1, description: it.description, qty: it.qty, uom: it.uom, unitPrice: it.unitPrice, amount: it.amount })),
      discountPercent: item.discount_percent,
      taxPercent: (item as any).tax_percent ?? 11,
      remarks: item.remarks || [],
    }

    const company = {
      companyName: 'PT. TRIMA LAKSANA JAYA PRATAMA',
      address: 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi',
      phone: '021 8982 3556',
      picPurchasingName: signatureName,
    }

    let html = ''
    if (template === 'a4') {
      const { generateQuotationA4Html } = await import('@/pdf/quotation-a4-template')
      html = generateQuotationA4Html({ logoBase64, company, qData, signatureImage, signatureName, signatureTitle, so: item.matched_so ? { soNo: item.matched_so } : null })
    } else {
      const { generateQuotationHtml } = await import('@/pdf/quotation-pdf-template')
      html = generateQuotationHtml({ logoBase64, company, qData, so: item.matched_so ? { soNo: item.matched_so } : null })
      html = html
        .replace(/(<div class="signature-box">)/, `$1<img src="${signatureImage}" style="max-width:160px;max-height:70px;object-fit:contain;display:block;margin-bottom:4px;" alt="Signature" />`)
        .replace(/(<div class="signature-name">)[^<]*/, `$1${signatureName}`)
        .replace(/(<div class="signature-title">)[^<]*/, `$1${signatureTitle}`)
    }

    setQPreviewHtml(html)
    setQPreviewOpen(true)
  }

  const handleQExport = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getQDateRange()
      const allData = await quotationAPI.exportAll(qSearch.trim() || undefined, from, to)
      const exportData = allData.map((item, index) => ({
        'NO': index + 1,
        'Quotation Number': item.quotation_number,
        'Customer Name': item.customer_name,
        'Payment Terms': item.payment_terms,
        'Matched SO': item.matched_so,
        'Notes': item.notes,
        'Created At': new Date(item.created_at).toLocaleDateString('id-ID'),
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Quotation')
      XLSX.writeFile(wb, `quotation_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${allData.length} records`, type: 'success' })
    } catch (e: any) {
      setToast({ message: `Export failed: ${e.message}`, type: 'error' })
    }
  }

  const handleQImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setQImporting(true)
    setQImportDialogOpen(false)
    setToast({ message: 'Importing...', type: 'info' })
    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const bytes = new Uint8Array(event.target?.result as ArrayBuffer)
        const workbook = XLSX.read(bytes, { type: 'array' })
        const jsonData = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' }) as any[]
        const validRows = jsonData.filter(r => (r['Quotation Number'] || r['quotation_number'] || '').toString().trim() !== '')
        let success = 0, failed = 0
        const BATCH = 10
        for (let i = 0; i < validRows.length; i += BATCH) {
          const results = await Promise.allSettled(validRows.slice(i, i + BATCH).map(r =>
            quotationAPI.create({
              quotation_number: (r['Quotation Number'] || r['quotation_number'] || '').toString().trim(),
              quote_date: (r['Quote Date'] || r['quote_date'] || new Date().toISOString().split('T')[0]).toString().trim(),
              customer_name: (r['Customer Name'] || r['customer_name'] || '').toString().trim(),
              customer_address: (r['Customer Address'] || r['customer_address'] || '').toString().trim(),
              attn_to: (r['Attn To'] || r['attn_to'] || '').toString().trim(),
              contact: (r['Contact'] || r['contact'] || '').toString().trim(),
              payment_terms: (r['Payment Terms'] || r['payment_terms'] || 'TOP (30d)').toString().trim(),
              matched_so: (r['Matched SO'] || r['matched_so'] || '').toString().trim(),
              items: [],
              discount_percent: 0,
              tax_percent: 11,
              remarks: [],
              notes: (r['Notes'] || r['notes'] || '').toString().trim(),
            })
          ))
          results.forEach(r => r.status === 'fulfilled' ? success++ : failed++)
          setToast({ message: `Imported ${success}/${validRows.length}...`, type: 'info' })
          if (i + BATCH < validRows.length) await new Promise(r => setTimeout(r, 100))
        }
        setQImporting(false)
        loadQData()
        setToast({ message: failed > 0 ? `Imported ${success}, ${failed} failed` : `Imported ${success} quotations`, type: failed > 0 ? 'error' : 'success' })
        e.target.value = ''
      } catch (err: any) {
        setQImporting(false)
        setToast({ message: `Import failed: ${err.message}`, type: 'error' })
      }
    }
    reader.readAsArrayBuffer(file)
  }
  // ────────────────────────────────────────────────────────────────
  const [data, setData] = useState<SalesOrder[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [ppicOrderNumbers, setPpicOrderNumbers] = useState<Set<string>>(new Set())
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [editingItem, setEditingItem] = useState<SalesOrder | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const actionRef = useRef<HTMLDivElement>(null)

  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  const [products, setProducts] = useState<any[]>([])
  const [customers, setCustomers] = useState<any[]>([])

  // Date filter
  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [customDateFrom, setCustomDateFrom] = useState('')
  const [customDateTo, setCustomDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const getDateRange = (): { from?: string; to?: string } => {
    const now = new Date()
    const y = now.getFullYear()
    const m = now.getMonth() // 0-based

    if (dateFilter === 'this_month') {
      const lastDay = new Date(y, m + 1, 0).getDate()
      const from = `${y}-${String(m + 1).padStart(2, '0')}-01`
      const to = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
      return { from, to }
    }
    if (dateFilter === 'last_month') {
      const lastMonthYear = m === 0 ? y - 1 : y
      const lastMonth = m === 0 ? 12 : m // 1-based
      const lastDay = new Date(lastMonthYear, lastMonth, 0).getDate()
      const from = `${lastMonthYear}-${String(lastMonth).padStart(2, '0')}-01`
      const to = `${lastMonthYear}-${String(lastMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
      return { from, to }
    }
    if (dateFilter === 'custom' && customDateFrom && customDateTo) {
      return { from: customDateFrom, to: customDateTo }
    }
    return {}
  }

  const productOptions = products.map(p => ({
    value: p.product_code,
    label: `${p.product_code} — ${p.product_name}`,
    sublabel: p.product_name,
  }))

  const customerOptions = customers.map(c => ({
    value: c.customer_name,
    label: c.customer_name,
    sublabel: c.customer_code,
  }))

  const totalPages = Math.ceil(totalItems / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems)

  // Product picker dialog
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerSearch, setPickerSearch] = useState('')
  const [pickerTarget, setPickerTarget] = useState<{ type: 'so' | 'q'; idx: number } | null>(null)

  const filteredPickerProducts = pickerSearch.trim()
    ? products.filter(p =>
        p.product_code.toLowerCase().includes(pickerSearch.toLowerCase()) ||
        p.product_name.toLowerCase().includes(pickerSearch.toLowerCase())
      )
    : products

  const openPicker = (type: 'so' | 'q', idx: number) => {
    setPickerTarget({ type, idx })
    setPickerSearch('')
    setPickerOpen(true)
  }

  const handlePickerSelect = (p: any) => {
    if (!pickerTarget) return
    if (pickerTarget.type === 'so') {
      const items = [...soItems]
      items[pickerTarget.idx] = {
        ...items[pickerTarget.idx],
        product_code: p.product_code,
        product_name: p.product_name,
        pad_code: p.pad_code || '',
        unit: p.unit || 'PCS',
        price: p.price || 0,
      }
      setSoItems(items)
    } else {
      const items = [...qForm.items]
      items[pickerTarget.idx] = {
        ...items[pickerTarget.idx],
        description: p.product_name,
        uom: p.unit || 'PCS',
        unitPrice: p.price || 0,
        amount: items[pickerTarget.idx].qty * (p.price || 0),
      }
      setQForm({ ...qForm, items })
    }
    setPickerOpen(false)
    setPickerTarget(null)
  }
  const emptySOItem = () => ({ product_code: '', product_name: '', pad_code: '', quantity: 0, remaining: 0, unit: 'PCS', price: 0, note: '' })
  const [soHeader, setSoHeader] = useState({
    order_number: '',
    status: 'OPEN' as SalesOrder['status'],
    ppic_status: 'PPIC CONFIRMED',
    customer_name: '',
    payment_type: 'TOP' as 'TOP' | 'CBD' | 'COD',
    payment_days: 30,
    payment_terms: 'TOP (30d)',
    notes: '',
    order_date: new Date().toISOString().split('T')[0],
    tax_percent: 11,
  })
  const [soItems, setSoItems] = useState([emptySOItem()])

  // Keep formData for edit single record (existing rows)
  const [formData, setFormData] = useState({
    order_number: '',
    status: 'OPEN' as SalesOrder['status'],
    ppic_status: 'PPIC CONFIRMED',
    customer_name: '',
    product_code: '',
    product_name: '',
    pad_code: '',
    quantity: 0,
    remaining: 0,
    unit: '',
    price: '' as string | number,
    payment_type: 'TOP' as 'TOP' | 'CBD' | 'COD',
    payment_days: 30,
    payment_terms: 'TOP (30d)',
    notes: '',
    order_date: new Date().toISOString().split('T')[0],
  })

  // Helper to parse Indonesian price format
  const parsePrice = (value: any): number => {
    if (!value) return 0
    let str = value.toString().trim().replace(/Rp\s*/gi, '').trim()
    if (str.includes(',')) {
      str = str.replace(/\./g, '').replace(',', '.')
    } else if (str.includes('.')) {
      const parts = str.split('.')
      if (parts.length > 2 || (parts.length === 2 && parts[1].length > 2)) {
        str = str.replace(/\./g, '')
      }
    }
    return parseFloat(str.replace(/[^0-9.-]/g, '')) || 0
  }

  useEffect(() => {
    loadData()
  }, [currentPage, rowsPerPage, searchQuery, dateFilter, customDateFrom, customDateTo, statusFilter])

  useEffect(() => {
    loadProducts()
    loadCustomers()
  }, [])

  // Close action dropdown on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (actionRef.current && !actionRef.current.contains(e.target as Node)) {
        setOpenActionId(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const loadData = async () => {
    try {
      setIsLoading(true)
      const { from, to } = getDateRange()
      const searchWithStatus = searchQuery.trim()
        ? (statusFilter !== 'all' ? `${searchQuery} status:${statusFilter}` : searchQuery)
        : ''
      const result = searchQuery.trim()
        ? await salesOrderAPI.search(searchQuery, currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
        : await salesOrderAPI.getAll(currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      setData(result.data)
      setTotalItems(result.total)
      // Load PPIC order numbers to disable confirm button
      workOrderAPI.getOrderNumbersInPPIC().then(setPpicOrderNumbers).catch(() => {})
    } catch (error) {
      console.error('Failed to load data:', error)
      setToast({ message: 'Failed to load data', type: 'error' })
    } finally {
      setIsLoading(false)
    }
  }

  const loadProducts = async () => {
    try {
      const result = await productPackagingAPI.getAll(1, 10000)
      setProducts(result.data)
    } catch (error) {
      console.error('Failed to load products:', error)
    }
  }

  const loadCustomers = async () => {
    try {
      const result = await customerAPI.getAll(1, 10000)
      setCustomers(result.data)
    } catch (error) {
      console.error('Failed to load customers:', error)
    }
  }

  const handleSelectProduct = (productCode: string) => {
    const product = products.find(p => p.product_code === productCode)
    if (product) {
      setFormData(f => ({
        ...f,
        product_code: product.product_code,
        product_name: product.product_name,
        pad_code: product.pad_code || '',
        unit: product.unit || '',
        price: product.price || '',
        customer_name: product.customer_name || f.customer_name,
      }))
    }
  }

  const handleOpenDialog = (item?: SalesOrder) => {
    if (item) {
      // Edit single existing record
      setEditingItem(item)
      setFormData({
        order_number: item.order_number,
        status: item.status,
        ppic_status: item.ppic_status,
        customer_name: item.customer_name,
        product_code: item.product_code,
        product_name: item.product_name,
        pad_code: item.pad_code,
        quantity: item.quantity,
        remaining: item.remaining,
        unit: item.unit,
        price: item.price,
        payment_type: (item.payment_terms?.startsWith('TOP') ? 'TOP' : item.payment_terms?.startsWith('CBD') ? 'CBD' : 'COD') as 'TOP' | 'CBD' | 'COD',
        payment_days: parseInt(item.payment_terms?.match(/\d+/)?.[0] || '30') || 30,
        payment_terms: item.payment_terms,
        notes: item.notes,
        order_date: item.order_date ? item.order_date.split('T')[0] : new Date().toISOString().split('T')[0],
      })
    } else {
      // Add new — multi-item mode
      setEditingItem(null)
      setSoHeader({
        order_number: '',
        status: 'OPEN',
        ppic_status: 'PPIC CONFIRMED',
        customer_name: '',
        payment_type: 'TOP',
        payment_days: 30,
        payment_terms: 'TOP (30d)',
        notes: '',
        order_date: new Date().toISOString().split('T')[0],
        tax_percent: 11,
      })
      setSoItems([emptySOItem()])
    }
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    try {
      if (editingItem) {
        // Edit single record
        const payload = { ...formData, price: parsePrice(formData.price) }
        await salesOrderAPI.update(editingItem.id, payload)
      } else {
        // Create multiple records from soItems
        const validItems = soItems.filter(it => it.product_code.trim() || it.product_name.trim())
        if (!validItems.length) { setToast({ message: 'Add at least one product', type: 'error' }); return }
        await Promise.all(validItems.map(it => salesOrderAPI.create({
          order_number: soHeader.order_number,
          status: soHeader.status,
          ppic_status: soHeader.ppic_status,
          customer_name: soHeader.customer_name,
          product_code: it.product_code,
          product_name: it.product_name,
          pad_code: it.pad_code,
          quantity: it.quantity,
          remaining: it.remaining || it.quantity,
          unit: it.unit,
          price: it.price,
          payment_terms: soHeader.payment_terms,
          notes: soHeader.notes,
          order_date: soHeader.order_date,
        })))
      }
      setIsDialogOpen(false)
      setEditingItem(null)
      loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (error: any) {
      setToast({ message: `Failed to save: ${error.message}`, type: 'error' })
    }
  }

  const handleSendToPPIC = async (item: SalesOrder) => {
    try {
      const woNumber = await workOrderAPI.generateWONumber()
      await workOrderAPI.create({
        work_order_number: woNumber,
        order_number: item.order_number,
        status: 'OPEN',
        customer_name: item.customer_name,
        product_code: item.product_code,
        product_name: item.product_name,
        pad_code: item.pad_code,
        quantity: item.quantity,
        progress: 0,
        schedule_pr: '',
        schedule_start: '',
        schedule_end: '',
        schedule_delivery: '',
        pr_status: '',
        notes: item.notes,
      })
      // Trigger inventory_product: tambah outgoing_production
      try {
        const { triggerProductOutgoing } = await import('@/utils/inventory-triggers')
        await triggerProductOutgoing(
          item.product_code,
          item.product_name,
          item.customer_name,
          item.quantity
        )
      } catch (e) { console.error('Inventory trigger failed:', e) }
      setPpicOrderNumbers(prev => new Set([...prev, item.order_number]))
      setToast({ message: `Sent to PPIC as ${woNumber}`, type: 'success' })
    } catch (error: any) {
      setToast({ message: `Failed to send to PPIC: ${error.message}`, type: 'error' })
    }
  }

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure?')) {
      try {
        await salesOrderAPI.delete(id)
        loadData()
        setToast({ message: 'Deleted successfully', type: 'success' })
      } catch (error: any) {
        setToast({ message: `Failed to delete: ${error.message}`, type: 'error' })
      }
    }
  }

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds(checked ? new Set(data.map(i => i.id)) : new Set())
  }

  const handleSelectOne = (id: string, checked: boolean) => {
    const s = new Set(selectedIds)
    checked ? s.add(id) : s.delete(id)
    setSelectedIds(s)
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.size) return
    if (window.confirm(`Delete ${selectedIds.size} selected orders?`)) {
      try {
        await salesOrderAPI.bulkDelete(Array.from(selectedIds))
        setSelectedIds(new Set())
        loadData()
        setToast({ message: 'Deleted successfully', type: 'success' })
      } catch (error: any) {
        setToast({ message: `Failed to delete: ${error.message}`, type: 'error' })
      }
    }
  }

  const handleExportExcel = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getDateRange()
      const allData = await salesOrderAPI.exportAll(searchQuery.trim() || undefined, from, to)
      const exportData = allData.map((item, index) => ({
        'NO': index + 1,
        'Order Number': item.order_number,
        'Status': item.status,
        'Customer Name': item.customer_name,
        'Product Code': item.product_code,
        'Product Name': item.product_name,
        'Pad Code': item.pad_code,
        'Quantity': item.quantity,
        'Remaining': item.remaining,
        'Unit': item.unit,
        'Price': item.price,
        'Total': item.total,
        'Payment Terms': item.payment_terms,
        'Notes': item.notes,
        'Order Date': item.order_date ? item.order_date.split('T')[0] : '',
        'Created At': new Date(item.created_at).toLocaleDateString('id-ID'),
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Sales Order')
      XLSX.writeFile(wb, `sales_order_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${allData.length} records`, type: 'success' })
    } catch (error: any) {
      setToast({ message: `Export failed: ${error.message}`, type: 'error' })
    }
  }

  const handleDownloadTemplate = () => {
    const template = [{
      'NO': 1,
      'Customer Code': 'PL0136',
      'Product Code': 'KRT03849',
      'Create date': '2026-04-10',
      'Order Number': 'PO/2026/D/004/RMI',
      'Customer Name': 'PT. TECHNO INDONESIA',
      'Item Name': 'LAYER CTN 316X206 MM',
      'Qty': 300,
      'Price': 520,
      'Total': 156000,
      'Remaining': 300,
    }]
    const ws = XLSX.utils.json_to_sheet(template)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Template')
    XLSX.writeFile(wb, 'sales_order_template.xlsx')
  }

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsImporting(true)
    setIsImportDialogOpen(false)
    setToast({ message: 'Importing data...', type: 'info' })

    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const bytes = new Uint8Array(event.target?.result as ArrayBuffer)
        const workbook = XLSX.read(bytes, { type: 'array' })
        const worksheet = workbook.Sheets[workbook.SheetNames[0]]
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: '' }) as any[]

        console.log('Raw import data (first row):', jsonData[0])
        console.log('All keys:', jsonData[0] ? Object.keys(jsonData[0]) : [])

        let successCount = 0
        let errorCount = 0
        const errors: string[] = []
        const BATCH_SIZE = 10

        // Normalize keys: trim whitespace from all keys
        const normalizedData = jsonData.map(row => {
          const normalized: any = {}
          Object.keys(row).forEach(k => { normalized[k.trim()] = row[k] })
          return normalized
        })

        // Support both Indonesian headers (from actual Excel) and English headers (from template)
        const getField = (row: any, ...keys: string[]) => {
          for (const k of keys) {
            if (row[k] !== undefined && row[k] !== '') return row[k]
          }
          return ''
        }

        const validRows = normalizedData.filter(row => {
          const orderNum = getField(row, 'NO TRANSAKSI', 'Order Number', 'order_number')
          return orderNum.toString().trim() !== ''
        })

        console.log(`Total rows: ${jsonData.length}, Valid rows: ${validRows.length}`)

        for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
          const batch = validRows.slice(i, i + BATCH_SIZE)
          const results = await Promise.allSettled(batch.map(async (row) => {
            const qty = parseInt(getField(row, 'JML', 'Qty', 'Quantity', 'quantity') || 0)
            const remainRaw = getField(row, 'REMAIN PO', 'Remaining', 'remaining')
            const remaining = remainRaw !== '' ? parseInt(remainRaw) : qty
            const price = parsePrice(getField(row, 'HARGA', 'Price', 'price') || 0)
            const orderNumber = getField(row, 'NO TRANSAKSI', 'Order Number', 'order_number').toString().trim()
            const productCode = getField(row, 'KD. ITEM', 'Product Code', 'Item Code', 'product_code').toString().trim()
            const customerName = getField(row, 'CUSTOMER', 'Customer Name', 'customer_name').toString().trim()
            const itemName = getField(row, 'NAMA ITEM', 'Item Name', 'Product Name', 'product_name').toString().trim()
            const orderDate = getField(row, 'DATE', 'Create date', 'Order Date', 'order_date').toString().trim()
              || new Date().toISOString().split('T')[0]

            await salesOrderAPI.create({
              order_number: orderNumber,
              status: 'OPEN' as SalesOrder['status'],
              ppic_status: getField(row, 'PPIC Status', 'ppic_status') || 'PPIC CONFIRMED',
              customer_name: customerName,
              product_code: productCode,
              product_name: itemName,
              pad_code: getField(row, 'Pad Code', 'pad_code') || '',
              quantity: qty,
              remaining: remaining,
              unit: getField(row, 'Unit', 'unit') || 'PCS',
              price: price,
              payment_terms: getField(row, 'Payment Terms', 'payment_terms') || 'TOP (30d)',
              notes: getField(row, 'Notes', 'notes') || '',
              order_date: orderDate,
            })
          }))

          results.forEach(r => {
            if (r.status === 'fulfilled') successCount++
            else { errorCount++; errors.push(String(r.reason)) }
          })

          setToast({ message: `Imported ${successCount}/${validRows.length}...`, type: 'info' })
          if (errorCount > 100) break
          if (i + BATCH_SIZE < validRows.length) await new Promise(r => setTimeout(r, 100))
        }

        setIsImporting(false)
        loadData()
        if (errorCount > 0) {
          console.log('Import errors:', errors.slice(0, 20))
          setToast({ message: `Imported ${successCount}, ${errorCount} failed. Check console.`, type: 'error' })
        } else {
          setToast({ message: `Successfully imported ${successCount} orders`, type: 'success' })
        }
        e.target.value = ''
      } catch (error: any) {
        setIsImporting(false)
        setToast({ message: `Failed to import: ${error.message}`, type: 'error' })
      }
    }
    reader.readAsArrayBuffer(file)
  }

  const emptyRows = Array(Math.max(0, rowsPerPage - data.length)).fill(null)

  return (
    <div className="flex flex-col h-full">

      {/* Quotation Tab */}
      {activeTab === 'quotation' && (
        <TableLayout
          title=""
          searchBar={
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <div className="flex border border-gray-200 rounded-lg overflow-hidden flex-shrink-0">
                <button onClick={() => setActiveTab('sales_order')} className="px-4 py-2 text-sm font-medium bg-white text-gray-500 hover:bg-gray-50 transition-colors">Sales Order</button>
                <button onClick={() => setActiveTab('quotation')} className="px-4 py-2 text-sm font-medium bg-blue-600 text-white">Quotation</button>
              </div>
              <div className="flex-1 min-w-0">
                <SearchBar value={qSearch} onChange={(v) => { setQSearch(v); setQPage(1) }} placeholder="Search by Quotation No, Customer, Matched SO..." />
              </div>
              <select value={qDateFilter} onChange={(e) => { setQDateFilter(e.target.value as any); setQPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32">
                <option value="all">All Dates</option>
                <option value="this_month">This Month</option>
                <option value="last_month">Last Month</option>
                <option value="custom">Custom</option>
              </select>
              {qDateFilter === 'custom' && (
                <>
                  <input type="date" value={qDateFrom} onChange={(e) => { setQDateFrom(e.target.value); setQPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-36" />
                  <span className="text-gray-400 text-sm flex-shrink-0">–</span>
                  <input type="date" value={qDateTo} onChange={(e) => { setQDateTo(e.target.value); setQPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-36" />
                </>
              )}
            </div>
          }
          actions={
            <>
              <select value={qRows} onChange={(e) => { setQRows(Number(e.target.value)); setQPage(1) }} className="px-3 py-2 border border-gray-300 rounded-lg text-sm w-24">
                <option value={20}>20</option><option value={50}>50</option><option value={100}>100</option>
              </select>
              <button onClick={() => handleQOpenDialog()} className="btn btn-primary whitespace-nowrap">+ Add New</button>
              <button onClick={handleQExport} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap">
                <Download size={18} /> Export
              </button>
              <button onClick={() => setQImportDialogOpen(true)} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap">
                <Upload size={18} /> Import
              </button>
            </>
          }
          pagination={
            <Pagination currentPage={qPage} totalPages={qTotalPages} totalItems={qTotal} startIndex={qStartIndex} endIndex={qEndIndex} onPageChange={setQPage} />
          }
        >
          {qSelectedIds.size > 0 && (
            <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center justify-between">
              <span className="text-sm text-blue-800">{qSelectedIds.size} selected</span>
              <button onClick={handleQBulkDelete} className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700">Delete Selected</button>
            </div>
          )}
          <div className="table-container">
            <table className="table table-fixed w-full">
              <thead>
                <tr>
                  <th className="w-12">
                    <input type="checkbox"
                      checked={qData.length > 0 && qSelectedIds.size === qData.length}
                      ref={input => { if (input) input.indeterminate = qSelectedIds.size > 0 && qSelectedIds.size < qData.length }}
                      onChange={e => setQSelectedIds(e.target.checked ? new Set(qData.map(i => i.id)) : new Set())}
                      className="cursor-pointer"
                    />
                  </th>
                  <th className="w-10">NO</th>
                  <th className="w-40">QUOTATION NO</th>
                  <th className="w-48">CUSTOMER NAME</th>
                  <th className="w-28">PAYMENT TERMS</th>
                  <th className="w-40">MATCHED SO</th>
                  <th className="w-28">CREATED AT</th>
                  <th className="w-24">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {qData.map((item, index) => (
                  <tr key={item.id}>
                    <td className="w-12">
                      <input type="checkbox" checked={qSelectedIds.has(item.id)}
                        onChange={e => {
                          const s = new Set(qSelectedIds)
                          e.target.checked ? s.add(item.id) : s.delete(item.id)
                          setQSelectedIds(s)
                        }} className="cursor-pointer" />
                    </td>
                    <td className="w-10">{qStartIndex + index + 1}</td>
                    <td className="w-40 truncate text-xs font-medium" title={item.quotation_number}>{item.quotation_number}</td>
                    <td className="w-48 truncate text-xs" title={item.customer_name}>{item.customer_name}</td>
                    <td className="w-28 truncate text-xs">{item.payment_terms}</td>
                    <td className="w-40 truncate text-xs" title={item.matched_so}>{item.matched_so}</td>
                    <td className="w-28 text-xs">{new Date(item.created_at).toLocaleDateString('id-ID')}</td>
                    <td className="w-24">
                      <div className="flex gap-1">
                        <button onClick={() => handleQOpenDialog(item)} className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">Edit</button>
                        <button onClick={() => handleQPrint(item)} className="px-2 py-1 bg-green-600 text-white rounded text-xs hover:bg-green-700">Print</button>
                        <button onClick={() => handleQDelete(item.id)} className="px-2 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700">Del</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {Array(Math.max(0, qRows - qData.length)).fill(null).map((_, idx) => (
                  <tr key={`qempty-${idx}`} className="h-8">
                    <td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {qData.length === 0 && <div className="text-center py-8 text-gray-500">No data found</div>}
          </div>

          {/* Quotation Dialog */}
          <BaseDialog isOpen={qDialogOpen} title={qEditing ? 'Edit Quotation' : 'Add Quotation'} onClose={() => { setQDialogOpen(false); setQEditing(null) }}
            maxWidth="max-w-5xl"
            actions={
              <>
                <button onClick={() => { setQDialogOpen(false); setQEditing(null) }} className="btn btn-secondary">Cancel</button>
                <button onClick={handleQSave} className="btn btn-primary">Save</button>
              </>
            }
          >
            <div className="space-y-4">
              {/* Header Info — 3 column grid */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" placeholder="Auto-generate if empty (QUO/YYYY/MM/XXX)" value={qForm.quotation_number} onChange={e => setQForm({ ...qForm, quotation_number: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
                    <input type="date" value={qForm.quote_date} onChange={e => setQForm({ ...qForm, quote_date: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
                  </div>
                  <SearchableSelect
                    options={customerOptions}
                    value={qForm.customer_name}
                    onChange={(val) => {
                      const c = customers.find(c => c.customer_name === val)
                      setQForm({ ...qForm, customer_name: val, customer_address: c?.address || qForm.customer_address })
                    }}
                    placeholder="Select or search customer..."
                  />
                  <input type="text" placeholder="Or type customer name manually" value={qForm.customer_name} onChange={e => setQForm({ ...qForm, customer_name: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
                  <textarea placeholder="Customer Address" value={qForm.customer_address} onChange={e => setQForm({ ...qForm, customer_address: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" rows={2} />
                </div>
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" placeholder="Attn. To" value={qForm.attn_to} onChange={e => setQForm({ ...qForm, attn_to: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
                    <input type="text" placeholder="Contact" value={qForm.contact} onChange={e => setQForm({ ...qForm, contact: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" placeholder="Payment Terms" value={qForm.payment_terms} onChange={e => setQForm({ ...qForm, payment_terms: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
                    <input type="text" placeholder="Matched SO" value={qForm.matched_so} onChange={e => setQForm({ ...qForm, matched_so: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-gray-500">Discount %</label>
                      <input type="number" value={qForm.discount_percent} onChange={e => setQForm({ ...qForm, discount_percent: parseFloat(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">Tax %</label>
                      <input type="number" value={(qForm as any).tax_percent ?? 11} onChange={e => setQForm({ ...qForm, tax_percent: parseFloat(e.target.value) || 0 } as any)} className="w-full px-2 py-1 border rounded text-xs" />
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <div>
                    <label className="text-xs text-gray-500">Remarks (one per line)</label>
                    <textarea value={qForm.remarks.join('\n')} onChange={e => setQForm({ ...qForm, remarks: e.target.value.split('\n') })} className="w-full px-2 py-1 border rounded text-xs" rows={3} />
                  </div>
                  <textarea placeholder="Notes" value={qForm.notes} onChange={e => setQForm({ ...qForm, notes: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" rows={2} />
                </div>
              </div>

              {/* Items — full width below */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <h3 className="font-semibold text-sm text-gray-800">Items</h3>
                  <button onClick={() => setQForm({ ...qForm, items: [...qForm.items, { ...emptyQItem(), no: qForm.items.length + 1 }] })}
                    className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">+ Add Item</button>
                </div>
                <div className="overflow-auto max-h-64 border rounded">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-gray-50">
                      <tr>
                        <th className="px-2 py-1 text-left w-8">No</th>
                        <th className="px-2 py-1 text-left">Product / Description</th>
                        <th className="px-2 py-1 text-right w-14">Qty</th>
                        <th className="px-2 py-1 text-left w-14">UoM</th>
                        <th className="px-2 py-1 text-right w-20">Unit Price</th>
                        <th className="px-2 py-1 text-right w-20">Amount</th>
                        <th className="px-2 py-1 text-left w-28">Note</th>
                        <th className="px-2 py-1 w-6"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {qForm.items.map((item, idx) => (
                        <tr key={idx} className="border-t">
                          <td className="px-1 py-1 text-center w-8">{idx + 1}</td>
                          <td className="px-1 py-1">
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => openPicker('q', idx)}
                                className="flex-shrink-0 px-2 py-1 bg-gray-100 border border-gray-300 rounded text-xs hover:bg-blue-50 hover:border-blue-400"
                                title="Pick from product list"
                              >🔍</button>
                              <input type="text" value={item.description} onChange={e => {
                                const items = [...qForm.items]; items[idx] = { ...items[idx], description: e.target.value }; setQForm({ ...qForm, items })
                              }} className="flex-1 border-0 bg-transparent text-xs focus:outline-none focus:bg-blue-50 px-1 rounded min-w-0" placeholder="Description or pick product..." />
                            </div>
                          </td>
                          <td className="px-1 py-1">
                            <input type="number" value={item.qty || ''} onChange={e => {
                              const items = [...qForm.items]; const qty = parseFloat(e.target.value) || 0; items[idx] = { ...items[idx], qty, amount: qty * items[idx].unitPrice }; setQForm({ ...qForm, items })
                            }} className="w-full border-0 bg-transparent text-xs text-right focus:outline-none focus:bg-blue-50 px-1" />
                          </td>
                          <td className="px-1 py-1">
                            <input type="text" value={item.uom} onChange={e => {
                              const items = [...qForm.items]; items[idx] = { ...items[idx], uom: e.target.value }; setQForm({ ...qForm, items })
                            }} className="w-full border-0 bg-transparent text-xs focus:outline-none focus:bg-blue-50 px-1" />
                          </td>
                          <td className="px-1 py-1">
                            <input type="number" value={item.unitPrice || ''} onChange={e => {
                              const items = [...qForm.items]; const unitPrice = parseFloat(e.target.value) || 0; items[idx] = { ...items[idx], unitPrice, amount: items[idx].qty * unitPrice }; setQForm({ ...qForm, items })
                            }} className="w-full border-0 bg-transparent text-xs text-right focus:outline-none focus:bg-blue-50 px-1" />
                          </td>
                          <td className="px-1 py-1 text-right text-gray-600">{(item.qty * item.unitPrice).toLocaleString('id-ID')}</td>
                          <td className="px-1 py-1">
                            <input type="text" value={item.note || ''} onChange={e => {
                              const items = [...qForm.items]; items[idx] = { ...items[idx], note: e.target.value }; setQForm({ ...qForm, items })
                            }} className="w-full border-0 bg-transparent text-xs focus:outline-none focus:bg-blue-50 px-1" placeholder="Note" />
                          </td>
                          <td className="px-1 py-1">
                            <button onClick={() => setQForm({ ...qForm, items: qForm.items.filter((_, i) => i !== idx) })} className="text-red-500 hover:text-red-700 text-xs">×</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t bg-gray-50">
                      {(() => {
                        const subtotal = qForm.items.reduce((s, it) => s + it.qty * it.unitPrice, 0)
                        const discount = subtotal * (qForm.discount_percent || 0) / 100
                        const afterDiscount = subtotal - discount
                        const tax = afterDiscount * ((qForm as any).tax_percent ?? 11) / 100
                        const total = afterDiscount + tax
                        return (
                          <>
                            <tr><td colSpan={5} className="px-2 py-1 text-right text-xs">Subtotal:</td><td className="px-2 py-1 text-right text-xs">{subtotal.toLocaleString('id-ID')}</td><td></td></tr>
                            <tr><td colSpan={5} className="px-2 py-1 text-right text-xs">Discount ({qForm.discount_percent}%):</td><td className="px-2 py-1 text-right text-xs text-red-600">-{discount.toLocaleString('id-ID')}</td><td></td></tr>
                            <tr><td colSpan={5} className="px-2 py-1 text-right text-xs">Tax ({(qForm as any).tax_percent ?? 11}%):</td><td className="px-2 py-1 text-right text-xs">{tax.toLocaleString('id-ID')}</td><td></td></tr>
                            <tr className="font-semibold border-t"><td colSpan={5} className="px-2 py-1 text-right text-xs">Total:</td><td className="px-2 py-1 text-right text-xs">{total.toLocaleString('id-ID')}</td><td></td></tr>
                          </>
                        )
                      })()}
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Signature Section */}
              <div className="border-t pt-3">
                <h3 className="font-semibold text-sm text-gray-800 mb-2">Signature (TTD Owner/PIC)</h3>
                <div className="grid grid-cols-3 gap-4 items-start">
                  <div className="space-y-2">
                    <label className="text-xs text-gray-500">Upload Signature Image</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={e => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        const reader = new FileReader()
                        reader.onload = ev => setQForm({ ...qForm, signature_image: ev.target?.result as string })
                        reader.readAsDataURL(file)
                      }}
                      className="w-full text-xs"
                    />
                    {(qForm as any).signature_image && (
                      <div className="relative inline-block">
                        <img src={(qForm as any).signature_image} alt="Signature" className="max-h-16 max-w-full border rounded" />
                        <button
                          onClick={() => setQForm({ ...qForm, signature_image: '' } as any)}
                          className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-4 h-4 text-xs flex items-center justify-center hover:bg-red-600"
                        >×</button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-gray-500 uppercase tracking-wide">Signature Name</label>
                    <input
                      type="text"
                      value={(qForm as any).signature_name}
                      onChange={e => setQForm({ ...qForm, signature_name: e.target.value } as any)}
                      className="w-full px-2 py-1 border rounded text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-gray-500 uppercase tracking-wide">Signature Title</label>
                    <input
                      type="text"
                      value={(qForm as any).signature_title}
                      onChange={e => setQForm({ ...qForm, signature_title: e.target.value } as any)}
                      className="w-full px-2 py-1 border rounded text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>
          </BaseDialog>

          {/* Template Select Dialog */}
          <BaseDialog
            isOpen={qPrintSelectOpen}
            title="Choose Print Template"
            onClose={() => setQPrintSelectOpen(false)}
            actions={<button onClick={() => setQPrintSelectOpen(false)} className="btn btn-secondary">Cancel</button>}
          >
            <div className="grid grid-cols-2 gap-4 py-2">
              <button
                onClick={() => handleQGeneratePreview('6ply')}
                className="flex flex-col items-center gap-3 p-6 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all group"
              >
                <div className="w-16 h-20 bg-gray-100 border border-gray-300 rounded flex items-center justify-center group-hover:bg-blue-100">
                  <span className="text-2xl">📄</span>
                </div>
                <div className="text-center">
                  <div className="font-semibold text-sm text-gray-800">6-Ply / Continuous</div>
                  <div className="text-xs text-gray-500 mt-1">Classic format with black header</div>
                </div>
              </button>
              <button
                onClick={() => handleQGeneratePreview('a4')}
                className="flex flex-col items-center gap-3 p-6 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all group"
              >
                <div className="w-16 h-20 bg-gray-100 border border-gray-300 rounded flex items-center justify-center group-hover:bg-blue-100">
                  <span className="text-2xl">🗒️</span>
                </div>
                <div className="text-center">
                  <div className="font-semibold text-sm text-gray-800">A4 Standard</div>
                  <div className="text-xs text-gray-500 mt-1">Clean A4 with tax breakdown</div>
                </div>
              </button>
            </div>
          </BaseDialog>

          {/* Preview Dialog */}
          {qPreviewOpen && (
            <div className="fixed inset-0 z-[9999] bg-black bg-opacity-60 flex flex-col">
              {/* Toolbar */}
              <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
                <span className="font-semibold text-sm">Preview — {qPrintItem?.quotation_number}</span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      const iframe = document.getElementById('q-preview-iframe') as HTMLIFrameElement
                      iframe?.contentWindow?.print()
                    }}
                    className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 flex items-center gap-2"
                  >
                    🖨️ Print
                  </button>
                  <button
                    onClick={() => {
                      const blob = new Blob([qPreviewHtml], { type: 'text/html' })
                      const url = URL.createObjectURL(blob)
                      const a = document.createElement('a')
                      a.href = url
                      a.download = `${qPrintItem?.quotation_number || 'quotation'}.html`
                      a.click()
                      URL.revokeObjectURL(url)
                    }}
                    className="px-4 py-1.5 bg-green-600 text-white rounded text-sm hover:bg-green-700 flex items-center gap-2"
                  >
                    💾 Save
                  </button>
                  <button
                    onClick={() => { setQPreviewOpen(false); setQPreviewHtml('') }}
                    className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500"
                  >
                    ✕ Close
                  </button>
                </div>
              </div>
              {/* iframe preview */}
              <iframe
                id="q-preview-iframe"
                srcDoc={qPreviewHtml}
                className="flex-1 w-full bg-white"
                title="Quotation Preview"
              />
            </div>
          )}

          {/* Quotation Import Dialog */}
          <BaseDialog isOpen={qImportDialogOpen} title="Import Quotation from Excel" onClose={() => setQImportDialogOpen(false)}
            actions={
              <>
                <button onClick={() => {
                  const ws = XLSX.utils.json_to_sheet([{ 'Quotation Number': 'QUO-001', 'Customer Name': 'PT. Example', 'Payment Terms': 'TOP (30d)', 'Matched SO': 'PO/2026/001', 'Notes': '' }])
                  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Template')
                  XLSX.writeFile(wb, 'quotation_template.xlsx')
                }} className="btn btn-secondary flex items-center gap-2">
                  <FileDown size={18} /> Download Template
                </button>
                <button onClick={() => setQImportDialogOpen(false)} className="btn btn-secondary">Cancel</button>
                <button onClick={() => {
                  const fi = document.getElementById('q-import-file') as HTMLInputElement
                  if (fi?.files?.[0]) handleQImport({ target: fi } as any)
                  else setToast({ message: 'Please select a file first', type: 'error' })
                }} className="btn btn-primary" disabled={qImporting}>
                  {qImporting ? 'Importing...' : 'Import'}
                </button>
              </>
            }
          >
            <div className="space-y-4">
              <p className="text-sm text-gray-600">Upload Excel (.xlsx) with columns: Quotation Number, Customer Name, Payment Terms, Matched SO, Notes</p>
              <input id="q-import-file" type="file" accept=".xlsx,.xls" className="w-full px-3 py-2 border rounded-lg" />
            </div>
          </BaseDialog>
        </TableLayout>
      )}

      {/* Sales Order Tab */}
      {activeTab === 'sales_order' && (
        <TableLayout
          title=""
          searchBar={
            <div className="flex items-center gap-2 flex-1 min-w-0">
              {/* Tabs inline with search */}
              <div className="flex border border-gray-200 rounded-lg overflow-hidden flex-shrink-0">
                <button onClick={() => setActiveTab('sales_order')} className="px-4 py-2 text-sm font-medium bg-blue-600 text-white">Sales Order</button>
                <button onClick={() => setActiveTab('quotation')} className="px-4 py-2 text-sm font-medium bg-white text-gray-500 hover:bg-gray-50 transition-colors">Quotation</button>
              </div>
              <div className="flex-1 min-w-0">
                <SearchBar
                  value={searchQuery}
                  onChange={(v) => { setSearchQuery(v); setCurrentPage(1); }}
                  placeholder="Search by Order Number, Customer, Product, Status..."
                />
              </div>
              <select
                value={dateFilter}
                onChange={(e) => { setDateFilter(e.target.value as any); setCurrentPage(1); }}
                className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32"
              >
                <option value="all">All Dates</option>
                <option value="this_month">This Month</option>
                <option value="last_month">Last Month</option>
                <option value="custom">Custom</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-28"
              >
                <option value="all">All Status</option>
                <option value="OPEN">Open</option>
                <option value="CLOSED">Closed</option>
              </select>
              {dateFilter === 'custom' && (
                <>
                  <input type="date" value={customDateFrom} onChange={(e) => { setCustomDateFrom(e.target.value); setCurrentPage(1); }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-36" />
                  <span className="text-gray-400 text-sm flex-shrink-0">–</span>
                  <input type="date" value={customDateTo} onChange={(e) => { setCustomDateTo(e.target.value); setCurrentPage(1); }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-36" />
                </>
              )}
            </div>
          }
          actions={
            <>
              <select
                value={rowsPerPage}
                onChange={(e) => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm w-24"
              >
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <button onClick={() => handleOpenDialog()} className="btn btn-primary whitespace-nowrap">+ Add New</button>
              <button onClick={handleExportExcel} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap">
                <Download size={18} /> Export
              </button>
              <button onClick={() => setIsImportDialogOpen(true)} className="btn btn-secondary flex items-center gap-2 whitespace-nowrap">
                <Upload size={18} /> Import
              </button>
            </>
          }
      pagination={
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          startIndex={startIndex}
          endIndex={endIndex}
          onPageChange={setCurrentPage}
        />
      }
    >
      {selectedIds.size > 0 && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center justify-between">
          <span className="text-sm text-blue-800">{selectedIds.size} order{selectedIds.size > 1 ? 's' : ''} selected</span>
          <button onClick={handleBulkDelete} className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700">Delete Selected</button>
        </div>
      )}

      <div className="table-container">
        <table className="table table-fixed w-full">
          <thead>
            <tr>
              <th className="w-12">
                <input type="checkbox"
                  checked={data.length > 0 && selectedIds.size === data.length}
                  ref={input => { if (input) input.indeterminate = selectedIds.size > 0 && selectedIds.size < data.length }}
                  onChange={e => handleSelectAll(e.target.checked)}
                  className="cursor-pointer"
                />
              </th>
              <th className="w-10">NO</th>
              <th className="w-36">ORDER NUMBER</th>
              <th className="w-20">STATUS</th>
              <th className="w-36">CUSTOMER NAME</th>
              <th className="w-24">PRODUCT CODE</th>
              <th className="w-48">PRODUCT NAME</th>
              <th className="w-20">PAD CODE</th>
              <th className="w-20">QTY</th>
              <th className="w-20">REMAINING</th>
              <th className="w-24">PRICE</th>
              <th className="w-28">TOTAL</th>
              <th className="w-24">TERMS</th>
              <th className="w-24">ORDER DATE</th>
              <th className="w-20">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id}>
                <td className="w-12">
                  <input type="checkbox" checked={selectedIds.has(item.id)}
                    onChange={e => handleSelectOne(item.id, e.target.checked)} className="cursor-pointer" />
                </td>
                <td className="w-10">{startIndex + index + 1}</td>
                <td className="w-36 truncate font-medium text-xs" title={item.order_number}>{item.order_number}</td>
                <td className="w-20">
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[item.status] || 'bg-gray-100'}`}>
                    {item.status}
                  </span>
                </td>
                <td className="w-36 truncate text-xs" title={item.customer_name}>{item.customer_name}</td>
                <td className="w-24 truncate text-xs" title={item.product_code}>{item.product_code}</td>
                <td className="w-48 truncate text-xs" title={item.product_name}>{item.product_name}</td>
                <td className="w-20 truncate text-xs">{item.pad_code}</td>
                <td className="w-20 text-right text-xs">{item.quantity?.toLocaleString('id-ID')} {item.unit}</td>
                <td className="w-20 text-right text-xs">{item.remaining?.toLocaleString('id-ID')}</td>
                <td className="w-24 text-right text-xs">Rp {item.price?.toLocaleString('id-ID')}</td>
                <td className="w-28 text-right text-xs font-semibold text-green-700">Rp {item.total?.toLocaleString('id-ID')}</td>
                <td className="w-24 truncate text-xs">{item.payment_terms}</td>
                <td className="w-24 text-xs">{item.order_date ? new Date(item.order_date).toLocaleDateString('id-ID') : '-'}</td>
                <td className="w-20">
                  <div className="relative" ref={openActionId === item.id ? actionRef : null}>
                    <button
                      onClick={() => setOpenActionId(openActionId === item.id ? null : item.id)}
                      className="p-1.5 rounded hover:bg-gray-100 border border-gray-300"
                    >
                      <MoreVertical size={14} />
                    </button>
                    {openActionId === item.id && (
                      <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[120px]">
                        <button
                          onClick={() => { handleOpenDialog(item); setOpenActionId(null) }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50"
                        >
                          Edit
                        </button>
                        {!ppicOrderNumbers.has(item.order_number) ? (
                          <button
                            onClick={() => { handleSendToPPIC(item); setOpenActionId(null) }}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 text-blue-700"
                          >
                            Send to PPIC
                          </button>
                        ) : (
                          <div className="px-3 py-2 text-xs text-gray-400">✓ In PPIC</div>
                        )}
                        <button
                          onClick={() => { handleDelete(item.id); setOpenActionId(null) }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {emptyRows.map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-8">
                <td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && !isLoading && (
          <div className="text-center py-8 text-gray-500">No data found</div>
        )}
      </div>

      {/* Add/Edit Dialog */}
      <BaseDialog
        isOpen={isDialogOpen}
        title={editingItem ? 'Edit Sales Order' : 'Add Sales Order'}
        onClose={() => { setIsDialogOpen(false); setEditingItem(null) }}
        maxWidth="max-w-5xl"
        actions={
          <>
            <button onClick={() => { setIsDialogOpen(false); setEditingItem(null) }} className="btn btn-secondary">Cancel</button>
            <button onClick={handleSave} className="btn btn-primary">Save</button>
          </>
        }
      >
        {editingItem ? (
          /* ── Edit single record ── */
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="font-semibold text-sm text-gray-800">Order Information</h3>
              <input type="text" placeholder="Order Number" value={formData.order_number} onChange={e => setFormData({ ...formData, order_number: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              <input type="date" value={formData.order_date} onChange={e => setFormData({ ...formData, order_date: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <select value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value as SalesOrder['status'] })} className="w-full px-2 py-1 border rounded text-xs bg-white">
                  <option value="OPEN">OPEN</option><option value="CLOSED">CLOSED</option>
                </select>
              </div>
              <input type="text" placeholder="Customer Name" value={formData.customer_name} onChange={e => setFormData({ ...formData, customer_name: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <select value={formData.payment_type} onChange={e => {
                  const type = e.target.value as 'TOP' | 'CBD' | 'COD'
                  const days = type === 'TOP' ? formData.payment_days || 30 : 0
                  setFormData({ ...formData, payment_type: type, payment_days: days, payment_terms: type === 'TOP' ? `TOP (${days}d)` : type })
                }} className="w-full px-2 py-1 border rounded text-xs bg-white">
                  <option value="TOP">TOP</option><option value="CBD">CBD</option><option value="COD">COD</option>
                </select>
                {formData.payment_type === 'TOP' ? (
                  <input type="number" placeholder="Days" value={formData.payment_days || ''} onChange={e => { const d = parseInt(e.target.value) || 0; setFormData({ ...formData, payment_days: d, payment_terms: `TOP (${d}d)` }) }} className="w-full px-2 py-1 border rounded text-xs" />
                ) : (
                  <input type="text" value={formData.payment_type} readOnly className="w-full px-2 py-1 border rounded text-xs bg-gray-50" />
                )}
              </div>
              <textarea placeholder="Notes" value={formData.notes} onChange={e => setFormData({ ...formData, notes: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" rows={2} />
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold text-sm text-gray-800">Product & Stock</h3>
              <input type="text" placeholder="Product Code" value={formData.product_code} onChange={e => setFormData({ ...formData, product_code: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              <input type="text" placeholder="Product Name" value={formData.product_name} onChange={e => setFormData({ ...formData, product_name: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              <input type="text" placeholder="Pad Code" value={formData.pad_code} onChange={e => setFormData({ ...formData, pad_code: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" placeholder="Quantity" value={formData.quantity || ''} onChange={e => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
                <input type="text" placeholder="Unit" value={formData.unit} onChange={e => setFormData({ ...formData, unit: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
              <input type="number" placeholder="Remaining" value={formData.remaining || ''} onChange={e => setFormData({ ...formData, remaining: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
              <input type="number" placeholder="Price" value={formData.price} onChange={e => setFormData({ ...formData, price: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              <div className="bg-blue-50 border border-blue-200 p-2 rounded text-xs">Total: Rp {(parsePrice(formData.price) * formData.quantity).toLocaleString('id-ID')}</div>
            </div>
          </div>
        ) : (
          /* ── Add new — multi-product ── */
          <div className="space-y-3">
            {/* Header */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-gray-500">Order Number</label>
                <input type="text" value={soHeader.order_number} onChange={e => setSoHeader({ ...soHeader, order_number: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-gray-500">Order Date</label>
                <input type="date" value={soHeader.order_date} onChange={e => setSoHeader({ ...soHeader, order_date: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-gray-500">Status</label>
                <select value={soHeader.status} onChange={e => setSoHeader({ ...soHeader, status: e.target.value as SalesOrder['status'] })} className="w-full px-2 py-1 border rounded text-xs bg-white">
                  <option value="OPEN">OPEN</option><option value="CLOSED">CLOSED</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-gray-500">Customer Name</label>
                <SearchableSelect options={customerOptions} value={soHeader.customer_name} onChange={val => setSoHeader({ ...soHeader, customer_name: val })} placeholder="Select customer..." />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-gray-500">Payment</label>
                <div className="flex gap-1">
                  <select value={soHeader.payment_type} onChange={e => {
                    const type = e.target.value as 'TOP' | 'CBD' | 'COD'
                    const days = type === 'TOP' ? soHeader.payment_days : 0
                    setSoHeader({ ...soHeader, payment_type: type, payment_days: days, payment_terms: type === 'TOP' ? `TOP (${days}d)` : type })
                  }} className="px-2 py-1 border rounded text-xs bg-white w-20">
                    <option value="TOP">TOP</option><option value="CBD">CBD</option><option value="COD">COD</option>
                  </select>
                  {soHeader.payment_type === 'TOP' && (
                    <input type="number" placeholder="Days" value={soHeader.payment_days || ''} onChange={e => { const d = parseInt(e.target.value) || 0; setSoHeader({ ...soHeader, payment_days: d, payment_terms: `TOP (${d}d)` }) }} className="flex-1 px-2 py-1 border rounded text-xs" />
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-gray-500">Tax %</label>
                <input type="number" value={soHeader.tax_percent} onChange={e => setSoHeader({ ...soHeader, tax_percent: parseFloat(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
              </div>
            </div>
            <textarea placeholder="Notes" value={soHeader.notes} onChange={e => setSoHeader({ ...soHeader, notes: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" rows={1} />

            {/* Products table */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-gray-700">Products</span>
                <button onClick={() => setSoItems([...soItems, emptySOItem()])} className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">+ Add Product</button>
              </div>
              <div className="overflow-auto max-h-64 border rounded">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-gray-50">
                    <tr>
                      <th className="px-2 py-1 text-left w-8">#</th>
                      <th className="px-2 py-1 text-left">Product (Code / Name)</th>
                      <th className="px-2 py-1 text-left w-20">Pad Code</th>
                      <th className="px-2 py-1 text-right w-16">Qty</th>
                      <th className="px-2 py-1 text-right w-16">Remaining</th>
                      <th className="px-2 py-1 text-left w-14">Unit</th>
                      <th className="px-2 py-1 text-right w-24">Price</th>
                      <th className="px-2 py-1 text-right w-24">Total</th>
                      <th className="px-2 py-1 text-left w-28">Note</th>
                      <th className="px-2 py-1 w-6"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {soItems.map((item, idx) => (
                      <tr key={idx} className="border-t">
                        <td className="px-1 py-1 text-center text-gray-400 w-8">{idx + 1}</td>
                        <td className="px-1 py-1">
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => openPicker('so', idx)}
                              className="flex-shrink-0 px-2 py-1 bg-gray-100 border border-gray-300 rounded text-xs hover:bg-blue-50 hover:border-blue-400 whitespace-nowrap"
                              title="Pick from product list"
                            >
                              🔍
                            </button>
                            <div className="flex flex-col min-w-0 flex-1">
                              <input
                                type="text"
                                value={item.product_code}
                                onChange={e => { const items = [...soItems]; items[idx] = { ...items[idx], product_code: e.target.value }; setSoItems(items) }}
                                className="w-full border-0 bg-transparent text-xs font-medium text-blue-700 focus:outline-none focus:bg-blue-50 px-1 rounded"
                                placeholder="Code"
                              />
                              <input
                                type="text"
                                value={item.product_name}
                                onChange={e => { const items = [...soItems]; items[idx] = { ...items[idx], product_name: e.target.value }; setSoItems(items) }}
                                className="w-full border-0 bg-transparent text-xs text-gray-500 focus:outline-none focus:bg-blue-50 px-1 rounded"
                                placeholder="Name"
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-1 py-1">
                          <input type="text" value={item.pad_code} onChange={e => { const items = [...soItems]; items[idx] = { ...items[idx], pad_code: e.target.value }; setSoItems(items) }} className="w-full border-0 bg-transparent text-xs focus:outline-none focus:bg-blue-50 px-1" />
                        </td>
                        <td className="px-1 py-1">
                          <input type="number" value={item.quantity || ''} onChange={e => { const items = [...soItems]; items[idx] = { ...items[idx], quantity: parseInt(e.target.value) || 0 }; setSoItems(items) }} className="w-full border-0 bg-transparent text-xs text-right focus:outline-none focus:bg-blue-50 px-1" />
                        </td>
                        <td className="px-1 py-1">
                          <input type="number" value={item.remaining || ''} onChange={e => { const items = [...soItems]; items[idx] = { ...items[idx], remaining: parseInt(e.target.value) || 0 }; setSoItems(items) }} className="w-full border-0 bg-transparent text-xs text-right focus:outline-none focus:bg-blue-50 px-1" />
                        </td>
                        <td className="px-1 py-1">
                          <input type="text" value={item.unit} onChange={e => { const items = [...soItems]; items[idx] = { ...items[idx], unit: e.target.value }; setSoItems(items) }} className="w-full border-0 bg-transparent text-xs focus:outline-none focus:bg-blue-50 px-1" />
                        </td>
                        <td className="px-1 py-1">
                          <input type="number" value={item.price || ''} onChange={e => { const items = [...soItems]; items[idx] = { ...items[idx], price: parseFloat(e.target.value) || 0 }; setSoItems(items) }} className="w-full border-0 bg-transparent text-xs text-right focus:outline-none focus:bg-blue-50 px-1" />
                        </td>
                        <td className="px-1 py-1 text-right text-gray-600">{(item.quantity * item.price).toLocaleString('id-ID')}</td>
                        <td className="px-1 py-1">
                          <input type="text" value={(item as any).note || ''} onChange={e => { const items = [...soItems]; (items[idx] as any).note = e.target.value; setSoItems([...items]) }} className="w-full border-0 bg-transparent text-xs focus:outline-none focus:bg-blue-50 px-1" placeholder="Note" />
                        </td>
                        <td className="px-1 py-1">
                          {soItems.length > 1 && <button onClick={() => setSoItems(soItems.filter((_, i) => i !== idx))} className="text-red-500 hover:text-red-700">×</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t bg-gray-50">
                    {(() => {
                      const subtotal = soItems.reduce((s, it) => s + it.quantity * it.price, 0)
                      const tax = subtotal * soHeader.tax_percent / 100
                      const total = subtotal + tax
                      return (
                        <>
                          <tr><td colSpan={7} className="px-2 py-1 text-right text-xs">Subtotal:</td><td className="px-2 py-1 text-right text-xs">{subtotal.toLocaleString('id-ID')}</td><td></td></tr>
                          <tr><td colSpan={7} className="px-2 py-1 text-right text-xs">Tax ({soHeader.tax_percent}%):</td><td className="px-2 py-1 text-right text-xs">{tax.toLocaleString('id-ID')}</td><td></td></tr>
                          <tr className="font-semibold border-t"><td colSpan={7} className="px-2 py-1 text-right text-xs">Grand Total:</td><td className="px-2 py-1 text-right text-xs">{total.toLocaleString('id-ID')}</td><td></td></tr>
                        </>
                      )
                    })()}
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}
      </BaseDialog>

      {/* Import Dialog */}
      <BaseDialog
        isOpen={isImportDialogOpen}
        title="Import from Excel"
        onClose={() => setIsImportDialogOpen(false)}
        actions={
          <>
            <button onClick={handleDownloadTemplate} className="btn btn-secondary flex items-center gap-2">
              <FileDown size={18} /> Download Template
            </button>
            <button onClick={() => setIsImportDialogOpen(false)} className="btn btn-secondary">Cancel</button>
            <button
              onClick={() => {
                const fi = document.getElementById('so-import-file-input') as HTMLInputElement
                if (fi?.files?.[0]) handleImportExcel({ target: fi } as any)
                else setToast({ message: 'Please select a file first', type: 'error' })
              }}
              className="btn btn-primary"
              disabled={isImporting}
            >
              {isImporting ? 'Importing...' : 'Import'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Upload an Excel file (.xlsx) with columns: Order Number, Status, PPIC Status, Customer Name, Product Code, Product Name, Pad Code, Quantity, Remaining, Unit, Price, Payment Terms, Notes
          </p>
          <input id="so-import-file-input" type="file" accept=".xlsx,.xls" className="w-full px-3 py-2 border rounded-lg" />
        </div>
      </BaseDialog>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
      )}

      {/* Product Picker Dialog */}
      <BaseDialog
        isOpen={pickerOpen}
        title="Pick Product"
        onClose={() => { setPickerOpen(false); setPickerTarget(null) }}
        maxWidth="max-w-3xl"
        actions={<button onClick={() => { setPickerOpen(false); setPickerTarget(null) }} className="btn btn-secondary">Cancel</button>}
      >
        <div className="space-y-3">
          <input
            type="text"
            autoFocus
            placeholder="Search by code or name..."
            value={pickerSearch}
            onChange={e => setPickerSearch(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-blue-500"
          />
          <div className="overflow-auto max-h-96 border rounded-lg">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-gray-50 border-b">
                <tr>
                  <th className="px-3 py-2 text-left w-32">Code</th>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-left w-20">Unit</th>
                  <th className="px-3 py-2 text-right w-28">Price</th>
                  <th className="px-3 py-2 w-16"></th>
                </tr>
              </thead>
              <tbody>
                {filteredPickerProducts.slice(0, 200).map(p => (
                  <tr key={p.product_code} className="border-t hover:bg-blue-50 cursor-pointer" onClick={() => handlePickerSelect(p)}>
                    <td className="px-3 py-2 font-medium text-blue-700">{p.product_code}</td>
                    <td className="px-3 py-2 text-gray-800">{p.product_name}</td>
                    <td className="px-3 py-2 text-gray-500">{p.unit}</td>
                    <td className="px-3 py-2 text-right text-gray-700">Rp {p.price?.toLocaleString('id-ID')}</td>
                    <td className="px-3 py-2 text-center">
                      <button className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">Select</button>
                    </td>
                  </tr>
                ))}
                {filteredPickerProducts.length === 0 && (
                  <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-400">No products found</td></tr>
                )}
              </tbody>
            </table>
            {filteredPickerProducts.length > 200 && (
              <div className="px-3 py-2 text-xs text-gray-400 border-t">Showing 200 of {filteredPickerProducts.length} — type to filter</div>
            )}
          </div>
        </div>
      </BaseDialog>
    </div>
  )
}
