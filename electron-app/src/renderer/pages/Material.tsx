import { useState, useEffect } from 'react'
import { Material, materialAPI } from '@/api/material'
import { Supplier, supplierAPI } from '@/api/supplier'
import { supabase } from '@/services/supabase'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { MaterialTable } from '@/renderer/components/Table/MaterialTable'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download, Upload, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

export const MaterialPage = () => {
  const [data, setData] = useState<Material[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [editingItem, setEditingItem] = useState<Material | null>(null)
  const [showSupplierForm, setShowSupplierForm] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  const totalPages = Math.ceil(totalItems / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems)
  
  const [formData, setFormData] = useState({
    material_code: '',
    material_name: '',
    unit: '',
    category: '',
    supplier_name: '',
    price: '' as string | number,
  })

  const [supplierFormData, setSupplierFormData] = useState({
    supplier_code: '',
    supplier_name: '',
    tax_id: '',
    email: '',
    address: '',
    phone: '',
  })

  // Helper function to parse Indonesian price format
  const parseIndonesianPrice = (value: any): number => {
    if (!value) return 0
    
    let str = value.toString().trim()
    str = str.replace(/Rp\s*/gi, '').trim()
    
    const hasCommaDecimal = str.includes(',')
    const hasDotThousand = str.includes('.')
    
    if (hasCommaDecimal) {
      str = str.replace(/\./g, '').replace(',', '.')
    } else if (hasDotThousand) {
      const parts = str.split('.')
      if (parts.length > 2 || (parts.length === 2 && parts[1].length > 2)) {
        str = str.replace(/\./g, '')
      }
    }
    
    str = str.replace(/[^0-9.-]/g, '')
    return parseFloat(str) || 0
  }

  useEffect(() => {
    loadData()
    loadSuppliers()
  }, [currentPage, rowsPerPage, searchQuery])

  const loadSuppliers = async () => {
    try {
      const result = await supplierAPI.getAll()
      setSuppliers(result.data)
    } catch (error) {
      console.error('Failed to load suppliers:', error)
    }
  }

  const loadData = async () => {
    try {
      setIsLoading(true)
      let result
      if (searchQuery.trim() === '') {
        result = await materialAPI.getAll(currentPage, rowsPerPage)
      } else {
        result = await materialAPI.search(searchQuery, currentPage, rowsPerPage)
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

  const handleOpenDialog = (item?: Material) => {
    if (item) {
      setEditingItem(item)
      setFormData({
        material_code: item.material_code,
        material_name: item.material_name,
        unit: item.unit,
        category: item.category,
        supplier_name: item.supplier_name,
        price: item.price,
      })
      // Try to find supplier data
      const supplier = suppliers.find(s => s.supplier_name === item.supplier_name)
      if (supplier) {
        setSupplierFormData({
          supplier_code: supplier.supplier_code,
          supplier_name: supplier.supplier_name,
          tax_id: supplier.tax_id,
          email: supplier.email || '',
          address: supplier.address,
          phone: supplier.phone,
        })
      }
    } else {
      setEditingItem(null)
      setFormData({
        material_code: '',
        material_name: '',
        unit: '',
        category: '',
        supplier_name: '',
        price: '',
      })
      setSupplierFormData({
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

  const handleCloseDialog = () => {
    setIsDialogOpen(false)
    setEditingItem(null)
    setShowSupplierForm(false)
    setSupplierFormData({
      supplier_code: '',
      supplier_name: '',
      tax_id: '',
      email: '',
      address: '',
      phone: '',
    })
  }

  const handleSelectSupplier = (supplierCode: string) => {
    if (supplierCode === 'new') {
      setShowSupplierForm(true)
      setFormData({ ...formData, supplier_name: '' })
      setSupplierFormData({
        supplier_code: '',
        supplier_name: '',
        tax_id: '',
        email: '',
        address: '',
        phone: '',
      })
    } else {
      const supplier = suppliers.find(s => s.supplier_code === supplierCode)
      if (supplier) {
        setShowSupplierForm(false)
        setFormData({ ...formData, supplier_name: supplier.supplier_name })
        setSupplierFormData({
          supplier_code: supplier.supplier_code,
          supplier_name: supplier.supplier_name,
          tax_id: supplier.tax_id,
          email: supplier.email || '',
          address: supplier.address,
          phone: supplier.phone,
        })
      }
    }
  }

  const handleSaveSupplier = async () => {
    try {
      // Check if supplier exists
      const existingSupplier = suppliers.find(s => s.supplier_code === supplierFormData.supplier_code)
      if (!existingSupplier && supplierFormData.supplier_code) {
        await supplierAPI.create(supplierFormData)
        await loadSuppliers()
      }
      setFormData({ ...formData, supplier_name: supplierFormData.supplier_name })
      setShowSupplierForm(false)
    } catch (error: any) {
      console.error('Failed to save supplier:', error)
      alert(`Failed to save supplier: ${error.message}`)
    }
  }

  const handleSave = async () => {
    try {
      const payload = {
        ...formData,
        price: parseFloat(formData.price as string) || 0,
      }
      
      if (editingItem) {
        await materialAPI.update(editingItem.id, payload)
      } else {
        await materialAPI.create(payload)
      }
      handleCloseDialog()
      loadData()
    } catch (error: any) {
      console.error('Failed to save:', error)
      alert(`Failed to save data: ${error.message || JSON.stringify(error)}`)
    }
  }

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure?')) {
      try {
        await materialAPI.delete(id)
        loadData()
      } catch (error: any) {
        console.error('Failed to delete:', error)
        alert(`Failed to delete data: ${error.message}`)
      }
    }
  }

  const handleExportExcel = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const allData = await materialAPI.exportAll(searchQuery.trim() || undefined)
      const exportData = allData.map((item, index) => ({
        'NO': index + 1,
        'Material Code': item.material_code,
        'Material Name': item.material_name,
        'Unit': item.unit,
        'Category': item.category,
        'Supplier Name': item.supplier_name,
        'Price': item.price,
      }))
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Material')
      XLSX.writeFile(wb, `material_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${allData.length} records`, type: 'success' })
    } catch (error: any) {
      setToast({ message: `Export failed: ${error.message}`, type: 'error' })
    }
  }

  const handleDownloadTemplate = () => {
    const template = [
      {
        'Material Code': 'MTRL-00001',
        'Material Name': 'SHEET 224 X 133 CM K150/M125/K150',
        'Unit': 'LEMBAR',
        'Category': 'Material',
        'Supplier Name': 'PT SUPPLIER EXAMPLE',
        'Price': 50000,
      },
    ]

    const ws = XLSX.utils.json_to_sheet(template)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Template')
    XLSX.writeFile(wb, 'material_template.xlsx')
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

        // Check for existing materials to avoid duplicates
        // Fetch ALL existing materials (Supabase default limit is 1000, we need to override)
        let allExistingMaterials: any[] = []
        let from = 0
        const pageSize = 1000
        
        while (true) {
          const { data: existingMaterials } = await supabase
            .from('material')
            .select('material_code')
            .range(from, from + pageSize - 1)
          
          if (!existingMaterials || existingMaterials.length === 0) break
          
          allExistingMaterials = allExistingMaterials.concat(existingMaterials)
          
          if (existingMaterials.length < pageSize) break // Last page
          from += pageSize
        }
        
        console.log(`Found ${allExistingMaterials.length} existing materials in database`)
        
        const existingCodes = new Set(allExistingMaterials.map(m => m.material_code))
        
        let successCount = 0
        let errorCount = 0
        let skippedCount = 0
        const errors: string[] = []
        const BATCH_SIZE = 10

        const validRows = jsonData.filter(row => {
          const materialCode = row['Material Code'] || row.material_code
          return materialCode && materialCode.toString().trim() !== ''
        })

        for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
          const batch = validRows.slice(i, i + BATCH_SIZE)
          
          const batchPromises = batch.map(async (row, batchIndex) => {
            const materialCode = (row['Material Code'] || row.material_code).toString().trim()
            const globalIndex = i + batchIndex
            
            // Skip duplicates
            if (existingCodes.has(materialCode)) {
              console.log(`Skipping duplicate: ${materialCode}`)
              return { success: true, skipped: true, materialCode }
            }
            
            try {
              console.log(`[${globalIndex + 1}/${validRows.length}] Importing: ${materialCode}`)
              
              const price = parseIndonesianPrice(row['Price'] || row.price || 0)
              
              await materialAPI.create({
                material_code: materialCode,
                material_name: row['Material Name'] || row.material_name || '',
                unit: row['Unit'] || row.unit || '',
                category: row['Category'] || row.category || '',
                supplier_name: row['Supplier Name'] || row.supplier_name || '',
                price: price,
              })
              return { success: true, skipped: false, materialCode }
            } catch (error: any) {
              const errorMsg = `${materialCode}: ${error.message || 'Unknown error'}`
              console.error(`Failed to import material ${materialCode}:`, error)
              return { success: false, skipped: false, materialCode, error: errorMsg }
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
          
          setToast({ message: `Imported ${successCount}/${validRows.length - skippedCount} materials...`, type: 'info' })
          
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
          finalMessage = `Imported ${successCount} new materials, skipped ${skippedCount} duplicates`
        } else {
          finalMessage = `Successfully imported ${successCount} materials`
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

  return (
    <TableLayout
      title="Material"
      searchBar={
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search by Material Code, Name, Category, Supplier..."
        />
      }
      actions={
        <>
          <select
            value={rowsPerPage}
            onChange={(e) => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1); }}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500 text-sm w-24"
          >
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          
          <button
            onClick={() => handleOpenDialog()}
            className="btn btn-primary flex items-center gap-2 whitespace-nowrap"
          >
            + Add New
          </button>
          
          <button
            onClick={handleExportExcel}
            className="btn btn-secondary flex items-center gap-2 whitespace-nowrap"
            title="Export to Excel"
          >
            <Download size={18} />
            Export
          </button>
          
          <button
            onClick={() => setIsImportDialogOpen(true)}
            className="btn btn-secondary flex items-center gap-2 whitespace-nowrap"
            title="Import from Excel"
          >
            <Upload size={18} />
            Import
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
      <MaterialTable
        data={data}
        onEdit={handleOpenDialog}
        onDelete={handleDelete}
        isLoading={isLoading}
        rowsPerPage={rowsPerPage}
        startIndex={startIndex}
      />

      <BaseDialog
        isOpen={isDialogOpen}
        title={editingItem ? 'Edit Material' : 'Add Material'}
        onClose={handleCloseDialog}
        maxWidth="max-w-4xl"
        actions={
          <>
            <button onClick={handleCloseDialog} className="btn btn-secondary">
              Cancel
            </button>
            <button onClick={handleSave} className="btn btn-primary">
              Save
            </button>
          </>
        }
      >
        <div className="space-y-2">{/* Material Info and Supplier Info in 2 columns */}
          {/* Material Info and Supplier Info in 2 columns */}
          <div className="grid grid-cols-2 gap-4">
            {/* Material Info */}
            <div className="space-y-1.5">
              <h3 className="font-semibold text-sm text-gray-800 mb-1">Material Information</h3>
              <input
                type="text"
                placeholder="Material Code"
                value={formData.material_code}
                onChange={(e) => setFormData({ ...formData, material_code: e.target.value })}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                placeholder="Material Name"
                value={formData.material_name}
                onChange={(e) => setFormData({ ...formData, material_name: e.target.value })}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Unit"
                  value={formData.unit}
                  onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                  className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  placeholder="Category"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
              <input
                type="number"
                placeholder="0"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Supplier Info */}
            <div className="space-y-1.5">
              <h3 className="font-semibold text-sm text-gray-800 mb-1">Supplier Information</h3>
              <select
                value={supplierFormData.supplier_code}
                onChange={(e) => handleSelectSupplier(e.target.value)}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500 bg-white"
              >
                <option value="">Select Supplier or Add New</option>
                <option value="new">+ Add New Supplier</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.supplier_code}>
                    {supplier.supplier_code} - {supplier.supplier_name}
                  </option>
                ))}
              </select>
              
              {showSupplierForm && (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    placeholder="Supplier Code"
                    value={supplierFormData.supplier_code}
                    onChange={(e) => setSupplierFormData({ ...supplierFormData, supplier_code: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                  />
                  <input
                    type="text"
                    placeholder="Supplier Name"
                    value={supplierFormData.supplier_name}
                    onChange={(e) => setSupplierFormData({ ...supplierFormData, supplier_name: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                  />
                  <input
                    type="text"
                    placeholder="Tax ID (NPWP)"
                    value={supplierFormData.tax_id}
                    onChange={(e) => setSupplierFormData({ ...supplierFormData, tax_id: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                  />
                  <textarea
                    placeholder="Address"
                    value={supplierFormData.address}
                    onChange={(e) => setSupplierFormData({ ...supplierFormData, address: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                    rows={1}
                  />
                  <input
                    type="text"
                    placeholder="Phone"
                    value={supplierFormData.phone}
                    onChange={(e) => setSupplierFormData({ ...supplierFormData, phone: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                  />
                  <button
                    onClick={handleSaveSupplier}
                    className="btn btn-primary text-sm w-full"
                    disabled={!supplierFormData.supplier_code || !supplierFormData.supplier_name}
                  >
                    Save Supplier
                  </button>
                </div>
              )}
              
              {!showSupplierForm && supplierFormData.supplier_code && (
                <div className="bg-blue-50 border border-blue-200 p-2 rounded text-sm space-y-1">
                  <div><span className="text-gray-600">Code:</span> <span className="font-medium">{supplierFormData.supplier_code}</span></div>
                  <div><span className="text-gray-600">Name:</span> <span className="font-medium">{supplierFormData.supplier_name}</span></div>
                  <div><span className="text-gray-600">Tax ID:</span> <span className="font-medium">{supplierFormData.tax_id}</span></div>
                  <div><span className="text-gray-600">Address:</span> <span className="font-medium">{supplierFormData.address}</span></div>
                  <div><span className="text-gray-600">Phone:</span> <span className="font-medium">{supplierFormData.phone}</span></div>
                </div>
              )}
            </div>
          </div>
        </div>
      </BaseDialog>

      <BaseDialog
        isOpen={isImportDialogOpen}
        title="Import from Excel"
        onClose={() => setIsImportDialogOpen(false)}
        actions={
          <>
            <button
              onClick={handleDownloadTemplate}
              className="btn btn-secondary flex items-center gap-2"
            >
              <FileDown size={18} />
              Download Template
            </button>
            <button onClick={() => setIsImportDialogOpen(false)} className="btn btn-secondary">
              Cancel
            </button>
            <button
              onClick={() => {
                const fileInput = document.getElementById('material-import-file-input') as HTMLInputElement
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
        <div className="space-y-2">
          <p className="text-xs text-gray-600">
            Upload an Excel file (.xlsx) with the following columns:
          </p>
          <ul className="text-xs text-gray-600 list-disc list-inside">
            <li>Material Code</li>
            <li>Material Name</li>
            <li>Unit</li>
            <li>Category</li>
            <li>Supplier Name</li>
            <li>Price</li>
          </ul>
          <input
            id="material-import-file-input"
            type="file"
            accept=".xlsx,.xls"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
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
