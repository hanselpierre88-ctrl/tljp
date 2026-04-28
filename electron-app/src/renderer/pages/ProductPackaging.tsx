import { useState, useEffect } from 'react'
import { ProductPackaging, BOMItem, productPackagingAPI } from '@/api/productPackaging'
import { Material, materialAPI } from '@/api/material'
import { Customer, customerAPI } from '@/api/customer'
import { supabase } from '@/services/supabase'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { ProductPackagingTable } from '@/renderer/components/Table/ProductPackagingTable'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download, Upload, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

export const ProductPackagingPage = () => {
  const [data, setData] = useState<ProductPackaging[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [materials, setMaterials] = useState<Material[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [editingItem, setEditingItem] = useState<ProductPackaging | null>(null)
  const [editingBOMIndex, setEditingBOMIndex] = useState<number | null>(null)
  const [showCustomerForm, setShowCustomerForm] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  
  // Pagination states
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  
  const [formData, setFormData] = useState({
    bom: [] as BOMItem[],
    product_code: '',
    product_name: '',
    pad_code: '',
    unit: '',
    category: '',
    customer_name: '',
    price: '' as string | number,
    harga_beli: '' as string | number,
  })

  const [customerFormData, setCustomerFormData] = useState({
    customer_code: '',
    customer_name: '',
    tax_id: '',
    email: '',
    address: '',
    phone: '',
  })

  const [bomFormData, setBomFormData] = useState<BOMItem>({
    kode: '',
    material_code: '',
    nama_material: '',
    ratio: '',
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
    loadMaterials()
    loadCustomers()
  }, [currentPage, rowsPerPage, searchQuery]) // Reload when page, rows, or search changes

  const loadMaterials = async () => {
    try {
      const result = await materialAPI.getAllForImport()
      setMaterials(result)
    } catch (error) {
      console.error('Failed to load materials:', error)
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

  // Calculate pagination
  const totalPages = Math.ceil(totalItems / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems)

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page)
    }
  }

  const handleRowsPerPageChange = (rows: number) => {
    setRowsPerPage(rows)
    setCurrentPage(1) // Reset to first page
  }

  const loadData = async () => {
    try {
      setIsLoading(true)
      
      let result
      if (searchQuery.trim() === '') {
        // Load paginated data
        result = await productPackagingAPI.getAll(currentPage, rowsPerPage)
      } else {
        // Search with pagination
        result = await productPackagingAPI.search(searchQuery, currentPage, rowsPerPage)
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

  const handleExportExcel = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const allData = await productPackagingAPI.exportAll(searchQuery.trim() || undefined)
      const exportData: any[] = []
      allData.forEach((item) => {
        if (item.bom && item.bom.length > 0) {
          item.bom.forEach((bomItem) => {
            exportData.push({
              'Product Code': item.product_code,
              'Product Name': item.product_name,
              'Pad Code': item.pad_code,
              'Kode Ipos': '',
              'Unit': item.unit,
              'Category': item.category,
              'Customer Name': item.customer_name,
              'Price': item.price,
              'Buying Price': item.harga_beli,
              'BOM Code': bomItem.kode,
              'Material Code': bomItem.material_code,
              'Material Name': bomItem.nama_material,
              'Ratio': bomItem.ratio,
            })
          })
        } else {
          exportData.push({
            'Product Code': item.product_code,
            'Product Name': item.product_name,
            'Pad Code': item.pad_code,
            'Kode Ipos': '',
            'Unit': item.unit,
            'Category': item.category,
            'Customer Name': item.customer_name,
            'Price': item.price,
            'Buying Price': item.harga_beli,
            'BOM Code': '',
            'Material Code': '',
            'Material Name': '',
            'Ratio': '',
          })
        }
      })
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Product Packaging')
      XLSX.writeFile(wb, `product_packaging_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${allData.length} products`, type: 'success' })
    } catch (error: any) {
      setToast({ message: `Export failed: ${error.message}`, type: 'error' })
    }
  }

  const handleDownloadTemplate = () => {
    const template = [
      {
        'Product Code': 'KRT00015',
        'Product Name': 'BIG CARTON BOX 421X',
        'Pad Code': 'K3120-0025',
        'Kode Ipos': '',
        'Unit': 'PCS',
        'Category': 'Product',
        'Customer Name': 'PT. KAWASAKI MOTOR INDONESIA',
        'Price': 54700,
        'Buying Price': 0,
        'BOM Code': 'MTRL-00109',
        'Material Code': 'MTRL-00109',
        'Material Name': 'SHEET 224 X 133 CM K150/M125/K150 C/F SCOORE 29,9 + 103,1',
        'Ratio': 1,
      },
      {
        'Product Code': 'KRT00016',
        'Product Name': 'BIG CARTON BOX BXBR 125',
        'Pad Code': 'K3120-0024',
        'Kode Ipos': '',
        'Unit': 'PCS',
        'Category': 'Product',
        'Customer Name': 'PT. KAWASAKI MOTOR INDONESIA',
        'Price': 0,
        'Buying Price': 0,
        'BOM Code': 'MTRL-00730',
        'Material Code': 'MTRL-00730',
        'Material Name': 'SHEET 223 X 134,8 CM K150/M125/K150 B/F SCOORE 36.3+98.5',
        'Ratio': 1,
      },
    ]

    const ws = XLSX.utils.json_to_sheet(template)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Template')
    XLSX.writeFile(wb, 'product_packaging_template.xlsx')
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

        // Group by Product Code
        const groupedData = jsonData.reduce((acc: any, row: any) => {
          const productCode = row['Product Code'] || row.product_code
          
          // Skip empty rows (no product code)
          if (!productCode || productCode.toString().trim() === '') {
            return acc
          }
          
          if (!acc[productCode]) {
            // Parse price and buying price as decimal
            const price = parseIndonesianPrice(row['Price'] || row.price || 0)
            const buyingPrice = parseIndonesianPrice(row['Buying Price'] || row.buying_price || 0)
            
            acc[productCode] = {
              product_code: productCode,
              product_name: row['Product Name'] || row.product_name || '',
              pad_code: row['Pad Code'] || row['PAD Code'] || row.pad_code || '',
              unit: row['Unit'] || row.unit || '',
              category: row['Category'] || row.category || '',
              customer_name: row['Customer Name'] || row.customer_name || '',
              price: price,
              harga_beli: buyingPrice,
              bom: [],
            }
          }

          // Add BOM item if exists
          const bomCode = row['BOM Code'] || row['BOM Kode'] || row.bom_code
          const materialCode = row['Material Code'] || row['Material Kode'] || row.material_code
          const materialName = row['Material Name'] || row['Nama Material'] || row.material_name
          const ratio = row.Ratio || row.ratio
          
          if (bomCode && bomCode.toString().trim() !== '') {
            // Parse ratio as decimal, handle empty/invalid values
            const parsedRatio = parseFloat(ratio) || 0
            
            const bomItem = {
              kode: bomCode.toString().trim(),
              material_code: (materialCode || bomCode).toString().trim(), // Use bomCode if material_code is empty
              nama_material: (materialName || '').toString().trim(),
              ratio: parsedRatio.toString(), // Store as string to match BOMItem interface
            }
            
            acc[productCode].bom.push(bomItem)
          }

          return acc
        }, {})

        const productCodes = Object.keys(groupedData)
        console.log(`Total unique products: ${productCodes.length}`)

        // Check for existing products to avoid duplicates
        // Fetch only product codes (much faster than full records)
        console.log('Fetching existing product codes...')
        const existingCodes = await productPackagingAPI.getAllCodes()
        console.log(`Found ${existingCodes.length} existing products in database`)
        
        const existingCodesSet = new Set(existingCodes)
        const newProducts = productCodes.filter(code => !existingCodesSet.has(code))
        const duplicates = productCodes.filter(code => existingCodesSet.has(code))
        
        if (duplicates.length > 0) {
          console.log(`Found ${duplicates.length} duplicate products (will be skipped):`, duplicates.slice(0, 10))
          setToast({ 
            message: `Found ${duplicates.length} existing products. Importing ${newProducts.length} new products...`, 
            type: 'info' 
          })
        }

        // Insert grouped data with batch processing
        let successCount = 0
        let errorCount = 0
        let skippedCount = duplicates.length
        const errors: string[] = []
        const BATCH_SIZE = 10 // Process 10 items at a time

        for (let i = 0; i < newProducts.length; i += BATCH_SIZE) {
          const batch = newProducts.slice(i, i + BATCH_SIZE)
          
          // Process batch in parallel
          const batchPromises = batch.map(async (productCode, batchIndex) => {
            const product = groupedData[productCode]
            const globalIndex = i + batchIndex
            
            try {
              // Log the first product payload for debugging
              if (globalIndex === 0) {
                console.log('First product payload:', JSON.stringify(product, null, 2))
                console.log('First product BOM details:', product.bom)
              }
              
              console.log(`[${globalIndex + 1}/${newProducts.length}] Importing: ${productCode}, BOM items: ${product.bom.length}`)
              
              // Ensure BOM is properly formatted - send empty array if no BOM items
              const payload = {
                ...product,
                bom: product.bom.length > 0 ? product.bom : [], // Send empty array instead of null
              }
              
              await productPackagingAPI.create(payload)
              return { success: true, productCode }
            } catch (error: any) {
              const errorMsg = `${productCode}: ${error.message || 'Unknown error'}`
              console.error(`Failed to import product ${productCode}:`, error)
              console.error('Product data:', product)
              return { success: false, productCode, error: errorMsg }
            }
          })
          
          // Wait for batch to complete
          const results = await Promise.allSettled(batchPromises)
          
          // Count successes and errors
          results.forEach((result) => {
            if (result.status === 'fulfilled') {
              if (result.value.success) {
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
          
          // Show progress
          setToast({ message: `Imported ${successCount}/${newProducts.length} products...`, type: 'info' })
          
          // Stop if too many errors
          if (errorCount > 100) {
            console.error('Too many errors, stopping import')
            setToast({ message: `Stopped after ${errorCount} errors. Check console.`, type: 'error' })
            break
          }
          
          // Small delay between batches to avoid rate limits
          if (i + BATCH_SIZE < newProducts.length) {
            await new Promise(resolve => setTimeout(resolve, 100))
          }
        }

        setIsImporting(false)
        loadData()
        
        let finalMessage = ''
        if (skippedCount > 0) {
          finalMessage = `Imported ${successCount} new products, skipped ${skippedCount} duplicates`
        } else {
          finalMessage = `Successfully imported ${successCount} products`
        }
        
        if (errorCount > 0) {
          console.log('Import errors:', errors.slice(0, 20)) // Log first 20 errors
          setToast({ 
            message: `${finalMessage}, ${errorCount} failed. Check console for details.`, 
            type: 'error' 
          })
        } else {
          setToast({ message: finalMessage, type: 'success' })
        }
        
        // Reset file input
        e.target.value = ''
      } catch (error: any) {
        console.error('Failed to import:', error)
        setIsImporting(false)
        setToast({ message: `Failed to import: ${error.message}`, type: 'error' })
      }
    }
    reader.readAsArrayBuffer(file)
  }

  const handleOpenDialog = (item?: ProductPackaging) => {
    if (item) {
      setEditingItem(item)
      setFormData({
        bom: item.bom || [],
        product_code: item.product_code,
        product_name: item.product_name,
        pad_code: item.pad_code,
        unit: item.unit,
        category: item.category,
        customer_name: item.customer_name,
        price: item.price,
        harga_beli: item.harga_beli,
      })
    } else {
      setEditingItem(null)
      setFormData({
        bom: [],
        product_code: '',
        product_name: '',
        pad_code: '',
        unit: '',
        category: '',
        customer_name: '',
        price: '',
        harga_beli: '',
      })
    }
    setIsDialogOpen(true)
  }

  const handleCloseDialog = () => {
    setIsDialogOpen(false)
    setEditingItem(null)
    setEditingBOMIndex(null)
    setShowCustomerForm(false)
    setBomFormData({ kode: '', material_code: '', nama_material: '', ratio: '' })
    setCustomerFormData({ customer_code: '', customer_name: '', tax_id: '', email: '', address: '', phone: '' })
  }

  const handleSelectCustomer = (customerCode: string) => {
    if (customerCode === 'new') {
      setShowCustomerForm(true)
      setFormData({ ...formData, customer_name: '' })
      setCustomerFormData({ customer_code: '', customer_name: '', tax_id: '', email: '', address: '', phone: '' })
    } else {
      const customer = customers.find(c => c.customer_code === customerCode)
      if (customer) {
        setShowCustomerForm(false)
        setFormData({ ...formData, customer_name: customer.customer_name })
        setCustomerFormData({
          customer_code: customer.customer_code,
          customer_name: customer.customer_name,
          tax_id: customer.tax_id,
          email: customer.email || '',
          address: customer.address,
          phone: customer.phone,
        })
      }
    }
  }

  const handleSaveCustomer = async () => {
    try {
      // Check if customer exists
      const existingCustomer = customers.find(c => c.customer_code === customerFormData.customer_code)
      if (!existingCustomer && customerFormData.customer_code) {
        await customerAPI.create(customerFormData)
        await loadCustomers()
      }
      setFormData({ ...formData, customer_name: customerFormData.customer_name })
      setShowCustomerForm(false)
    } catch (error: any) {
      console.error('Failed to save customer:', error)
      alert(`Failed to save customer: ${error.message}`)
    }
  }

  const handleAddBOMItem = async () => {
    try {
      // Check if material exists, if not create it
      const existingMaterial = materials.find(m => m.material_code === bomFormData.kode)
      if (!existingMaterial && bomFormData.kode) {
        await materialAPI.create({
          material_code: bomFormData.kode,
          material_name: bomFormData.nama_material,
          unit: 'PCS', // Default unit
          category: 'Material',
          supplier_name: '',
          price: 0,
        })
        // Reload materials
        await loadMaterials()
      }

      if (editingBOMIndex !== null) {
        // Update existing BOM item
        const updatedBOM = [...formData.bom]
        updatedBOM[editingBOMIndex] = bomFormData
        setFormData({ ...formData, bom: updatedBOM })
        setEditingBOMIndex(null)
      } else {
        // Add new BOM item
        setFormData({ ...formData, bom: [...formData.bom, bomFormData] })
      }
      setBomFormData({ kode: '', material_code: '', nama_material: '', ratio: '' })
    } catch (error: any) {
      console.error('Failed to add BOM item:', error)
      alert(`Failed to add BOM item: ${error.message}`)
    }
  }

  const handleSelectMaterial = (materialCode: string) => {
    const material = materials.find(m => m.material_code === materialCode)
    if (material) {
      setBomFormData({
        kode: material.material_code,
        material_code: material.material_code,
        nama_material: material.material_name,
        ratio: bomFormData.ratio,
      })
    }
  }

  const handleEditBOMItem = (index: number) => {
    setBomFormData(formData.bom[index])
    setEditingBOMIndex(index)
  }

  const handleDeleteBOMItem = (index: number) => {
    const updatedBOM = formData.bom.filter((_, i) => i !== index)
    setFormData({ ...formData, bom: updatedBOM })
  }

  const handleCancelBOMEdit = () => {
    setEditingBOMIndex(null)
    setBomFormData({ kode: '', material_code: '', nama_material: '', ratio: '' })
  }

  const handleSave = async () => {
    try {
      const payload = {
        ...formData,
        price: parseFloat(formData.price as string) || 0,
        harga_beli: parseFloat(formData.harga_beli as string) || 0,
      }
      
      if (editingItem) {
        await productPackagingAPI.update(editingItem.id, payload)
      } else {
        await productPackagingAPI.create(payload)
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
        await productPackagingAPI.delete(id)
        loadData()
      } catch (error) {
        console.error('Failed to delete:', error)
        alert('Failed to delete data')
      }
    }
  }

  const handleBulkDelete = async (ids: string[]) => {
    try {
      await productPackagingAPI.bulkDelete(ids)
      setToast({ message: `Successfully deleted ${ids.length} items`, type: 'success' })
      loadData()
    } catch (error: any) {
      console.error('Failed to bulk delete:', error)
      setToast({ message: `Failed to delete: ${error.message}`, type: 'error' })
    }
  }

  return (
    <TableLayout
      title="Product"
      searchBar={
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search by BOM, Product Code, Name, Customer, Category..."
        />
      }
      actions={
        <>
          <select
            value={rowsPerPage}
            onChange={(e) => handleRowsPerPageChange(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm w-24"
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
          onPageChange={handlePageChange}
        />
      }
    >
      <ProductPackagingTable
        data={data}
        onEdit={handleOpenDialog}
        onDelete={handleDelete}
        onBulkDelete={handleBulkDelete}
        isLoading={isLoading}
        rowsPerPage={rowsPerPage}
        startIndex={startIndex}
      />

      <BaseDialog
        isOpen={isDialogOpen}
        title={editingItem ? 'Edit Product' : 'Add Product'}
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
        <div className="space-y-2">{/* Product Info */}
          {/* Product Info */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <h3 className="font-semibold text-sm text-gray-800 mb-1">Product Information</h3>
              <input
                type="text"
                placeholder="Product Code"
                value={formData.product_code}
                onChange={(e) => setFormData({ ...formData, product_code: e.target.value })}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                placeholder="Product Name"
                value={formData.product_name}
                onChange={(e) => setFormData({ ...formData, product_name: e.target.value })}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                placeholder="PAD Code"
                value={formData.pad_code}
                onChange={(e) => setFormData({ ...formData, pad_code: e.target.value })}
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
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="0"
                  value={formData.price}
                  onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                  className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                />
                <input
                  type="number"
                  placeholder="0"
                  value={formData.harga_beli}
                  onChange={(e) => setFormData({ ...formData, harga_beli: e.target.value })}
                  className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {/* Customer Info */}
            <div className="space-y-1.5">
              <h3 className="font-semibold text-sm text-gray-800 mb-1">Customer Information</h3>
              <select
                value={customerFormData.customer_code}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500 bg-white"
              >
                <option value="">Select Customer or Add New</option>
                <option value="new">+ Add New Customer</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.customer_code}>
                    {customer.customer_code} - {customer.customer_name}
                  </option>
                ))}
              </select>
              
              {showCustomerForm && (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    placeholder="Customer Code"
                    value={customerFormData.customer_code}
                    onChange={(e) => setCustomerFormData({ ...customerFormData, customer_code: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                  />
                  <input
                    type="text"
                    placeholder="Customer Name"
                    value={customerFormData.customer_name}
                    onChange={(e) => setCustomerFormData({ ...customerFormData, customer_name: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                  />
                  <input
                    type="text"
                    placeholder="Tax ID (NPWP)"
                    value={customerFormData.tax_id}
                    onChange={(e) => setCustomerFormData({ ...customerFormData, tax_id: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                  />
                  <textarea
                    placeholder="Address"
                    value={customerFormData.address}
                    onChange={(e) => setCustomerFormData({ ...customerFormData, address: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                    rows={1}
                  />
                  <input
                    type="text"
                    placeholder="Phone"
                    value={customerFormData.phone}
                    onChange={(e) => setCustomerFormData({ ...customerFormData, phone: e.target.value })}
                    className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
                  />
                  <button
                    onClick={handleSaveCustomer}
                    className="btn btn-primary text-sm w-full"
                    disabled={!customerFormData.customer_code || !customerFormData.customer_name}
                  >
                    Save Customer
                  </button>
                </div>
              )}
              
              {!showCustomerForm && customerFormData.customer_code && (
                <div className="bg-blue-50 border border-blue-200 p-2 rounded text-sm space-y-1">
                  <div><span className="text-gray-600">Code:</span> <span className="font-medium">{customerFormData.customer_code}</span></div>
                  <div><span className="text-gray-600">Name:</span> <span className="font-medium">{customerFormData.customer_name}</span></div>
                  <div><span className="text-gray-600">Tax ID:</span> <span className="font-medium">{customerFormData.tax_id}</span></div>
                  <div><span className="text-gray-600">Address:</span> <span className="font-medium">{customerFormData.address}</span></div>
                  <div><span className="text-gray-600">Phone:</span> <span className="font-medium">{customerFormData.phone}</span></div>
                </div>
              )}
            </div>
          </div>

          {/* BOM Editor */}
          <div className="border-t pt-2 mt-2">
            <h3 className="font-semibold text-sm text-gray-800 mb-1">BOM Items</h3>
            
            {/* BOM Form */}
            <div className="border border-gray-300 p-2 rounded-lg space-y-2 mb-1">
              <select
                value={bomFormData.kode}
                onChange={(e) => handleSelectMaterial(e.target.value)}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500 bg-white"
              >
                <option value="">Select Material or Enter Manually</option>
                {materials.map((material) => (
                  <option key={material.id} value={material.material_code}>
                    {material.material_code} - {material.material_name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="BOM Kode (or select from dropdown)"
                value={bomFormData.kode}
                onChange={(e) => setBomFormData({ ...bomFormData, kode: e.target.value })}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                placeholder="Material Kode"
                value={bomFormData.material_code}
                onChange={(e) => setBomFormData({ ...bomFormData, material_code: e.target.value })}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                placeholder="Nama Material"
                value={bomFormData.nama_material}
                onChange={(e) => setBomFormData({ ...bomFormData, nama_material: e.target.value })}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                placeholder="Ratio"
                value={bomFormData.ratio}
                onChange={(e) => setBomFormData({ ...bomFormData, ratio: e.target.value })}
                className="w-full px-2 py-1 border rounded text-xs focus:outline-none focus:border-blue-500"
              />
              <div className="flex gap-2">
                <button
                  onClick={handleAddBOMItem}
                  className="btn btn-primary text-sm flex-1"
                  disabled={!bomFormData.kode || !bomFormData.material_code}
                >
                  {editingBOMIndex !== null ? 'Update BOM Item' : 'Add BOM Item'}
                </button>
                {editingBOMIndex !== null && (
                  <button
                    onClick={handleCancelBOMEdit}
                    className="btn btn-secondary text-sm"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>

            {/* BOM List */}
            {formData.bom.length > 0 && (
              <div className="space-y-2">
                {formData.bom.map((item, index) => (
                  <div key={index} className="flex items-center gap-2 p-2 bg-white border rounded text-sm">
                    <div className="flex-1">
                      <div className="font-medium">{item.kode} - {item.material_code}</div>
                      <div className="text-xs text-gray-600">{item.nama_material} (Ratio: {item.ratio})</div>
                    </div>
                    <button
                      onClick={() => handleEditBOMItem(index)}
                      className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteBOMItem(index)}
                      className="px-2 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
            {formData.bom.length === 0 && (
              <div className="text-xs text-gray-500 text-center py-4 bg-gray-50 rounded">
                No BOM items added yet
              </div>
            )}
          </div>
        </div>
      </BaseDialog>

      {/* Import Dialog */}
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
                const fileInput = document.getElementById('import-file-input') as HTMLInputElement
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
            <li>Product Code</li>
            <li>Product Name</li>
            <li>Pad Code</li>
            <li>Kode Ipos (optional)</li>
            <li>Unit</li>
            <li>Category</li>
            <li>Customer Name</li>
            <li>Price</li>
            <li>Buying Price</li>
            <li>BOM Code</li>
            <li>Material Code</li>
            <li>Material Name</li>
            <li>Ratio</li>
          </ul>
          <input
            id="import-file-input"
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
