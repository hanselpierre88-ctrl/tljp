import { useState, useEffect } from 'react'
import { Supplier, supplierAPI } from '@/api/supplier'
import { supabase } from '@/services/supabase'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download, Upload, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

export const SupplierPage = () => {
  const [data, setData] = useState<Supplier[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [editingItem, setEditingItem] = useState<Supplier | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  const totalPages = Math.ceil(totalItems / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems)
  
  const [formData, setFormData] = useState({
    supplier_code: '',
    supplier_name: '',
    tax_id: '',
    email: '',
    address: '',
    phone: '',
  })

  useEffect(() => {
    loadData()
  }, [currentPage, rowsPerPage, searchQuery])

  const loadData = async () => {
    try {
      setIsLoading(true)
      let result
      if (searchQuery.trim() === '') {
        result = await supplierAPI.getAll(currentPage, rowsPerPage)
      } else {
        result = await supplierAPI.search(searchQuery, currentPage, rowsPerPage)
      }
      setData(result.data)
      setTotalItems(result.total)
    } catch (error) {
      console.error('Failed to load data:', error)
      alert('Failed to load data')
    } finally {
      setIsLoading(false)
    }
  }

  const handleOpenDialog = (item?: Supplier) => {
    if (item) {
      setEditingItem(item)
      setFormData({
        supplier_code: item.supplier_code,
        supplier_name: item.supplier_name,
        tax_id: item.tax_id,
        email: item.email || '',
        address: item.address,
        phone: item.phone,
      })
    } else {
      setEditingItem(null)
      setFormData({
        supplier_code: '',
        supplier_name: '',
        tax_id: '',
        email: '',
        address: '',
        phone: '',
      })
    }
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    try {
      if (editingItem) {
        await supplierAPI.update(editingItem.id, formData)
      } else {
        await supplierAPI.create(formData)
      }
      setIsDialogOpen(false)
      setEditingItem(null)
      loadData()
    } catch (error: any) {
      console.error('Failed to save:', error)
      alert(`Failed to save: ${error.message}`)
    }
  }

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure?')) {
      try {
        await supplierAPI.delete(id)
        loadData()
      } catch (error: any) {
        console.error('Failed to delete:', error)
        alert(`Failed to delete: ${error.message}`)
      }
    }
  }

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(new Set(data.map(item => item.id)))
    } else {
      setSelectedIds(new Set())
    }
  }

  const handleSelectOne = (id: string, checked: boolean) => {
    const newSelected = new Set(selectedIds)
    if (checked) {
      newSelected.add(id)
    } else {
      newSelected.delete(id)
    }
    setSelectedIds(newSelected)
  }

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return
    if (window.confirm(`Delete ${selectedIds.size} selected suppliers?`)) {
      try {
        await supplierAPI.bulkDelete(Array.from(selectedIds))
        setSelectedIds(new Set())
        loadData()
      } catch (error: any) {
        console.error('Failed to bulk delete:', error)
        alert(`Failed to delete: ${error.message}`)
      }
    }
  }

  const handleExportExcel = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const allData = await supplierAPI.exportAll(searchQuery.trim() || undefined)
      const exportData = allData.map((item, index) => ({
        'NO': index + 1,
        'Supplier Code': item.supplier_code,
        'Supplier Name': item.supplier_name,
        'Tax ID': item.tax_id,
        'Email': item.email,
        'Address': item.address,
        'Phone': item.phone,
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Supplier')
      XLSX.writeFile(wb, `supplier_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${allData.length} records`, type: 'success' })
    } catch (error: any) {
      setToast({ message: `Export failed: ${error.message}`, type: 'error' })
    }
  }

  const handleDownloadTemplate = () => {
    const template = [{
      'Supplier Code': 'SUPP-001',
      'Supplier Name': 'PT Example Supplier',
      'Tax ID': '01.234.567.8-901.000',
      'Email': 'supplier@example.com',
      'Address': 'Jl. Example No. 123',
      'Phone': '021-12345678',
    }]

    const ws = XLSX.utils.json_to_sheet(template)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Template')
    XLSX.writeFile(wb, 'supplier_template.xlsx')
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
        const data = new Uint8Array(event.target?.result as ArrayBuffer)
        const workbook = XLSX.read(data, { type: 'array' })
        const sheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[sheetName]
        const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[]

        console.log(`Total rows in Excel: ${jsonData.length}`)

        // Check for existing suppliers to avoid duplicates
        let allExistingSuppliers: any[] = []
        let from = 0
        const pageSize = 1000
        
        while (true) {
          const { data: existingSuppliers } = await supabase
            .from('supplier')
            .select('supplier_code')
            .range(from, from + pageSize - 1)
          
          if (!existingSuppliers || existingSuppliers.length === 0) break
          
          allExistingSuppliers = allExistingSuppliers.concat(existingSuppliers)
          
          if (existingSuppliers.length < pageSize) break
          from += pageSize
        }
        
        console.log(`Found ${allExistingSuppliers.length} existing suppliers in database`)
        
        const existingCodes = new Set(allExistingSuppliers.map(s => s.supplier_code))
        
        let successCount = 0
        let errorCount = 0
        let skippedCount = 0
        const errors: string[] = []
        const BATCH_SIZE = 10

        const validRows = jsonData.filter(row => {
          const supplierCode = row['Supplier Code'] || row.supplier_code
          return supplierCode && supplierCode.toString().trim() !== ''
        })

        for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
          const batch = validRows.slice(i, i + BATCH_SIZE)
          
          const batchPromises = batch.map(async (row, batchIndex) => {
            const supplierCode = (row['Supplier Code'] || row.supplier_code).toString().trim()
            const globalIndex = i + batchIndex
            
            if (existingCodes.has(supplierCode)) {
              console.log(`Skipping duplicate: ${supplierCode}`)
              return { success: true, skipped: true, supplierCode }
            }
            
            try {
              console.log(`[${globalIndex + 1}/${validRows.length}] Importing: ${supplierCode}`)
              
              await supplierAPI.create({
                supplier_code: supplierCode,
                supplier_name: row['Supplier Name'] || row.supplier_name || '',
                tax_id: row['Tax ID'] || row['Tax Id'] || row.tax_id || '',
                email: row['Email'] || row.email || '',
                address: row['Address'] || row.address || '',
                phone: row['Phone'] || row.phone || '',
              })
              return { success: true, skipped: false, supplierCode }
            } catch (error: any) {
              const errorMsg = `${supplierCode}: ${error.message || 'Unknown error'}`
              console.error(`Failed to import supplier ${supplierCode}:`, error)
              return { success: false, skipped: false, supplierCode, error: errorMsg }
            }
          })
          
          const results = await Promise.allSettled(batchPromises)
          
          results.forEach((result) => {
            if (result.status === 'fulfilled') {
              if (result.value.skipped) {
                skippedCount++
              } else if (result.value.success) {
                successCount++
              } else {
                errorCount++
                errors.push(result.value.error || 'Unknown error')
              }
            } else {
              errorCount++
              errors.push(`Batch error: ${result.reason}`)
            }
          })
          
          setToast({ message: `Imported ${successCount}/${validRows.length - skippedCount} suppliers...`, type: 'info' })
          
          if (errorCount > 100) {
            console.error('Too many errors, stopping import')
            setToast({ message: `Stopped after ${errorCount} errors. Check console.`, type: 'error' })
            break
          }
          
          if (i + BATCH_SIZE < validRows.length) {
            await new Promise(resolve => setTimeout(resolve, 100))
          }
        }

        setIsImporting(false)
        loadData()
        
        let finalMessage = ''
        if (skippedCount > 0) {
          finalMessage = `Imported ${successCount} new suppliers, skipped ${skippedCount} duplicates`
        } else {
          finalMessage = `Successfully imported ${successCount} suppliers`
        }
        
        if (errorCount > 0) {
          console.log('Import errors:', errors.slice(0, 20))
          setToast({ 
            message: `${finalMessage}, ${errorCount} failed. Check console for details.`, 
            type: 'error' 
          })
        } else {
          setToast({ message: finalMessage, type: 'success' })
        }
        
        e.target.value = ''
      } catch (error: any) {
        console.error('Failed to import:', error)
        setIsImporting(false)
        setToast({ message: `Failed to import: ${error.message}`, type: 'error' })
      }
    }
    reader.readAsArrayBuffer(file)
  }

  const emptyRowsCount = Math.max(0, rowsPerPage - data.length)
  const emptyRows = Array(emptyRowsCount).fill(null)

  return (
    <TableLayout
      title="Supplier"
      searchBar={
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search by Supplier Code, Name, Tax ID, Phone..."
        />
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
          
          <button onClick={() => handleOpenDialog()} className="btn btn-primary whitespace-nowrap">
            + Add New
          </button>
          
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
          onPageChange={(page) => setCurrentPage(page)}
        />
      }
    >
      {selectedIds.size > 0 && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center justify-between">
          <span className="text-sm text-blue-800">
            {selectedIds.size} supplier{selectedIds.size > 1 ? 's' : ''} selected
          </span>
          <button
            onClick={handleBulkDelete}
            className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
          >
            Delete Selected
          </button>
        </div>
      )}
      <div className="table-container">
        <table className="table table-fixed w-full">
          <thead>
            <tr>
              <th className="w-12">
                <input
                  type="checkbox"
                  checked={data.length > 0 && selectedIds.size === data.length}
                  ref={input => {
                    if (input) input.indeterminate = selectedIds.size > 0 && selectedIds.size < data.length
                  }}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  className="cursor-pointer"
                />
              </th>
              <th className="w-14">NO</th>
              <th className="w-32">SUPPLIER CODE</th>
              <th className="w-48">SUPPLIER NAME</th>
              <th className="w-32">TAX ID</th>
              <th className="w-48">EMAIL</th>
              <th className="w-64">ADDRESS</th>
              <th className="w-32">PHONE</th>
              <th className="w-28">UPDATED AT</th>
              <th className="w-24">UPDATED BY</th>
              <th className="w-32">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id}>
                <td className="w-12">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(item.id)}
                    onChange={(e) => handleSelectOne(item.id, e.target.checked)}
                    className="cursor-pointer"
                  />
                </td>
                <td className="w-14">{startIndex + index + 1}</td>
                <td className="w-32 truncate" title={item.supplier_code}>{item.supplier_code}</td>
                <td className="w-48 truncate" title={item.supplier_name}>{item.supplier_name}</td>
                <td className="w-32 truncate" title={item.tax_id}>{item.tax_id}</td>
                <td className="w-48 truncate" title={item.email}>{item.email}</td>
                <td className="w-64 truncate" title={item.address}>{item.address}</td>
                <td className="w-32 truncate">{item.phone}</td>
                <td className="w-28">{new Date(item.updated_at).toLocaleDateString('id-ID')}</td>
                <td className="w-24 truncate">{item.updated_by}</td>
                <td className="w-32">
                  <div className="flex gap-1">
                    <button onClick={() => handleOpenDialog(item)} className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">
                      Edit
                    </button>
                    <button onClick={() => handleDelete(item.id)} className="px-2 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700">
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {emptyRows.map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-8">
                <td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && !isLoading && (
          <div className="text-center py-8 text-gray-500">No data found</div>
        )}
      </div>

      <BaseDialog
        isOpen={isDialogOpen}
        title={editingItem ? 'Edit Supplier' : 'Add Supplier'}
        onClose={() => { setIsDialogOpen(false); setEditingItem(null); }}
        actions={
          <>
            <button onClick={() => { setIsDialogOpen(false); setEditingItem(null); }} className="btn btn-secondary">Cancel</button>
            <button onClick={handleSave} className="btn btn-primary">Save</button>
          </>
        }
      >
        <div className="space-y-3">
          <input type="text" placeholder="Supplier Code" value={formData.supplier_code} onChange={(e) => setFormData({ ...formData, supplier_code: e.target.value })} className="w-full px-3 py-2 border rounded text-sm" />
          <input type="text" placeholder="Supplier Name" value={formData.supplier_name} onChange={(e) => setFormData({ ...formData, supplier_name: e.target.value })} className="w-full px-3 py-2 border rounded text-sm" />
          <input type="text" placeholder="Tax ID (NPWP)" value={formData.tax_id} onChange={(e) => setFormData({ ...formData, tax_id: e.target.value })} className="w-full px-3 py-2 border rounded text-sm" />
          <input type="email" placeholder="Email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="w-full px-3 py-2 border rounded text-sm" />
          <textarea placeholder="Address" value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} className="w-full px-3 py-2 border rounded text-sm" rows={3} />
          <input type="text" placeholder="Phone" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="w-full px-3 py-2 border rounded text-sm" />
        </div>
      </BaseDialog>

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
                const fileInput = document.getElementById('supplier-import-file-input') as HTMLInputElement
                if (fileInput?.files?.[0]) {
                  handleImportExcel({ target: fileInput } as any)
                } else {
                  setToast({ message: 'Please select a file first', type: 'error' })
                }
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
          <p className="text-sm text-gray-600">Upload an Excel file (.xlsx) with columns: Supplier Code, Supplier Name, Tax ID, Email, Address, Phone</p>
          <input 
            id="supplier-import-file-input"
            type="file" 
            accept=".xlsx,.xls" 
            className="w-full px-3 py-2 border rounded-lg" 
          />
        </div>
      </BaseDialog>

      {/* Toast Notification */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </TableLayout>
  )
}
