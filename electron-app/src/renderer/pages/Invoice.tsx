import { useState, useEffect, useRef } from 'react'
import { Invoice, InvoiceStatus, InvoiceItem, invoiceAPI } from '@/api/invoice'
import { deliveryNoteAPI, DeliveryNote } from '@/api/deliveryNote'
import { salesOrderAPI } from '@/api/salesOrder'
import { customerAPI, Customer } from '@/api/customer'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { MoreVertical, Download, Printer, Upload, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

const STATUS_COLORS: Record<InvoiceStatus, string> = {
  OPEN: 'bg-yellow-100 text-yellow-800',
  CLOSED: 'bg-green-100 text-green-800',
}

const emptyForm = (): Omit<Invoice, 'id' | 'created_at' | 'updated_at' | 'updated_by'> => ({
  invoice_no: '',
  invoice_date: new Date().toISOString().split('T')[0],
  due_date: null,
  status: 'OPEN',
  customer_name: '',
  customer_address: '',
  customer_npwp: '',
  order_number: '',
  sj_nos: [],
  payment_terms: 'TOP',
  top_days: 30,
  items: [],
  subtotal: 0,
  discount: 0,
  tax: 0,
  other_charges: 0,
  total: 0,
  paid_amount: 0,
  payments: [],
  paid_date: null,
  notes: '',
})

export const InvoicePage = () => {
  const [data, setData] = useState<Invoice[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<Invoice | null>(null)
  const [formData, setFormData] = useState(emptyForm())
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewHtml, setPreviewHtml] = useState('')
  const [previewTitle, setPreviewTitle] = useState('')
  const [printDialogOpen, setPrintDialogOpen] = useState(false)
  const [printTarget, setPrintTarget] = useState<Invoice | null>(null)
  const actionRef = useRef<HTMLDivElement>(null)

  // SO/DN lookup state
  const [soSearch, setSoSearch] = useState('')
  const [showSoDropdown, setShowSoDropdown] = useState(false)
  const [salesOrders, setSalesOrders] = useState<any[]>([])
  const [dnList, setDnList] = useState<DeliveryNote[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [showDnDropdown, setShowDnDropdown] = useState(false)
  const [dnSearch, setDnSearch] = useState('')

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
    salesOrderAPI.exportAll().then(r => setSalesOrders(r)).catch(() => {})
    deliveryNoteAPI.exportAll().then(r => setDnList(r)).catch(() => {})
    customerAPI.exportAll().then(r => setCustomers(r)).catch(() => {})  }, [])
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
        ? await invoiceAPI.search(searchQuery, currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
        : await invoiceAPI.getAll(currentPage, rowsPerPage, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      setData(result.data); setTotalItems(result.total)
    } catch (e: any) { setToast({ message: `Failed to load: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  const calcDueDate = (date: string, days: number): string => {
    if (!date || !days) return ''
    const d = new Date(date)
    d.setDate(d.getDate() + days)
    return d.toISOString().split('T')[0]
  }
  const PPN_RATE = 0.11
  const computeAll = (
    items: InvoiceItem[],
    discount: number,
    taxOverride: number | null, // null = auto 11%
    other: number
  ) => {
    const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0)
    const tax = taxOverride !== null ? taxOverride : Math.round(subtotal * PPN_RATE)
    const total = subtotal - discount + tax + other
    return { subtotal, tax, total }
  }

  const updateItems = (items: InvoiceItem[]) => {
    // Keep tax in sync at 11% — treat current tax as auto if it matches 11% of current subtotal
    const prevSubtotal = formData.subtotal
    const prevTax = formData.tax
    const isAutoTax = prevSubtotal === 0 || Math.abs(prevTax - Math.round(prevSubtotal * PPN_RATE)) <= 1
    const taxOverride = isAutoTax ? null : prevTax
    const { subtotal, tax, total } = computeAll(items, formData.discount, taxOverride, formData.other_charges)
    setFormData(f => ({ ...f, items, subtotal, tax, total }))
  }

  const updateAdjustment = (key: 'discount' | 'tax' | 'other_charges', val: number) => {
    // When user manually edits tax, lock it (don't auto-recompute)
    const next = { ...formData, [key]: val }
    const taxOverride = key === 'tax' ? val : null  // null = re-auto if not tax field
    // But if key !== 'tax', check if current tax is still auto
    const prevSubtotal = formData.subtotal
    const prevTax = formData.tax
    const isAutoTax = Math.abs(prevTax - Math.round(prevSubtotal * PPN_RATE)) <= 1
    const resolvedTaxOverride = key === 'tax' ? val : (isAutoTax ? null : prevTax)
    const { subtotal, tax, total } = computeAll(next.items, next.discount, resolvedTaxOverride, next.other_charges)
    setFormData({ ...next, subtotal, tax, total })
  }

  /** Lookup customer address + npwp by name */
  const fillCustomerInfo = (customerName: string) => {
    const found = customers.find(c => c.customer_name.toLowerCase() === customerName.toLowerCase())
    if (found) {
      setFormData(f => ({
        ...f,
        customer_address: f.customer_address || found.address || '',
        customer_npwp: f.customer_npwp || found.tax_id || '',
      }))
    }
  }

  /** Auto-fill items from a Delivery Note */
  const handleSelectDN = (dn: DeliveryNote) => {
    const dnItems: InvoiceItem[] = dn.dn_items && dn.dn_items.length > 0
      ? dn.dn_items.map(it => ({
          product_code: it.product_code,
          product_name: it.product_name,
          qty: it.qty,
          unit: it.unit,
          price: 0,
          total: 0,
          so_no: dn.order_number,
          sj_no: dn.sj_no,
          description: it.description || '',
        }))
      : [{
          product_code: dn.product_code,
          product_name: dn.product_name,
          qty: dn.qty,
          unit: dn.unit,
          price: 0,
          total: 0,
          so_no: dn.order_number,
          sj_no: dn.sj_no,
          description: '',
        }]

    const merged = [...formData.items]
    dnItems.forEach(ni => {
      const exists = merged.find(e => e.product_code === ni.product_code && e.sj_no === ni.sj_no)
      if (!exists) merged.push(ni)
    })

    const sj_nos = Array.from(new Set([...formData.sj_nos, dn.sj_no]))
    const order_number = formData.order_number || dn.order_number
    const customer_name = formData.customer_name || dn.customer

    const { subtotal, tax, total } = computeAll(merged, formData.discount, null, formData.other_charges)
    setFormData(f => ({ ...f, items: merged, sj_nos, order_number, customer_name, subtotal, tax, total }))
    setDnSearch(''); setShowDnDropdown(false)
    // lookup customer info after state update
    setTimeout(() => fillCustomerInfo(customer_name), 0)
  }

  /** Auto-fill from SO */
  const handleSelectSO = (so: any) => {
    const soItems: InvoiceItem[] = salesOrders
      .filter(s => s.order_number === so.order_number)
      .map(s => ({
        product_code: s.product_code || '',
        product_name: s.product_name || '',
        qty: s.quantity || 0,
        unit: s.unit || 'PCS',
        price: s.price || 0,
        total: (s.quantity || 0) * (s.price || 0),
        so_no: s.order_number,
        sj_no: '',
        description: '',
      }))

    const { subtotal, tax, total } = computeAll(soItems, formData.discount, null, formData.other_charges)
    setFormData(f => ({
      ...f,
      order_number: so.order_number,
      customer_name: so.customer_name || f.customer_name,
      items: soItems,
      subtotal,
      tax,
      total,
    }))
    setSoSearch(''); setShowSoDropdown(false)
    // lookup customer info after state update
    setTimeout(() => fillCustomerInfo(so.customer_name || ''), 0)
  }

  const handleOpenDialog = async (item?: Invoice) => {
    if (item) {
      setEditingItem(item); setFormData({ ...item })
    } else {
      setEditingItem(null)
      const invoice_no = await invoiceAPI.generateInvoiceNo()
      const base = emptyForm()
      setFormData({ ...base, invoice_no, due_date: calcDueDate(base.invoice_date, base.top_days) })
    }
    setSoSearch(''); setDnSearch('')
    setShowSoDropdown(false); setShowDnDropdown(false)
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    if (!formData.invoice_no || !formData.customer_name) {
      setToast({ message: 'Invoice No dan Customer wajib diisi', type: 'error' }); return
    }
    try {
      // Recompute totals before save
      const items = formData.items.map(i => ({ ...i, total: i.qty * i.price }))
      const { subtotal, tax, total } = computeAll(items, formData.discount, formData.tax, formData.other_charges)
      const payload = { ...formData, items, subtotal, total }

      if (editingItem) await invoiceAPI.update(editingItem.id, payload)
      else await invoiceAPI.create(payload)
      setIsDialogOpen(false); setEditingItem(null); loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this invoice?')) return
    try { await invoiceAPI.delete(id); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.size || !window.confirm(`Delete ${selectedIds.size} invoices?`)) return
    try { await invoiceAPI.bulkDelete(Array.from(selectedIds)); setSelectedIds(new Set()); loadData(); setToast({ message: 'Deleted', type: 'success' }) }
    catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null)
  const [paymentForm, setPaymentForm] = useState({ payment_date: new Date().toISOString().split('T')[0], amount: 0, method: 'Transfer', reference: '', notes: '' })
  const [paymentFile, setPaymentFile] = useState<File | null>(null)
  const [isUploadingPayment, setIsUploadingPayment] = useState(false)
  const [isImporting, setIsImporting] = useState(false)

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setIsImporting(true)
    setToast({ message: 'Importing...', type: 'info' })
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
        const valid = rows.filter(r => getF(r, 'Invoice No', 'invoice_no').toString().trim() !== '')
        let success = 0, failed = 0

        // Group rows by Invoice No — multiple rows = multiple items on same invoice
        const grouped = new Map<string, any[]>()
        for (const row of valid) {
          const key = getF(row, 'Invoice No', 'invoice_no').toString().trim()
          if (!grouped.has(key)) grouped.set(key, [])
          grouped.get(key)!.push(row)
        }

        const invoices = Array.from(grouped.entries()).map(([invoice_no, rowGroup]) => {
          // Header fields from first row
          const first = rowGroup[0]
          const subtotal = parseFloat(getF(first, 'Subtotal', 'subtotal') || 0)
          const discount = parseFloat(getF(first, 'Discount', 'discount') || 0)
          const tax = parseFloat(getF(first, 'Tax', 'tax') || subtotal * 0.11)
          const other_charges = parseFloat(getF(first, 'Other Charges', 'other_charges') || 0)
          const total = parseFloat(getF(first, 'Total', 'total') || (subtotal - discount + tax + other_charges))

          // Items from all rows in group
          const items = rowGroup
            .filter(row => getF(row, 'Product Code', 'product_code') || getF(row, 'Product Name', 'product_name'))
            .map(row => {
              const qty = parseFloat(getF(row, 'Qty', 'qty') || 0)
              const price = parseFloat(getF(row, 'Price', 'price') || 0)
              return {
                product_code: getF(row, 'Product Code', 'product_code') || '',
                product_name: getF(row, 'Product Name', 'product_name') || '',
                qty,
                unit: getF(row, 'Unit', 'unit') || 'PCS',
                price,
                total: qty * price,
                so_no: getF(row, 'Order No', 'order_number') || '',
                sj_no: getF(row, 'SJ No', 'sj_no') || '',
                description: getF(row, 'Description', 'description') || '',
              }
            })

          // Recompute subtotal from items if not provided in Excel
          const computedSubtotal = items.reduce((s, i) => s + i.total, 0)
          const finalSubtotal = subtotal || computedSubtotal
          const finalTax = parseFloat(getF(first, 'Tax', 'tax') || 0) || Math.round(finalSubtotal * 0.11)
          const finalTotal = parseFloat(getF(first, 'Total', 'total') || 0) || (finalSubtotal - discount + finalTax + other_charges)

          return {
            invoice_no,
            invoice_date: parseDate(getF(first, 'Date', 'invoice_date')),
            due_date: parseDate(getF(first, 'Due Date', 'due_date')) || null,
            status: (getF(first, 'Status', 'status') || 'OPEN').toString().toUpperCase() === 'CLOSED' ? 'CLOSED' as const : 'OPEN' as const,
            customer_name: getF(first, 'Customer', 'customer_name') || '',
            customer_address: getF(first, 'Customer Address', 'customer_address') || '',
            customer_npwp: getF(first, 'NPWP', 'customer_npwp') || '',
            order_number: getF(first, 'Order No', 'order_number') || '',
            sj_nos: getF(first, 'SJ Nos', 'sj_nos') ? getF(first, 'SJ Nos', 'sj_nos').toString().split(',').map((s: string) => s.trim()).filter(Boolean) : [],
            payment_terms: getF(first, 'Payment Terms', 'payment_terms') || 'TOP',
            top_days: parseInt(getF(first, 'TOP Days', 'top_days') || 30),
            items,
            subtotal: finalSubtotal,
            discount,
            tax: finalTax,
            other_charges,
            total: finalTotal,
            paid_amount: parseFloat(getF(first, 'Paid Amount', 'paid_amount') || 0),
            payments: [],
            paid_date: parseDate(getF(first, 'Paid Date', 'paid_date')) || null,
            notes: getF(first, 'Notes', 'notes') || '',
          }
        })

        for (let i = 0; i < invoices.length; i += 10) {
          const results = await Promise.allSettled(invoices.slice(i, i + 10).map(inv => invoiceAPI.create(inv)))
          results.forEach(r => r.status === 'fulfilled' ? success++ : failed++)
          setToast({ message: `Imported ${success}/${invoices.length}...`, type: 'info' })
          if (i + 10 < invoices.length) await new Promise(r => setTimeout(r, 100))
        }
        setIsImporting(false); loadData()
        setToast({ message: failed > 0 ? `Imported ${success}, ${failed} failed` : `Imported ${success} records`, type: failed > 0 ? 'error' : 'success' })
        e.target.value = ''
      } catch (err: any) { setIsImporting(false); setToast({ message: `Import failed: ${err.message}`, type: 'error' }) }
    }
    reader.readAsArrayBuffer(file)
  }

  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      {
        'Invoice No': '001/INV/TLJ/IV/26', 'Date': '2026-04-01', 'Due Date': '2026-05-01',
        'Status': 'OPEN', 'Customer': 'PT. CONTOH', 'Customer Address': 'Jl. Contoh No. 1',
        'NPWP': '01.234.567.8-901.000', 'Order No': 'SO-001', 'SJ Nos': 'SJ-001, SJ-002',
        'Payment Terms': 'TOP', 'TOP Days': 30,
        'Product Code': 'PRD-001', 'Product Name': 'Produk A', 'Qty': 100, 'Unit': 'PCS', 'Price': 50000, 'SJ No': 'SJ-001', 'Description': '',
        'Subtotal': 5500000, 'Discount': 0, 'Tax': 605000, 'Other Charges': 0, 'Total': 6105000,
        'Paid Amount': 0, 'Paid Date': '', 'Notes': 'Catatan invoice',
      },
      {
        // Same Invoice No = same invoice, different product line
        'Invoice No': '001/INV/TLJ/IV/26', 'Date': '', 'Due Date': '',
        'Status': '', 'Customer': '', 'Customer Address': '',
        'NPWP': '', 'Order No': '', 'SJ Nos': '',
        'Payment Terms': '', 'TOP Days': '',
        'Product Code': 'PRD-002', 'Product Name': 'Produk B', 'Qty': 50, 'Unit': 'PCS', 'Price': 10000, 'SJ No': 'SJ-002', 'Description': '',
        'Subtotal': '', 'Discount': '', 'Tax': '', 'Other Charges': '', 'Total': '',
        'Paid Amount': '', 'Paid Date': '', 'Notes': '',
      },
      {
        'Invoice No': '002/INV/TLJ/IV/26', 'Date': '2026-04-05', 'Due Date': '2026-05-05',
        'Status': 'CLOSED', 'Customer': 'PT. LAIN', 'Customer Address': 'Jl. Lain No. 2',
        'NPWP': '', 'Order No': 'SO-002', 'SJ Nos': 'SJ-003',
        'Payment Terms': 'CBD', 'TOP Days': 0,
        'Product Code': 'PRD-003', 'Product Name': 'Produk C', 'Qty': 200, 'Unit': 'KG', 'Price': 25000, 'SJ No': 'SJ-003', 'Description': '',
        'Subtotal': 5000000, 'Discount': 0, 'Tax': 550000, 'Other Charges': 0, 'Total': 5550000,
        'Paid Amount': 5550000, 'Paid Date': '2026-04-10', 'Notes': '',
      },
    ])
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Template')
    XLSX.writeFile(wb, 'invoice_import_template.xlsx')
  }

  const handleOpenPayment = (inv: Invoice) => {
    setPaymentTarget(inv)
    const remaining = inv.total - (inv.paid_amount || 0)
    setPaymentForm({ payment_date: new Date().toISOString().split('T')[0], amount: remaining, method: 'Transfer', reference: '', notes: '' })
    setPaymentFile(null)
    setPaymentDialogOpen(true)
    setOpenActionId(null)
  }

  const handleRecordPayment = async () => {
    if (!paymentTarget || paymentForm.amount <= 0) {
      setToast({ message: 'Amount harus lebih dari 0', type: 'error' }); return
    }
    setIsUploadingPayment(true)
    try {
      let proof_url = ''; let proof_name = ''
      if (paymentFile) {
        const uploaded = await invoiceAPI.uploadPaymentProof(paymentTarget.invoice_no, paymentFile)
        proof_url = uploaded.url; proof_name = uploaded.name
      }
      await invoiceAPI.recordPayment(paymentTarget, { ...paymentForm, proof_url, proof_name })
      setPaymentDialogOpen(false); setPaymentTarget(null); setPaymentFile(null)
      loadData()
      setToast({ message: 'Payment recorded', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsUploadingPayment(false) }
  }

  const handleStatusChange = async (id: string, status: InvoiceStatus) => {
    try {
      await invoiceAPI.update(id, { status })
      loadData(); setOpenActionId(null)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
  }

  const handlePrint = (inv: Invoice) => {
    setPrintTarget(inv)
    setPrintDialogOpen(true)
  }

  const handleGenerateInvoicePrint = async (inv: Invoice, templateType: string, pageSize: 'a4' | '6ply') => {
    setPrintDialogOpen(false)
    try {
      const toBase64 = async (url: string) => {
        try { const res = await fetch(url); const blob = await res.blob(); return new Promise<string>(resolve => { const r = new FileReader(); r.onloadend = () => resolve(r.result as string); r.onerror = () => resolve(''); r.readAsDataURL(blob) }) }
        catch { return '' }
      }
      const logo = await toBase64('/tljp.png')
      const params = {
        logo,
        company: { companyName: 'PT. TRIMA LAKSANA JAYA PRATAMA', address: 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi' },
        inv: {
          invNo: inv.invoice_no,
          createdAt: inv.invoice_date,
          customer: inv.customer_name,
          soNo: inv.order_number,
          notes: inv.notes,
          bom: {
            subtotal: inv.subtotal,
            total: inv.total,
            tax: inv.tax,
            discount: inv.discount,
            biayaLain: inv.other_charges,
            topDays: inv.top_days,
            tanggalJt: inv.due_date,
          },
          lines: inv.items.map(it => ({
            itemSku: it.product_code,
            qty: it.qty,
            unit: it.unit,
            price: it.price,
            soNo: it.so_no || inv.order_number,
          })),
        },
        customerAddress: inv.customer_address,
        customerNpwp: inv.customer_npwp,
        soSpecNote: inv.notes,
        productMap: Object.fromEntries(inv.items.map(it => [it.product_code, it.product_name])),
        productCodeMap: Object.fromEntries(inv.items.map(it => [it.product_code, it.product_code])),
        templateType,
      }
      let html: string
      if (pageSize === 'a4') {
        const { generateInvoiceHtmlA4 } = await import('@/pdf/invoice-pdf-template')
        html = generateInvoiceHtmlA4(params)
      } else {
        const { generateInvoiceHtml } = await import('@/pdf/invoice-pdf-template')
        html = generateInvoiceHtml(params)
      }
      setPreviewHtml(html)
      setPreviewTitle(`Invoice — ${inv.invoice_no}`)
      setPreviewOpen(true)
    } catch (e: any) { setToast({ message: `Print failed: ${e.message}`, type: 'error' }) }
  }

  const handleExport = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const { from, to } = getDateRange()
      const all = await invoiceAPI.exportAll(searchQuery.trim() || undefined, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      const ws = XLSX.utils.json_to_sheet(all.map((inv, i) => ({
        'NO': i + 1, 'Invoice No': inv.invoice_no, 'Date': inv.invoice_date,
        'Due Date': inv.due_date || '', 'Status': inv.status,
        'Customer': inv.customer_name, 'Order No': inv.order_number,
        'SJ Nos': inv.sj_nos.join(', '), 'Items': inv.items.length,
        'Subtotal': inv.subtotal, 'Discount': inv.discount,
        'Tax': inv.tax, 'Total': inv.total,
        'Paid Date': inv.paid_date || '', 'Notes': inv.notes,
      })))
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Invoice')
      XLSX.writeFile(wb, `invoice_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${all.length} records`, type: 'success' })
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
  }

  const fmt = (d: string | null) => d ? new Date(d).toLocaleDateString('id-ID') : '-'
  const fmtRp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

  // Filtered DN for dropdown (by customer if set)
  const filteredDN = dnList.filter(d =>
    (!formData.customer_name || d.customer === formData.customer_name) &&
    (!dnSearch || d.sj_no.toLowerCase().includes(dnSearch.toLowerCase()) || d.order_number.toLowerCase().includes(dnSearch.toLowerCase()))
  ).slice(0, 20)

  const filteredSO = salesOrders.filter(so =>
    !soSearch || so.order_number?.toLowerCase().includes(soSearch.toLowerCase()) || so.customer_name?.toLowerCase().includes(soSearch.toLowerCase())
  ).slice(0, 15)

  return (
    <TableLayout
      title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex-1 min-w-0">
            <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search Invoice No, Customer, Order No..." />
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
              <th className="w-36">INVOICE NO</th>
              <th className="w-20">DATE</th>
              <th className="w-20">DUE DATE</th>
              <th className="w-40">CUSTOMER</th>
              <th className="w-28">ORDER NO</th>
              <th className="w-12">ITEMS</th>
              <th className="w-24">SUBTOTAL</th>
              <th className="w-24">TOTAL</th>
              <th className="w-16">STATUS</th>
              <th className="w-20">PAID DATE</th>
              <th className="w-14">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((inv, index) => (
              <tr key={inv.id}>
                <td className="w-8"><input type="checkbox" checked={selectedIds.has(inv.id)} onChange={e => { const s = new Set(selectedIds); e.target.checked ? s.add(inv.id) : s.delete(inv.id); setSelectedIds(s) }} className="cursor-pointer" /></td>
                <td className="w-7 text-xs">{startIndex + index + 1}</td>
                <td className="w-36 truncate text-xs font-medium text-blue-700" title={inv.invoice_no}>{inv.invoice_no}</td>
                <td className="w-20 text-xs">{fmt(inv.invoice_date)}</td>
                <td className="w-20 text-xs">{fmt(inv.due_date)}</td>
                <td className="w-40 truncate text-xs font-medium" title={inv.customer_name}>{inv.customer_name}</td>
                <td className="w-28 truncate text-xs" title={inv.order_number}>{inv.order_number || '-'}</td>
                <td className="w-12 text-center text-xs">{inv.items?.length || 0}</td>
                <td className="w-24 text-right text-xs">{fmtRp(inv.subtotal)}</td>
                <td className="w-24 text-right text-xs font-semibold">{fmtRp(inv.total)}</td>
                <td className="w-16"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[inv.status]}`}>{inv.status}</span></td>
                <td className="w-20 text-xs">{fmt(inv.paid_date)}</td>                <td className="w-14">
                  <div className="relative" ref={openActionId === inv.id ? actionRef : null}>
                    <button onClick={() => setOpenActionId(openActionId === inv.id ? null : inv.id)} className="p-1 rounded hover:bg-gray-100 border border-gray-300"><MoreVertical size={14} /></button>
                    {openActionId === inv.id && (
                      <div className="absolute right-0 top-7 z-50 bg-white border border-gray-200 rounded-lg shadow-lg min-w-[140px]">
                        <button onClick={() => { handleOpenDialog(inv); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50">Edit</button>
                        <button onClick={() => { handlePrint(inv); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-purple-50 text-purple-700">🖨️ Print</button>
                        <button onClick={() => handleOpenPayment(inv)} className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 text-green-700">💰 Record Payment</button>
                        {inv.status === 'OPEN' && <button onClick={() => handleStatusChange(inv.id, 'CLOSED')} className="w-full text-left px-3 py-2 text-xs hover:bg-green-50 text-green-700">✓ Mark Closed</button>}
                        {inv.status === 'CLOSED' && <button onClick={() => handleStatusChange(inv.id, 'OPEN')} className="w-full text-left px-3 py-2 text-xs hover:bg-yellow-50 text-yellow-700">↩ Reopen</button>}
                        {(() => {
                          const linkedDNs = dnList.filter(d => inv.sj_nos.includes(d.sj_no))
                          const signedDNs = linkedDNs.filter(d => d.signed_file_url)
                          const allSigned = linkedDNs.length > 0 && linkedDNs.every(d => d.signed_doc)
                          return <>
                            {allSigned && <div className="px-3 py-2 text-xs text-green-700 flex items-center gap-1 border-t">✅ SJ Signed</div>}
                            {signedDNs.map(d => (
                              <a key={d.id} href={d.signed_file_url} target="_blank" rel="noreferrer"
                                onClick={() => setOpenActionId(null)}
                                className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 text-blue-700 flex items-center gap-1 block border-t">
                                👁️ View SJ {d.sj_no}
                              </a>
                            ))}
                          </>
                        })()}
                        <button onClick={() => { handleDelete(inv.id); setOpenActionId(null) }} className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-red-600">Delete</button>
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
        {data.length === 0 && !isLoading && <div className="text-center py-8 text-gray-500">No invoices found</div>}
      </div>

      {/* Add / Edit Dialog */}
      <BaseDialog isOpen={isDialogOpen} title={editingItem ? `Edit Invoice — ${editingItem.invoice_no}` : 'Add Invoice'}
        onClose={() => { setIsDialogOpen(false); setEditingItem(null) }} maxWidth="max-w-6xl"
        actions={<><button onClick={() => { setIsDialogOpen(false); setEditingItem(null) }} className="btn btn-secondary">Cancel</button><button onClick={handleSave} className="btn btn-primary">Save</button></>}
      >
        <div className="flex gap-4">
          {/* Left: Invoice header */}
          <div className="space-y-2 w-52 flex-shrink-0">
            <h3 className="font-semibold text-sm text-gray-700">Invoice Info</h3>
            <div><label className="text-xs text-gray-500">Invoice No</label>
              <input type="text" value={formData.invoice_no} onChange={e => setFormData(f => ({ ...f, invoice_no: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Invoice Date</label>
              <input type="date" value={formData.invoice_date} onChange={e => setFormData(f => ({ ...f, invoice_date: e.target.value, due_date: calcDueDate(e.target.value, f.top_days) }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Due Date (auto)</label>
              <input type="date" value={formData.due_date || ''} onChange={e => setFormData(f => ({ ...f, due_date: e.target.value || null }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Status</label>
              <select value={formData.status} onChange={e => setFormData(f => ({ ...f, status: e.target.value as InvoiceStatus }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                <option value="OPEN">OPEN</option><option value="CLOSED">CLOSED</option>
              </select></div>
            <div><label className="text-xs text-gray-500">Customer</label>
              <input type="text" value={formData.customer_name} onChange={e => setFormData(f => ({ ...f, customer_name: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="Customer name..." /></div>
            <div><label className="text-xs text-gray-500">Customer Address</label>
              <textarea value={formData.customer_address} onChange={e => setFormData(f => ({ ...f, customer_address: e.target.value }))} rows={2} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">NPWP</label>
              <input type="text" value={formData.customer_npwp} onChange={e => setFormData(f => ({ ...f, customer_npwp: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
            <div><label className="text-xs text-gray-500">Payment Terms</label>
              <div className="flex gap-1">
                <select value={formData.payment_terms} onChange={e => setFormData(f => ({ ...f, payment_terms: e.target.value }))} className="flex-1 px-2 py-1 border rounded text-xs bg-white">
                  <option value="TOP">TOP</option><option value="CBD">CBD</option><option value="COD">COD</option>
                </select>
                <input type="number" value={formData.top_days} onChange={e => { const days = parseInt(e.target.value) || 0; setFormData(f => ({ ...f, top_days: days, due_date: calcDueDate(f.invoice_date, days) })) }} className="w-14 px-2 py-1 border rounded text-xs" placeholder="days" />
              </div></div>
            <div><label className="text-xs text-gray-500">Notes</label>
              <textarea value={formData.notes} onChange={e => setFormData(f => ({ ...f, notes: e.target.value }))} rows={2} className="w-full px-2 py-1 border rounded text-xs" /></div>

            {/* Totals summary */}
            <div className="bg-gray-50 border rounded p-2 space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span>{fmtRp(formData.subtotal)}</span></div>
              <div className="flex justify-between items-center"><span className="text-gray-500">Discount</span>
                <input type="number" value={formData.discount || ''} onChange={e => updateAdjustment('discount', parseFloat(e.target.value) || 0)} className="w-24 px-1 py-0.5 border rounded text-xs text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></div>
              <div className="flex justify-between items-center"><span className="text-gray-500">Tax PPN (11%)</span>
                <input type="number" value={formData.tax || ''} onChange={e => updateAdjustment('tax', parseFloat(e.target.value) || 0)} className="w-24 px-1 py-0.5 border rounded text-xs text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></div>
              <div className="flex justify-between items-center"><span className="text-gray-500">Other</span>
                <input type="number" value={formData.other_charges || ''} onChange={e => updateAdjustment('other_charges', parseFloat(e.target.value) || 0)} className="w-24 px-1 py-0.5 border rounded text-xs text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></div>
              <div className="flex justify-between font-semibold border-t pt-1"><span>Total</span><span className="text-blue-700">{fmtRp(formData.total)}</span></div>
            </div>
          </div>

          {/* Right: Items */}
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            {/* Link from SO / DN */}
            <div className="flex gap-2 flex-shrink-0">
              {/* SO picker */}
              <div className="relative flex-1">
                <label className="text-xs text-gray-500 block mb-1">Load from Sales Order</label>
                <input type="text" placeholder="Search SO number or customer..."
                  value={showSoDropdown ? soSearch : formData.order_number}
                  onFocus={() => { setSoSearch(''); setShowSoDropdown(true) }}
                  onChange={e => { setSoSearch(e.target.value); setShowSoDropdown(true) }}
                  onBlur={() => setTimeout(() => setShowSoDropdown(false), 150)}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs" />
                {showSoDropdown && (
                  <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-40 overflow-y-auto">
                    {filteredSO.map(so => (
                      <button key={so.id} onMouseDown={() => handleSelectSO(so)} className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b last:border-0">
                        <div className="font-medium">{so.order_number} <span className="text-gray-400">— {so.customer_name}</span></div>
                        <div className="text-gray-400">{so.product_code} · Rp {(so.price || 0).toLocaleString('id-ID')}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {/* DN picker */}
              <div className="relative flex-1">
                <label className="text-xs text-gray-500 block mb-1">Add from Delivery Note</label>
                <input type="text" placeholder="Search SJ No or order number..."
                  value={showDnDropdown ? dnSearch : ''}
                  onFocus={() => { setDnSearch(''); setShowDnDropdown(true) }}
                  onChange={e => { setDnSearch(e.target.value); setShowDnDropdown(true) }}
                  onBlur={() => setTimeout(() => setShowDnDropdown(false), 150)}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs" />
                {showDnDropdown && (
                  <div className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-40 overflow-y-auto">
                    {filteredDN.map(dn => (
                      <button key={dn.id} onMouseDown={() => handleSelectDN(dn)} className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b last:border-0">
                        <div className="font-medium">{dn.sj_no} <span className="text-gray-400">— {dn.customer}</span></div>
                        <div className="text-gray-400">{dn.order_number} · {new Date(dn.delivery_date).toLocaleDateString('id-ID')}</div>
                      </button>
                    ))}
                    {filteredDN.length === 0 && <div className="px-3 py-2 text-xs text-gray-400">No delivery notes found</div>}
                  </div>
                )}
              </div>
            </div>

            {/* SJ Nos tags */}
            {formData.sj_nos.length > 0 && (
              <div className="flex flex-wrap gap-1 flex-shrink-0">
                {formData.sj_nos.map(sj => (
                  <span key={sj} className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs">
                    {sj}
                    <button type="button" onClick={() => setFormData(f => ({ ...f, sj_nos: f.sj_nos.filter(s => s !== sj) }))} className="hover:text-red-600 font-bold">×</button>
                  </span>
                ))}
              </div>
            )}

            {/* Items table */}
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-gray-700">Items <span className="text-gray-400 font-normal text-xs">({formData.items.length})</span></h3>
              <button type="button" onClick={() => updateItems([...formData.items, { product_code: '', product_name: '', qty: 0, unit: 'PCS', price: 0, total: 0, so_no: '', sj_no: '', description: '' }])}
                className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">+ Add Item</button>
            </div>
            <div className="overflow-y-auto flex-1" style={{ maxHeight: '380px' }}>
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-gray-100 z-10">
                  <tr>
                    <th className="border px-1 py-1 text-left w-20">Code</th>
                    <th className="border px-1 py-1 text-left">Product Name</th>
                    <th className="border px-1 py-1 text-center w-14">Qty</th>
                    <th className="border px-1 py-1 text-center w-10">Unit</th>
                    <th className="border px-1 py-1 text-right w-24">Price (Rp)</th>
                    <th className="border px-1 py-1 text-right w-24">Total (Rp)</th>
                    <th className="border px-1 py-1 text-left w-20">SO No</th>
                    <th className="border px-1 py-1 text-left w-20">SJ No</th>
                    <th className="border px-1 py-1 w-6"></th>
                  </tr>
                </thead>
                <tbody>
                  {formData.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="border px-1 py-0.5"><input type="text" value={item.product_code} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], product_code: e.target.value }; updateItems(items) }} className="w-full border-0 outline-none text-xs" /></td>
                      <td className="border px-1 py-0.5"><input type="text" value={item.product_name} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], product_name: e.target.value }; updateItems(items) }} className="w-full border-0 outline-none text-xs" /></td>
                      <td className="border px-1 py-0.5"><input type="number" value={item.qty || ''} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], qty: parseFloat(e.target.value) || 0 }; updateItems(items) }} className="w-full border-0 outline-none text-xs text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></td>
                      <td className="border px-1 py-0.5"><input type="text" value={item.unit} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], unit: e.target.value }; updateItems(items) }} className="w-full border-0 outline-none text-xs text-center" /></td>
                      <td className="border px-1 py-0.5"><input type="number" value={item.price || ''} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], price: parseFloat(e.target.value) || 0 }; updateItems(items) }} className="w-full border-0 outline-none text-xs text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></td>
                      <td className="border px-1 py-0.5 text-right text-xs text-gray-600">{(item.qty * item.price).toLocaleString('id-ID')}</td>
                      <td className="border px-1 py-0.5"><input type="text" value={item.so_no || ''} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], so_no: e.target.value }; updateItems(items) }} className="w-full border-0 outline-none text-xs" /></td>
                      <td className="border px-1 py-0.5"><input type="text" value={item.sj_no || ''} onChange={e => { const items = [...formData.items]; items[idx] = { ...items[idx], sj_no: e.target.value }; updateItems(items) }} className="w-full border-0 outline-none text-xs" /></td>
                      <td className="border px-1 py-0.5 text-center"><button type="button" onClick={() => updateItems(formData.items.filter((_, i) => i !== idx))} className="text-red-500 hover:text-red-700 font-bold text-xs">✕</button></td>
                    </tr>
                  ))}
                  {formData.items.length === 0 && (
                    <tr><td colSpan={9} className="border px-2 py-6 text-center text-gray-400">Load from SO/DN or click "+ Add Item"</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </BaseDialog>

      {/* Record Payment Dialog */}
      {paymentTarget && (
        <BaseDialog isOpen={paymentDialogOpen} title={`Record Payment — ${paymentTarget.invoice_no}`}
          onClose={() => { setPaymentDialogOpen(false); setPaymentTarget(null) }} maxWidth="max-w-2xl"
          actions={<>
            <button onClick={() => { setPaymentDialogOpen(false); setPaymentTarget(null) }} className="btn btn-secondary">Cancel</button>
            <button onClick={handleRecordPayment} disabled={isUploadingPayment} className="btn btn-primary">{isUploadingPayment ? 'Saving...' : 'Record Payment'}</button>
          </>}
        >
          <div className="space-y-3">
            {/* Payment summary */}
            <div className="bg-gray-50 rounded-lg p-3 grid grid-cols-3 gap-3 text-xs">
              <div><span className="text-gray-500 block">Invoice Total</span><span className="font-semibold">{fmtRp(paymentTarget.total)}</span></div>
              <div><span className="text-gray-500 block">Paid So Far</span><span className="font-semibold text-green-700">{fmtRp(paymentTarget.paid_amount || 0)}</span></div>
              <div><span className="text-gray-500 block">Remaining</span><span className="font-semibold text-orange-600">{fmtRp(paymentTarget.total - (paymentTarget.paid_amount || 0))}</span></div>
            </div>

            {/* Payment history */}
            {(paymentTarget.payments || []).length > 0 && (
              <div>
                <div className="text-xs font-semibold text-gray-600 mb-1">Payment History</div>
                <div className="border rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-100">
                      <tr>
                        <th className="px-2 py-1 text-left">Date</th>
                        <th className="px-2 py-1 text-left">Method</th>
                        <th className="px-2 py-1 text-left">Reference</th>
                        <th className="px-2 py-1 text-right">Amount</th>
                        <th className="px-2 py-1 text-left">Proof</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paymentTarget.payments.map((p, i) => (
                        <tr key={p.id} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                          <td className="px-2 py-1">{new Date(p.payment_date).toLocaleDateString('id-ID')}</td>
                          <td className="px-2 py-1">{p.method}</td>
                          <td className="px-2 py-1 truncate max-w-[100px]" title={p.reference}>{p.reference || '-'}</td>
                          <td className="px-2 py-1 text-right font-medium text-green-700">{fmtRp(p.amount)}</td>
                          <td className="px-2 py-1">
                            {p.proof_url
                              ? <a href={p.proof_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline truncate block max-w-[80px]" title={p.proof_name}>📎 {p.proof_name || 'View'}</a>
                              : <span className="text-gray-400">-</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* New payment form */}
            <div className="border-t pt-3">
              <div className="text-xs font-semibold text-gray-600 mb-2">New Payment</div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-gray-500">Payment Date</label>
                  <input type="date" value={paymentForm.payment_date} onChange={e => setPaymentForm(f => ({ ...f, payment_date: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
                <div><label className="text-xs text-gray-500">Amount (Rp)</label>
                  <input type="number" value={paymentForm.amount || ''} onChange={e => setPaymentForm(f => ({ ...f, amount: parseFloat(e.target.value) || 0 }))} className="w-full px-2 py-1 border rounded text-xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></div>
                <div><label className="text-xs text-gray-500">Payment Method</label>
                  <select value={paymentForm.method} onChange={e => setPaymentForm(f => ({ ...f, method: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                    <option>Transfer</option><option>Cash</option><option>Giro</option><option>Cek</option><option>QRIS</option><option>Lainnya</option>
                  </select></div>
                <div><label className="text-xs text-gray-500">Reference / No. Bukti</label>
                  <input type="text" value={paymentForm.reference} onChange={e => setPaymentForm(f => ({ ...f, reference: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" placeholder="No. transfer, cek, dll..." /></div>
                <div className="col-span-2"><label className="text-xs text-gray-500">Notes</label>
                  <input type="text" value={paymentForm.notes} onChange={e => setPaymentForm(f => ({ ...f, notes: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
                <div className="col-span-2">
                  <label className="text-xs text-gray-500 block mb-1">Bukti Pembayaran (opsional — semua format didukung)</label>
                  <input type="file" accept="*/*" onChange={e => setPaymentFile(e.target.files?.[0] || null)}
                    className="w-full text-xs file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer" />
                  {paymentFile && <div className="mt-1 text-xs text-gray-500">📎 {paymentFile.name} ({(paymentFile.size / 1024).toFixed(1)} KB)</div>}
                </div>
              </div>
            </div>
          </div>
        </BaseDialog>
      )}

      {/* Print Template Dialog */}
      {printTarget && (
        <BaseDialog isOpen={printDialogOpen} title="Pilih Template & Ukuran Kertas" onClose={() => setPrintDialogOpen(false)} maxWidth="max-w-lg"
          actions={<button onClick={() => setPrintDialogOpen(false)} className="btn btn-secondary">Cancel</button>}
        >
          <div className="space-y-4 py-2">
            {[
              { key: 'template1', label: '📄 Template 1', desc: 'Layout klasik — kolom kiri info, kanan company' },
              { key: 'template2', label: '📄 Template 2', desc: 'Layout modern dengan terbilang' },
              { key: 'template3', label: '📄 Template 3', desc: 'Layout alternatif' },
              { key: 'template4', label: '📄 Template 4', desc: 'Template 2 + terbilang di dalam tabel' },
            ].map(t => (
              <div key={t.key} className="border border-gray-200 rounded-lg p-3">
                <div className="font-semibold text-sm mb-1">{t.label}</div>
                <div className="text-xs text-gray-500 mb-2">{t.desc}</div>
                <div className="flex gap-2">
                  <button onClick={() => handleGenerateInvoicePrint(printTarget, t.key, 'a4')}
                    className="flex-1 px-3 py-2 border-2 border-blue-300 rounded-lg hover:border-blue-500 hover:bg-blue-50 text-xs font-medium text-blue-700 transition-all">
                    🗒️ A4
                  </button>
                  <button onClick={() => handleGenerateInvoicePrint(printTarget, t.key, '6ply')}
                    className="flex-1 px-3 py-2 border-2 border-purple-300 rounded-lg hover:border-purple-500 hover:bg-purple-50 text-xs font-medium text-purple-700 transition-all">
                    🖨️ 6-Ply (9.5" × 11")
                  </button>
                </div>
              </div>
            ))}
          </div>
        </BaseDialog>
      )}

      {/* Print Preview */}
      {previewOpen && (
        <div className="fixed inset-0 z-[9999] bg-black bg-opacity-60 flex flex-col">
          <div className="flex items-center justify-between bg-gray-900 text-white px-6 py-3 flex-shrink-0">
            <span className="font-semibold text-sm">{previewTitle}</span>
            <div className="flex items-center gap-3">
              <button onClick={() => { const iframe = document.getElementById('inv-preview-iframe') as HTMLIFrameElement; iframe?.contentWindow?.print() }} className="px-4 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 flex items-center gap-2"><Printer size={14} /> Print</button>
              <button onClick={() => { setPreviewOpen(false); setPreviewHtml('') }} className="px-4 py-1.5 bg-gray-600 text-white rounded text-sm hover:bg-gray-500">✕ Close</button>
            </div>
          </div>
          <div className="flex-1 overflow-auto bg-gray-700 flex justify-center py-4">
            <iframe id="inv-preview-iframe" srcDoc={previewHtml} className="bg-white shadow-2xl" style={{ width: '9.5in', height: '11in', border: 'none' }} title="Invoice Preview" />
          </div>
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
  )
}
