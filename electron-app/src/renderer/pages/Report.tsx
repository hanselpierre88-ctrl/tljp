import { useState } from 'react'
import { salesOrderAPI } from '@/api/salesOrder'
import { purchaseOrderAPI } from '@/api/purchaseOrder'
import { customerAPI } from '@/api/customer'
import { supplierAPI } from '@/api/supplier'
import { materialAPI } from '@/api/material'
import { inventoryAPI } from '@/api/inventory'
import { invoiceAPI } from '@/api/invoice'
import { supplierPaymentAPI } from '@/api/supplierPayment'
import { expensesAPI } from '@/api/expenses'
import { deliveryNoteAPI } from '@/api/deliveryNote'
import { returnAPI } from '@/api/return'
import { workOrderAPI } from '@/api/workOrder'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download } from 'lucide-react'
import * as XLSX from 'xlsx'

type Category = 'master' | 'penjualan' | 'pembelian' | 'pengiriman' | 'persediaan' | 'akuntansi' | 'ar' | 'ap' | 'pajak' | 'produksi'
type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'

interface ReportDef {
  id: string; label: string; desc: string; icon: string; category: Category; columns: string[]
  fetchPage: (page: number, limit: number, from?: string, to?: string, search?: string) => Promise<{ data: any[]; total: number }>
  fetchAll: (from?: string, to?: string) => Promise<any[]>
}

// ── Row mappers ───────────────────────────────────────────────
const mC = (r: any, i: number) => ({ NO:i+1, Code:r.customer_code, Name:r.customer_name, 'Tax ID':r.tax_id, Address:r.address, Phone:r.phone, Email:r.email })
const mS = (r: any, i: number) => ({ NO:i+1, Code:r.supplier_code||'', Name:r.supplier_name, 'Tax ID':r.tax_id||'', Address:r.address||'', Phone:r.phone||'', Email:r.email||'' })
const mM = (r: any, i: number) => ({ NO:i+1, Code:r.material_code, Name:r.material_name, Category:r.category||'', Unit:r.unit||'', Price:r.price||0, Supplier:r.supplier_name||'' })
const mSO = (r: any, i: number) => ({ NO:i+1, 'Order No':r.order_number, Date:r.order_date, Customer:r.customer_name, Product:r.product_name, Code:r.product_code, Qty:r.quantity, Unit:r.unit, Price:r.price, Total:r.total, Status:r.status })
const mInv = (r: any, i: number) => ({ NO:i+1, 'Invoice No':r.invoice_no, Date:r.invoice_date, 'Due Date':r.due_date||'', Customer:r.customer_name, 'Order No':r.order_number, Subtotal:r.subtotal, Discount:r.discount, Tax:r.tax, Total:r.total, Paid:r.paid_amount||0, Status:r.status })
const mPO = (r: any, i: number) => ({ NO:i+1, 'PO Number':r.po_number, Supplier:r.supplier, Material:r.material_item, Qty:r.qty, Price:r.price, Total:r.total, Terms:r.payment_terms, Status:r.status, 'Receipt Date':r.receipt_date||'' })
const mSP = (r: any, i: number) => ({ NO:i+1, 'Payment No':r.payment_no, Date:r.payment_date, Supplier:r.supplier, Method:r.method, Total:r.total_amount, 'Input VAT':r.tax_amount||0, 'WHT':r.withholding_tax||0, 'Tax Invoice No':r.tax_invoice_no||'', Status:r.status })
const mDN = (r: any, i: number) => ({ NO:i+1, 'SJ No':r.sj_no, Date:r.delivery_date, 'Order No':r.order_number, Customer:r.customer, Product:r.product_name, Qty:r.qty, Unit:r.unit, Driver:r.driver, Vehicle:r.vehicle_no, Status:r.status })
const mRet = (r: any, i: number) => ({ NO:i+1, 'Return No':r.return_no, Date:r.return_date, Type:r.return_type, Party:r.party_name, Reference:r.reference_no, Reason:r.reason, Status:r.status })
const mIM = (r: any, i: number) => ({ NO:i+1, 'Material Code':r.material_code||'', 'Material Name':r.material_name||'', Category:r.category||'', Stock:r.stock||0, Unit:r.unit||'', Price:r.price||0, 'Stock Value':(r.stock||0)*(r.price||0) })
const mIP = (r: any, i: number) => ({ NO:i+1, 'Product Code':r.product_code||'', 'Product Name':r.product_name||'', Qty:r.quantity||0, Unit:r.unit||'', Price:r.price||0, 'Stock Value':(r.quantity||0)*(r.price||0) })
const mExp = (r: any, i: number) => ({ NO:i+1, 'Expense No':r.expense_no, Date:r.expense_date, Category:r.category, Description:r.description, Amount:r.amount, Method:r.payment_method, 'Paid By':r.paid_by, Status:r.status })
const mWO = (r: any, i: number) => ({ NO:i+1, 'WO Number':r.work_order_number, 'Order No':r.order_number, Customer:r.customer_name||'', Product:r.product_name||'', Qty:r.quantity||0, Status:r.status, Schedule:r.schedule_delivery||'' })
const arRow = (r: any, i: number) => { const today = new Date(); const due = r.due_date ? new Date(r.due_date) : null; const daysOverdue = due ? Math.max(0,Math.floor((today.getTime()-due.getTime())/86400000)) : 0; return { NO:i+1, 'Invoice No':r.invoice_no, Date:r.invoice_date, 'Due Date':r.due_date||'', Customer:r.customer_name, Total:r.total, Paid:r.paid_amount||0, Outstanding:r.total-(r.paid_amount||0), 'Days Overdue':daysOverdue } }
const apRow = (r: any, i: number) => ({ NO:i+1, 'PO Number':r.po_number, Supplier:r.supplier, Material:r.material_item, 'PO Total':r.total, Paid:r.paid_amount||0, Outstanding:(r.total||0)-(r.paid_amount||0), 'Receipt Date':r.receipt_date||'', 'Pay Status':r.payment_status||'UNPAID' })
const ppnKRow = (r: any, i: number) => ({ NO:i+1, 'Invoice No':r.invoice_no, Date:r.invoice_date, Customer:r.customer_name, 'Tax ID':r.customer_npwp||'', DPP:r.subtotal, 'VAT 11%':r.tax, Total:r.total })
const ppnMRow = (r: any, i: number) => ({ NO:i+1, 'Payment No':r.payment_no, Date:r.payment_date, Supplier:r.supplier, 'Tax Invoice No':r.tax_invoice_no||'', DPP:r.total_amount-(r.tax_amount||0)+(r.withholding_tax||0), 'Input VAT':r.tax_amount||0, 'WHT':r.withholding_tax||0 })

const REPORTS: ReportDef[] = [
  { id:'customers', label:'Customer List', desc:'All customer records', icon:'👥', category:'master', columns:['NO','Code','Name','Tax ID','Address','Phone','Email'],
    fetchPage: async (p,l) => { const r = await customerAPI.getAll(p,l); return { data:r.data.map(mC), total:r.total } },
    fetchAll: async () => (await customerAPI.exportAll()).map(mC) },
  { id:'suppliers', label:'Supplier List', desc:'All supplier records', icon:'🏭', category:'master', columns:['NO','Code','Name','Tax ID','Address','Phone','Email'],
    fetchPage: async (p,l) => { const r = await supplierAPI.getAll(p,l); return { data:r.data.map(mS), total:r.total } },
    fetchAll: async () => { const r = await supplierAPI.getAll(1,10000); return r.data.map(mS) } },
  { id:'materials', label:'Material List', desc:'All material records', icon:'🧱', category:'master', columns:['NO','Code','Name','Category','Unit','Price','Supplier'],
    fetchPage: async (p,l) => { const r = await materialAPI.getAll(p,l); return { data:r.data.map(mM), total:r.total } },
    fetchAll: async () => { const r = await materialAPI.getAll(1,10000); return r.data.map(mM) } },
  { id:'sales_orders', label:'Sales Orders', desc:'All sales order records', icon:'🛒', category:'penjualan', columns:['NO','Order No','Date','Customer','Product','Code','Qty','Unit','Price','Total','Status'],
    fetchPage: async (p,l,f,t,s) => { const r = s ? await salesOrderAPI.search(s,p,l,f,t) : await salesOrderAPI.getAll(p,l,f,t); return { data:r.data.map(mSO), total:r.total } },
    fetchAll: async (f,t) => (await salesOrderAPI.exportAll(undefined,f,t)).map(mSO) },
  { id:'invoices', label:'Invoices', desc:'All invoice records', icon:'🧾', category:'penjualan', columns:['NO','Invoice No','Date','Due Date','Customer','Order No','Subtotal','Discount','Tax','Total','Paid','Status'],
    fetchPage: async (p,l,f,t,s) => { const r = s ? await invoiceAPI.search(s,p,l,f,t) : await invoiceAPI.getAll(p,l,f,t); return { data:r.data.map(mInv), total:r.total } },
    fetchAll: async (f,t) => (await invoiceAPI.exportAll(undefined,f,t)).map(mInv) },
  { id:'purchase_orders', label:'Purchase Orders', desc:'All purchase order records', icon:'📦', category:'pembelian', columns:['NO','PO Number','Supplier','Material','Qty','Price','Total','Terms','Status','Receipt Date'],
    fetchPage: async (p,l,f,t,s) => { const r = s ? await purchaseOrderAPI.search(s,p,l,f,t) : await purchaseOrderAPI.getAll(p,l,f,t); return { data:r.data.map(mPO), total:r.total } },
    fetchAll: async (f,t) => (await purchaseOrderAPI.exportAll(undefined,f,t)).map(mPO) },
  { id:'supplier_payments', label:'Supplier Payments', desc:'All supplier payment records', icon:'💳', category:'pembelian', columns:['NO','Payment No','Date','Supplier','Method','Total','Input VAT','WHT','Tax Invoice No','Status'],
    fetchPage: async (p,l,f,t,s) => { const r = s ? await supplierPaymentAPI.search(s,p,l,f,t) : await supplierPaymentAPI.getAll(p,l,f,t); return { data:r.data.map(mSP), total:r.total } },
    fetchAll: async (f,t) => (await supplierPaymentAPI.exportAll(undefined,f,t)).map(mSP) },
  { id:'delivery_notes', label:'Delivery Notes', desc:'All delivery note records', icon:'🚚', category:'pengiriman', columns:['NO','SJ No','Date','Order No','Customer','Product','Qty','Unit','Driver','Vehicle','Status'],
    fetchPage: async (p,l,f,t,s) => { const r = s ? await deliveryNoteAPI.search(s,p,l,f,t) : await deliveryNoteAPI.getAll(p,l,f,t); return { data:r.data.map(mDN), total:r.total } },
    fetchAll: async (f,t) => (await deliveryNoteAPI.exportAll(undefined,f,t)).map(mDN) },
  { id:'returns', label:'Returns', desc:'All return records', icon:'↩️', category:'pengiriman', columns:['NO','Return No','Date','Type','Party','Reference','Reason','Status'],
    fetchPage: async (p,l,f,t,s) => { const r = s ? await returnAPI.search(s,p,l,f,t) : await returnAPI.getAll(p,l,f,t); return { data:r.data.map(mRet), total:r.total } },
    fetchAll: async (f,t) => (await returnAPI.exportAll(undefined,f,t)).map(mRet) },
  { id:'inventory_material', label:'Material Inventory', desc:'Material stock report', icon:'🧱', category:'persediaan', columns:['NO','Material Code','Material Name','Category','Stock','Unit','Price','Stock Value'],
    fetchPage: async (p,l) => { const r = await inventoryAPI.getMaterialInventory(p,l); return { data:r.data.map(mIM), total:r.total } },
    fetchAll: async () => (await inventoryAPI.exportAllMaterial()).map(mIM) },
  { id:'inventory_product', label:'Product Inventory', desc:'Finished goods stock report', icon:'🏪', category:'persediaan', columns:['NO','Product Code','Product Name','Qty','Unit','Price','Stock Value'],
    fetchPage: async (p,l) => { const r = await inventoryAPI.getProductInventory(p,l); return { data:r.data.map(mIP), total:r.total } },
    fetchAll: async () => (await inventoryAPI.exportAllProduct()).map(mIP) },
  { id:'expenses', label:'Expenses', desc:'All petty cash expense records', icon:'💸', category:'akuntansi', columns:['NO','Expense No','Date','Category','Description','Amount','Method','Paid By','Status'],
    fetchPage: async (p,l,f,t,s) => { const r = s ? await expensesAPI.search(s,p,l,f,t) : await expensesAPI.getAll(p,l,f,t); return { data:r.data.map(mExp), total:r.total } },
    fetchAll: async (f,t) => (await expensesAPI.exportAll(undefined,f,t)).map(mExp) },
  { id:'ar_outstanding', label:'AR Outstanding', desc:'Unpaid customer invoices', icon:'📈', category:'ar', columns:['NO','Invoice No','Date','Due Date','Customer','Total','Paid','Outstanding','Days Overdue'],
    fetchPage: async (p,l,f,t) => { const r = await invoiceAPI.getAll(p,l,f,t,'OPEN'); const data = r.data.filter(x => (x.total-(x.paid_amount||0))>0).map(arRow); return { data, total:r.total } },
    fetchAll: async (f,t) => (await invoiceAPI.exportAll(undefined,f,t,'OPEN')).filter(x => (x.total-(x.paid_amount||0))>0).map(arRow) },
  { id:'ap_outstanding', label:'AP Outstanding', desc:'Unpaid supplier purchase orders', icon:'📉', category:'ap', columns:['NO','PO Number','Supplier','Material','PO Total','Paid','Outstanding','Receipt Date','Pay Status'],
    fetchPage: async (p,l,f,t) => { const r = await purchaseOrderAPI.getAll(p,l,f,t,'CLOSED'); const data = r.data.filter(x => (x.payment_status||'UNPAID')!=='PAID').map(apRow); return { data, total:r.total } },
    fetchAll: async (f,t) => (await purchaseOrderAPI.exportAll(undefined,f,t,'CLOSED')).filter(x => (x.payment_status||'UNPAID')!=='PAID').map(apRow) },
  { id:'ppn_keluaran', label:'Output VAT', desc:'VAT from invoices', icon:'🧮', category:'pajak', columns:['NO','Invoice No','Date','Customer','Tax ID','DPP','VAT 11%','Total'],
    fetchPage: async (p,l,f,t) => { const r = await invoiceAPI.getAll(p,l,f,t); const data = r.data.filter(x => (x.tax||0)>0).map(ppnKRow); return { data, total:r.total } },
    fetchAll: async (f,t) => (await invoiceAPI.exportAll(undefined,f,t)).filter(x => (x.tax||0)>0).map(ppnKRow) },
  { id:'ppn_masukan', label:'Input VAT', desc:'VAT from supplier payments', icon:'🧾', category:'pajak', columns:['NO','Payment No','Date','Supplier','Tax Invoice No','DPP','Input VAT','WHT'],
    fetchPage: async (p,l,f,t) => { const r = await supplierPaymentAPI.getAll(p,l,f,t); const data = r.data.filter(x => (x.tax_amount||0)>0||(x.withholding_tax||0)>0).map(ppnMRow); return { data, total:r.total } },
    fetchAll: async (f,t) => (await supplierPaymentAPI.exportAll(undefined,f,t)).filter(x => (x.tax_amount||0)>0||(x.withholding_tax||0)>0).map(ppnMRow) },
  { id:'work_orders', label:'Work Orders', desc:'All work order records', icon:'🏗️', category:'produksi', columns:['NO','WO Number','Order No','Customer','Product','Qty','Status','Schedule'],
    fetchPage: async (p,l) => { const r = await workOrderAPI.getAll(p,l); return { data:r.data.map(mWO), total:r.total } },
    fetchAll: async () => (await workOrderAPI.exportAll()).map(mWO) },
]

const CATEGORIES: { id: Category; label: string; icon: string }[] = [
  { id:'master', label:'Master Data', icon:'🗂️' }, { id:'penjualan', label:'Sales', icon:'💰' },
  { id:'pembelian', label:'Purchasing', icon:'🛍️' }, { id:'pengiriman', label:'Delivery', icon:'🚚' },
  { id:'persediaan', label:'Inventory', icon:'📦' }, { id:'akuntansi', label:'Accounting', icon:'📊' },
  { id:'ar', label:'AR', icon:'📈' }, { id:'ap', label:'AP', icon:'📉' },
  { id:'pajak', label:'Tax', icon:'🧮' }, { id:'produksi', label:'Production', icon:'🏗️' },
]

export const ReportPage = () => {
  const [selectedCategory, setSelectedCategory] = useState<Category>('master')
  const [selectedReport, setSelectedReport] = useState<string | null>(null)
  const [pageData, setPageData] = useState<any[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [tableSearch, setTableSearch] = useState('')
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  const currentReport = REPORTS.find(r => r.id === selectedReport)
  const filteredReports = REPORTS.filter(r => r.category === selectedCategory)

  const getRange = () => {
    const now = new Date(); const y = now.getFullYear(); const m = now.getMonth()
    if (dateFilter === 'this_month') { const ld = new Date(y,m+1,0).getDate(); return { from:`${y}-${String(m+1).padStart(2,'0')}-01`, to:`${y}-${String(m+1).padStart(2,'0')}-${String(ld).padStart(2,'0')}` } }
    if (dateFilter === 'last_month') { const lmy=m===0?y-1:y; const lm=m===0?12:m; const ld=new Date(lmy,lm,0).getDate(); return { from:`${lmy}-${String(lm).padStart(2,'0')}-01`, to:`${lmy}-${String(lm).padStart(2,'0')}-${String(ld).padStart(2,'0')}` } }
    if (dateFilter === 'custom' && dateFrom && dateTo) return { from:dateFrom, to:dateTo }
    return {}
  }

  const loadPage = async (reportId: string, page: number, search: string) => {
    const report = REPORTS.find(r => r.id === reportId)
    if (!report) return
    setIsLoading(true)
    try {
      const { from, to } = getRange()
      const result = await report.fetchPage(page, rowsPerPage, from, to, search || undefined)
      setPageData(result.data)
      setTotalItems(result.total)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  const handleSelectReport = (reportId: string) => {
    setSelectedReport(reportId)
    setCurrentPage(1)
    setTableSearch('')
    loadPage(reportId, 1, '')
  }

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
    if (selectedReport) loadPage(selectedReport, page, tableSearch)
  }

  const handleSearch = (v: string) => {
    setTableSearch(v)
    setCurrentPage(1)
    if (selectedReport) loadPage(selectedReport, 1, v)
  }

  const handleDateFilterChange = (f: DateFilter) => {
    setDateFilter(f)
    // Reload will happen when user clicks report again or via useEffect
  }

  const handleExport = async () => {
    if (!currentReport) return
    setIsExporting(true)
    setToast({ message: 'Preparing export...', type: 'info' })
    try {
      const { from, to } = getRange()
      const all = await currentReport.fetchAll(from, to)
      const ws = XLSX.utils.json_to_sheet(all)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, currentReport.label.substring(0, 30))
      XLSX.writeFile(wb, `${currentReport.id}_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${all.length} records`, type: 'success' })
    } catch (e: any) { setToast({ message: `Export failed: ${e.message}`, type: 'error' }) }
    finally { setIsExporting(false) }
  }

  const totalPages = Math.ceil(totalItems / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage

  return (
    <div className="flex flex-col h-full p-4 gap-3">
      {/* Header filters */}
      <div className="flex items-center gap-3 flex-shrink-0 flex-wrap">
        <select value={dateFilter} onChange={e => handleDateFilterChange(e.target.value as DateFilter)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-32">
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
      </div>

      {/* Category tabs */}
      <div className="flex gap-2 flex-wrap flex-shrink-0">
        {CATEGORIES.map(cat => (
          <button key={cat.id} onClick={() => { setSelectedCategory(cat.id); setSelectedReport(null); setPageData([]); setTotalItems(0) }}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${selectedCategory === cat.id ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            {cat.icon} {cat.label}
          </button>
        ))}
      </div>

      {/* Report grid */}
      <div className="grid grid-cols-5 gap-3 flex-shrink-0">
        {filteredReports.map(report => (
          <button key={report.id} onClick={() => handleSelectReport(report.id)}
            className={`flex flex-col items-center gap-2 p-3 border-2 rounded-xl transition-all ${selectedReport === report.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-blue-300 hover:bg-blue-50'}`}>
            <span className="text-2xl">{report.icon}</span>
            <div className="text-center">
              <div className="font-semibold text-xs">{report.label}</div>
              <div className="text-xs text-gray-400 mt-0.5 leading-tight">{report.desc}</div>
            </div>
          </button>
        ))}
      </div>

      {/* Table section */}
      {selectedReport && (
        <div className="flex-1 min-h-0 flex flex-col border-t pt-3 gap-2">
          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="flex-1 max-w-sm">
              <SearchBar value={tableSearch} onChange={handleSearch} placeholder={`Search in ${currentReport?.label}...`} />
            </div>
            <select value={rowsPerPage} onChange={e => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1); if (selectedReport) loadPage(selectedReport, 1, tableSearch) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-20">
              <option value={20}>20</option><option value={50}>50</option><option value={100}>100</option>
            </select>
            <span className="text-xs text-gray-500">{totalItems.toLocaleString()} records</span>
            <button onClick={handleExport} disabled={isExporting}
              className="px-3 py-1.5 bg-green-600 text-white rounded text-sm hover:bg-green-700 flex items-center gap-2 disabled:bg-gray-300 ml-auto">
              <Download size={16} /> {isExporting ? 'Exporting...' : 'Export Excel'}
            </button>
          </div>

          <div className="flex-1 overflow-auto border rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-gray-100 z-10">
                <tr>{currentReport?.columns.map(col => <th key={col} className="border px-2 py-1.5 text-left font-semibold whitespace-nowrap">{col}</th>)}</tr>
              </thead>
              <tbody>
                {pageData.map((row, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    {currentReport?.columns.map(col => <td key={col} className="border px-2 py-1 whitespace-nowrap">{row[col] ?? '-'}</td>)}
                  </tr>
                ))}
                {pageData.length === 0 && !isLoading && (
                  <tr><td colSpan={currentReport?.columns.length || 1} className="text-center py-8 text-gray-400">No data found</td></tr>
                )}
                {isLoading && (
                  <tr><td colSpan={currentReport?.columns.length || 1} className="text-center py-8 text-gray-400">Loading...</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex-shrink-0">
            <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={totalItems} startIndex={startIndex} endIndex={Math.min(startIndex + rowsPerPage, totalItems)} onPageChange={handlePageChange} />
          </div>
        </div>
      )}

      {!selectedReport && (
        <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
          Select a report from the grid above
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  )
}
