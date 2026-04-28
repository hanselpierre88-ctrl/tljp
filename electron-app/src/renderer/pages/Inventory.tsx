import { useState, useEffect } from 'react'
import { InventoryMaterial, InventoryProduct, inventoryAPI } from '@/api/inventory'
import { Material, materialAPI } from '@/api/material'
import { ProductPackaging, productPackagingAPI } from '@/api/productPackaging'
import { customerAPI } from '@/api/customer'
import { supplierAPI } from '@/api/supplier'
import { supabase } from '@/services/supabase'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download, Upload, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'

export const InventoryPage = () => {
  const [activeTab, setActiveTab] = useState<'material' | 'product'>('material')
  const [materialData, setMaterialData] = useState<InventoryMaterial[]>([])
  const [productData, setProductData] = useState<InventoryProduct[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [editingItem, setEditingItem] = useState<any | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  
  const [materials, setMaterials] = useState<Material[]>([])
  const [products, setProducts] = useState<ProductPackaging[]>([])
  
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    supplier_customer: '',
    description: '',
    category: '',
    unit: '',
    price: '' as string | number,
    stock_p1: 0,
    stock_p2: 0,
    receive_po_grn: 0,
    outgoing_production: 0,
    warning_stock: 0,
    return_stock: 0,
  })

  // Helper function to parse Indonesian price format
  const parseIndonesianPrice = (value: any): number => {
    if (!value) return 0
    
    // Convert to string and remove "Rp" and whitespace
    let str = value.toString().trim()
    str = str.replace(/Rp\s*/gi, '').trim()
    
    // Check if it uses Indonesian format (dot as thousand separator, comma as decimal)
    // Example: "8.250" or "8.250,50" or "197.500"
    const hasCommaDecimal = str.includes(',')
    const hasDotThousand = str.includes('.')
    
    if (hasCommaDecimal) {
      // Indonesian format: 8.250,50 -> remove dots, replace comma with dot
      str = str.replace(/\./g, '').replace(',', '.')
    } else if (hasDotThousand) {
      // Could be either:
      // - Indonesian thousand separator: 8.250 -> 8250
      // - US decimal: 8.25 -> 8.25
      // Check if there are multiple dots or if the decimal part has more than 2 digits
      const parts = str.split('.')
      if (parts.length > 2 || (parts.length === 2 && parts[1].length > 2)) {
        // Indonesian format: remove all dots
        str = str.replace(/\./g, '')
      }
      // Otherwise keep as is (US format)
    }
    
    // Remove any remaining non-numeric characters except dot and minus
    str = str.replace(/[^0-9.-]/g, '')
    
    const result = parseFloat(str) || 0
    console.log(`Price parsing: "${value}" -> "${str}" -> ${result}`)
    return result
  }

  useEffect(() => {
    loadData()
    loadMaterials()
    loadProducts()
  }, [activeTab, currentPage, rowsPerPage, searchQuery])

  useEffect(() => {
    setCurrentPage(1) // Reset to page 1 when switching tabs
  }, [activeTab])

  const data = activeTab === 'material' ? materialData : productData
  const totalPages = Math.ceil(totalItems / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, totalItems)

  const loadMaterials = async () => {
    try {
      const result = await materialAPI.getAllForImport()
      setMaterials(result)
    } catch (error) {
      console.error('Failed to load materials:', error)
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

  const loadData = async () => {
    try {
      setIsLoading(true)
      
      let result
      if (activeTab === 'material') {
        if (searchQuery.trim() === '') {
          result = await inventoryAPI.getMaterialInventory(currentPage, rowsPerPage)
        } else {
          result = await inventoryAPI.searchMaterialInventory(searchQuery, currentPage, rowsPerPage)
        }
        setMaterialData(result.data)
        setTotalItems(result.total)
      } else {
        if (searchQuery.trim() === '') {
          result = await inventoryAPI.getProductInventory(currentPage, rowsPerPage)
        } else {
          result = await inventoryAPI.searchProductInventory(searchQuery, currentPage, rowsPerPage)
        }
        setProductData(result.data)
        setTotalItems(result.total)
      }
    } catch (error) {
      console.error('Failed to load data:', error)
      setToast({ message: 'Failed to load data', type: 'error' })
    } finally {
      setIsLoading(false)
    }
  }

  const handleOpenDialog = (item?: any) => {
    if (item) {
      setEditingItem(item)
      if (activeTab === 'material') {
        setFormData({
          code: item.material_code,
          name: item.material_name,
          supplier_customer: item.supplier_name,
          description: item.description,
          category: item.category,
          unit: item.unit,
          price: item.price,
          stock_p1: item.stock_p1,
          stock_p2: item.stock_p2,
          receive_po_grn: item.receive_po_grn,
          outgoing_production: item.outgoing_production,
          warning_stock: item.warning_stock,
          return_stock: item.return_stock,
        })
      } else {
        setFormData({
          code: item.product_code,
          name: item.product_name,
          supplier_customer: item.customer_name,
          description: item.description,
          category: item.category,
          unit: item.unit,
          price: item.price,
          stock_p1: item.stock_p1,
          stock_p2: item.stock_p2,
          receive_po_grn: item.receive_po_grn,
          outgoing_production: item.outgoing_production,
          warning_stock: item.warning_stock,
          return_stock: item.return_stock,
        })
      }
    } else {
      setEditingItem(null)
      setFormData({
        code: '',
        name: '',
        supplier_customer: '',
        description: '',
        category: '',
        unit: '',
        price: '',
        stock_p1: 0,
        stock_p2: 0,
        receive_po_grn: 0,
        outgoing_production: 0,
        warning_stock: 0,
        return_stock: 0,
      })
    }
    setIsDialogOpen(true)
  }

  const handleSelectCode = (code: string) => {
    if (activeTab === 'material') {
      const material = materials.find(m => m.material_code === code)
      if (material) {
        setFormData({
          ...formData,
          code: material.material_code,
          name: material.material_name,
          supplier_customer: material.supplier_name,
          category: material.category,
          unit: material.unit,
          price: material.price,
        })
      }
    } else {
      const product = products.find(p => p.product_code === code)
      if (product) {
        setFormData({
          ...formData,
          code: product.product_code,
          name: product.product_name,
          supplier_customer: product.customer_name,
          category: product.category,
          unit: product.unit,
          price: product.price,
        })
      }
    }
  }

  const handleSave = async () => {
    try {
      const payload = {
        ...formData,
        price: parseFloat(formData.price as string) || 0,
      }
      
      if (activeTab === 'material') {
        // Check if material exists, if not create it
        let material = materials.find(m => m.material_code === payload.code)
        if (!material) {
          console.log(`Material ${payload.code} not found, creating...`)
          material = await materialAPI.create({
            material_code: payload.code,
            material_name: payload.name,
            supplier_name: payload.supplier_customer,
            category: payload.category,
            unit: payload.unit,
            price: payload.price,
          })
          materials.push(material)
        }
        
        const materialPayload = {
          material_code: payload.code,
          material_name: payload.name,
          supplier_name: payload.supplier_customer,
          description: payload.description,
          category: payload.category,
          unit: payload.unit,
          price: payload.price,
          stock_p1: payload.stock_p1,
          stock_p2: payload.stock_p2,
          receive_po_grn: payload.receive_po_grn,
          outgoing_production: payload.outgoing_production,
          warning_stock: payload.warning_stock,
          return_stock: payload.return_stock,
        }
        
        if (editingItem) {
          await inventoryAPI.updateMaterialInventory(editingItem.id, materialPayload)
        } else {
          await inventoryAPI.createMaterialInventory(materialPayload)
        }
      } else {
        // Check if product exists, if not create it
        let product = products.find(p => p.product_code === payload.code)
        if (!product) {
          console.log(`Product ${payload.code} not found, creating...`)
          product = await productPackagingAPI.create({
            product_code: payload.code,
            product_name: payload.name,
            pad_code: '',
            unit: payload.unit,
            category: payload.category,
            customer_name: payload.supplier_customer,
            price: payload.price,
            harga_beli: 0,
            bom: [],
          })
          products.push(product)
        }
        
        const productPayload = {
          product_code: payload.code,
          product_name: payload.name,
          customer_name: payload.supplier_customer,
          description: payload.description,
          category: payload.category,
          unit: payload.unit,
          price: payload.price,
          stock_p1: payload.stock_p1,
          stock_p2: payload.stock_p2,
          receive_po_grn: payload.receive_po_grn,
          outgoing_production: payload.outgoing_production,
          warning_stock: payload.warning_stock,
          return_stock: payload.return_stock,
        }
        
        if (editingItem) {
          await inventoryAPI.updateProductInventory(editingItem.id, productPayload)
        } else {
          await inventoryAPI.createProductInventory(productPayload)
        }
      }
      
      setIsDialogOpen(false)
      setEditingItem(null)
      loadData()
      setToast({ message: 'Saved successfully', type: 'success' })
    } catch (error: any) {
      console.error('Failed to save:', error)
      setToast({ message: `Failed to save: ${error.message}`, type: 'error' })
    }
  }

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure?')) {
      try {
        if (activeTab === 'material') {
          await inventoryAPI.deleteMaterialInventory(id)
        } else {
          await inventoryAPI.deleteProductInventory(id)
        }
        loadData()
        setToast({ message: 'Deleted successfully', type: 'success' })
      } catch (error: any) {
        console.error('Failed to delete:', error)
        setToast({ message: `Failed to delete: ${error.message}`, type: 'error' })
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
    if (window.confirm(`Delete ${selectedIds.size} selected items?`)) {
      try {
        if (activeTab === 'material') {
          await inventoryAPI.bulkDeleteMaterialInventory(Array.from(selectedIds))
        } else {
          await inventoryAPI.bulkDeleteProductInventory(Array.from(selectedIds))
        }
        setSelectedIds(new Set())
        loadData()
        setToast({ message: 'Deleted successfully', type: 'success' })
      } catch (error: any) {
        console.error('Failed to bulk delete:', error)
        setToast({ message: `Failed to delete: ${error.message}`, type: 'error' })
      }
    }
  }

  const handleExportExcel = async () => {
    try {
      setToast({ message: 'Preparing export...', type: 'info' })
      const allData = activeTab === 'material'
        ? await inventoryAPI.exportAllMaterial(searchQuery.trim() || undefined)
        : await inventoryAPI.exportAllProduct(searchQuery.trim() || undefined)

      const exportData = allData.map((item, index) => {
        if (activeTab === 'material') {
          const m = item as InventoryMaterial
          return {
            'NO': index + 1,
            'Supplier Name': m.supplier_name,
            'Material Code': m.material_code,
            'Description': m.material_name,
            'Category': m.category,
            'Unit': m.unit,
            'Price': m.price,
            'Stock P1': m.stock_p1,
            'Stock P2': m.stock_p2,
            'Receive (PO/GRN)': m.receive_po_grn,
            'Outgoing (Production)': m.outgoing_production,
            'Warning': m.warning_stock,
            'Return': m.return_stock,
            'Total': m.total_stock,
          }
        } else {
          const p = item as InventoryProduct
          return {
            'NO': index + 1,
            'Customer Name': p.customer_name,
            'Product Code': p.product_code,
            'Description': p.product_name,
            'Category': p.category,
            'Unit': p.unit,
            'Price': p.price,
            'Stock P1': p.stock_p1,
            'Stock P2': p.stock_p2,
            'Receive (PO/GRN)': p.receive_po_grn,
            'Outgoing (Production)': p.outgoing_production,
            'Warning': p.warning_stock,
            'Return': p.return_stock,
            'Total': p.total_stock,
          }
        }
      })
      const ws = XLSX.utils.json_to_sheet(exportData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, activeTab === 'material' ? 'Material Inventory' : 'Product Inventory')
      XLSX.writeFile(wb, `inventory_${activeTab}_${new Date().toISOString().split('T')[0]}.xlsx`)
      setToast({ message: `Exported ${allData.length} records`, type: 'success' })
    } catch (error: any) {
      setToast({ message: `Export failed: ${error.message}`, type: 'error' })
    }
  }

  const handleDownloadTemplate = () => {
    if (activeTab === 'material') {
      const template = [{
        'CODE ITEM': 'MTRL-00001',
        'DESCRIPTION/NAMA ITEM': 'SHEET 53 X 35 CM K135/M110 E/F NETTO',
        'STOCK P1': 434150,
        'STOCK P2': 0,
        'RECEIVE (DARI PO/GRN)': 0,
        'OUTGOING (UNTUK PRODUKSI)': 0,
        'WARNING': 0,
        'RETURN': 0,
      }]
      const ws = XLSX.utils.json_to_sheet(template)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Template')
      XLSX.writeFile(wb, 'inventory_material_template.xlsx')
    } else {
      const template = [{
        'Code Item': 'IMP3571',
        'Description': 'PAKU KELING PIN 15 MM HITAM',
        'Stock P1': 147200,
        'Stock P2': 0,
        'Receive': 0,
        'Outgoing': 0,
        'Return': 0,
      }]
      const ws = XLSX.utils.json_to_sheet(template)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Template')
      XLSX.writeFile(wb, 'inventory_product_template.xlsx')
    }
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

        let successCount = 0
        let errorCount = 0
        const errors: string[] = []
        const BATCH_SIZE = 10

        const validRows = jsonData.filter(row => {
          const code = activeTab === 'material' 
            ? (row['CODE ITEM'] || row['Material Code'] || row.material_code || row.code_item)
            : (row['Code Item'] || row['Product Code'] || row.product_code || row.code_item)
          return code && code.toString().trim() !== ''
        })

        for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
          const batch = validRows.slice(i, i + BATCH_SIZE)
          
          const batchPromises = batch.map(async (row, batchIndex) => {
            const globalIndex = i + batchIndex
            
            try {
              if (activeTab === 'material') {
                const materialCode = (row['CODE ITEM'] || row['Material Code'] || row.material_code || row.code_item || '').toString().trim()
                let material = materials.find(m => m.material_code === materialCode)
                
                // If material not found, create it first
                if (!material) {
                  console.log(`Material ${materialCode} not found, creating...`)
                  try {
                    const supplierName = row['SUPPLIER NAME'] || row['Supplier Name'] || row.supplier_name || ''
                    const materialName = row['DESCRIPTION/NAMA ITEM'] || row['Description'] || row.description || materialCode
                    const category = row['KATEGORI'] || row['Category'] || row.category || 'Material'
                    const unit = row['SATUAN/UOM'] || row['Unit'] || row.unit || 'PCS'
                    const price = parseIndonesianPrice(row['PRICE'] || row['Price'] || row.price || 0)
                    
                    // Auto-create supplier if not exists
                    if (supplierName) {
                      const { data: existingSuppliers } = await supabase
                        .from('supplier')
                        .select('supplier_code')
                        .eq('supplier_name', supplierName)
                        .limit(1)
                      
                      if (!existingSuppliers || existingSuppliers.length === 0) {
                        console.log(`Supplier ${supplierName} not found, creating...`)
                        await supplierAPI.create({
                          supplier_code: `SUPP-${Date.now()}`,
                          supplier_name: supplierName,
                          tax_id: '',
                          email: '',
                          address: '',
                          phone: '',
                        })
                      }
                    }
                    
                    const newMaterial = await materialAPI.create({
                      material_code: materialCode,
                      material_name: materialName,
                      supplier_name: supplierName,
                      category: category,
                      unit: unit,
                      price: price,
                    })
                    material = newMaterial
                    materials.push(newMaterial) // Add to cache
                  } catch (createError: any) {
                    return { success: false, code: materialCode, error: `Failed to create material ${materialCode}: ${createError.message}` }
                  }
                }

                console.log(`[${globalIndex + 1}/${validRows.length}] Importing: ${materialCode}`)
                
                // Parse stock values - handle both number and string formats
                const parseStock = (val: any) => {
                  if (!val) return 0
                  const str = val.toString().replace(/[^0-9-]/g, '')
                  return parseInt(str) || 0
                }

                const stockPayload = {
                  material_code: materialCode,
                  material_name: material.material_name,
                  supplier_name: material.supplier_name,
                  description: row['DESCRIPTION/NAMA ITEM'] || row['Description'] || row.description || '',
                  category: material.category,
                  unit: material.unit,
                  price: material.price,
                  stock_p1: parseStock(row['STOCK P1'] || row['Stock P1'] || row.stock_p1),
                  stock_p2: parseStock(row['STOCK P2'] || row['Stock P2'] || row.stock_p2),
                  receive_po_grn: parseStock(row['RECEIVE (DARI PO/GRN)'] || row['Receive'] || row.receive || 0),
                  outgoing_production: parseStock(row['OUTGOING (UNTUK PRODUKSI)'] || row['Outgoing'] || row.outgoing || 0),
                  warning_stock: parseStock(row['WARNING'] || row['Warning'] || row.warning || 0),
                  return_stock: parseStock(row['RETURN'] || row['Return'] || row.return || 0),
                }

                // Check if inventory record already exists (for SO/upsert)
                const { data: existingInv } = await supabase
                  .from('inventory_material')
                  .select('id')
                  .eq('material_code', materialCode)
                  .limit(1)

                if (existingInv && existingInv.length > 0) {
                  await inventoryAPI.updateMaterialInventory(existingInv[0].id, stockPayload)
                } else {
                  await inventoryAPI.createMaterialInventory(stockPayload)
                }
                return { success: true, code: materialCode }
              } else {
                const productCode = (row['Code Item'] || row['Product Code'] || row.product_code || row.code_item || '').toString().trim()
                let product = products.find(p => p.product_code === productCode)
                
                // If product not found, create it first
                if (!product) {
                  console.log(`Product ${productCode} not found, creating...`)
                  try {
                    const customerName = row['Customer'] || row['Customer Name'] || row.customer_name || row.customer || ''
                    const productName = row['Description'] || row.description || productCode
                    const category = row['Kategori'] || row['Category'] || row.category || 'Product'
                    const unit = row['Satuan'] || row['Unit'] || row.unit || 'PCS'
                    const price = parseIndonesianPrice(row['Harga'] || row['Price'] || row.price || 0)
                    
                    // Auto-create customer if not exists
                    if (customerName) {
                      const { data: existingCustomers } = await supabase
                        .from('customer')
                        .select('customer_code')
                        .eq('customer_name', customerName)
                        .limit(1)
                      
                      if (!existingCustomers || existingCustomers.length === 0) {
                        console.log(`Customer ${customerName} not found, creating...`)
                        await customerAPI.create({
                          customer_code: `CUST-${Date.now()}`,
                          customer_name: customerName,
                          tax_id: '',
                          email: '',
                          address: '',
                          phone: '',
                        })
                      }
                    }
                    
                    const newProduct = await productPackagingAPI.create({
                      product_code: productCode,
                      product_name: productName,
                      pad_code: '',
                      unit: unit,
                      category: category,
                      customer_name: customerName,
                      price: price,
                      harga_beli: 0,
                      bom: [],
                    })
                    product = newProduct
                    products.push(newProduct) // Add to cache
                  } catch (createError: any) {
                    return { success: false, code: productCode, error: `Failed to create product ${productCode}: ${createError.message}` }
                  }
                }

                console.log(`[${globalIndex + 1}/${validRows.length}] Importing: ${productCode}`)
                
                // Parse stock values
                const parseStockP = (val: any) => {
                  if (!val) return 0
                  const str = val.toString().replace(/[^0-9-]/g, '')
                  return parseInt(str) || 0
                }

                const productStockPayload = {
                  product_code: productCode,
                  product_name: product!.product_name,
                  customer_name: product!.customer_name,
                  description: row['Description'] || row.description || '',
                  category: product!.category,
                  unit: product!.unit,
                  price: product!.price,
                  stock_p1: parseStockP(row['Stock P1'] || row.stock_p1),
                  stock_p2: parseStockP(row['Stock P2'] || row.stock_p2),
                  receive_po_grn: parseStockP(row['Receive'] || row.receive || 0),
                  outgoing_production: parseStockP(row['Outgoing'] || row.outgoing || 0),
                  warning_stock: parseStockP(row['Warning'] || row.warning || 0),
                  return_stock: parseStockP(row['Return'] || row.return || 0),
                }

                // Upsert: update if exists, create if not (supports Stock Opname)
                const { data: existingInvProduct } = await supabase
                  .from('inventory_product')
                  .select('id')
                  .eq('product_code', productCode)
                  .limit(1)

                if (existingInvProduct && existingInvProduct.length > 0) {
                  await inventoryAPI.updateProductInventory(existingInvProduct[0].id, productStockPayload)
                } else {
                  await inventoryAPI.createProductInventory(productStockPayload)
                }
                return { success: true, code: productCode }
              }
            } catch (error: any) {
              const code = activeTab === 'material' 
                ? (row['CODE ITEM'] || row['Material Code'] || row.material_code || row.code_item)
                : (row['Code Item'] || row['Product Code'] || row.product_code || row.code_item)
              const errorMsg = `${code}: ${error.message || 'Unknown error'}`
              console.error(`Failed to import:`, error)
              return { success: false, code, error: errorMsg }
            }
          })
          
          const results = await Promise.allSettled(batchPromises)
          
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
          
          setToast({ message: `Imported ${successCount}/${validRows.length} items...`, type: 'info' })
          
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
        
        if (errorCount > 0) {
          console.log('Import errors:', errors.slice(0, 20))
          setToast({ 
            message: `Imported ${successCount} items, ${errorCount} failed. Check console for details.`, 
            type: 'error' 
          })
        } else {
          setToast({ message: `Successfully imported ${successCount} items`, type: 'success' })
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
      title="Inventory"
      searchBar={
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder={`Search by ${activeTab === 'material' ? 'Material Code, Name, Supplier' : 'Product Code, Name, Customer'}...`}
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
      {/* Tabs */}
      <div className="flex gap-2 mb-4 border-b">
        <button
          onClick={() => { setActiveTab('material'); setSelectedIds(new Set()); }}
          className={`px-4 py-2 font-medium ${activeTab === 'material' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-600'}`}
        >
          Material Inventory
        </button>
        <button
          onClick={() => { setActiveTab('product'); setSelectedIds(new Set()); }}
          className={`px-4 py-2 font-medium ${activeTab === 'product' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-600'}`}
        >
          Product Inventory
        </button>
      </div>

      {selectedIds.size > 0 && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center justify-between">
          <span className="text-sm text-blue-800">
            {selectedIds.size} item{selectedIds.size > 1 ? 's' : ''} selected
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
              <th className="w-40">{activeTab === 'material' ? 'SUPPLIER NAME' : 'CUSTOMER NAME'}</th>
              <th className="w-32">{activeTab === 'material' ? 'MATERIAL CODE' : 'PRODUCT CODE'}</th>
              <th className="w-64">DESCRIPTION</th>
              <th className="w-24">CATEGORY</th>
              <th className="w-16">UNIT</th>
              <th className="w-24">PRICE</th>
              <th className="w-20">STOCK P1</th>
              <th className="w-20">STOCK P2</th>
              <th className="w-24">RECEIVE</th>
              <th className="w-24">OUTGOING</th>
              <th className="w-20">WARNING</th>
              <th className="w-20">RETURN</th>
              <th className="w-20">TOTAL</th>
              <th className="w-32">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => {
              const materialItem = activeTab === 'material' ? item as InventoryMaterial : null
              const productItem = activeTab === 'product' ? item as InventoryProduct : null
              
              return (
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
                <td className="w-40 truncate" title={activeTab === 'material' ? materialItem?.supplier_name : productItem?.customer_name}>
                  {activeTab === 'material' ? materialItem?.supplier_name : productItem?.customer_name}
                </td>
                <td className="w-32 truncate" title={activeTab === 'material' ? materialItem?.material_code : productItem?.product_code}>
                  {activeTab === 'material' ? materialItem?.material_code : productItem?.product_code}
                </td>
                <td className="w-64 truncate" title={activeTab === 'material' ? materialItem?.material_name : productItem?.product_name}>
                  {activeTab === 'material' ? materialItem?.material_name : productItem?.product_name}
                </td>
                <td className="w-24 truncate">{item.category}</td>
                <td className="w-16">{item.unit}</td>
                <td className="w-24 text-right">Rp {item.price?.toLocaleString('id-ID')}</td>
                <td className="w-20 text-right">{item.stock_p1}</td>
                <td className="w-20 text-right">{item.stock_p2}</td>
                <td className="w-24 text-right">{item.receive_po_grn}</td>
                <td className="w-24 text-right">{item.outgoing_production}</td>
                <td className="w-20 text-right">{item.warning_stock}</td>
                <td className="w-20 text-right">{item.return_stock}</td>
                <td className="w-20 text-right font-semibold">{item.total_stock}</td>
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
              )
            })}
            {Array(Math.max(0, rowsPerPage - data.length)).fill(null).map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-8">
                <td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>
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
        title={editingItem ? `Edit ${activeTab === 'material' ? 'Material' : 'Product'} Inventory` : `Add ${activeTab === 'material' ? 'Material' : 'Product'} Inventory`}
        onClose={() => { setIsDialogOpen(false); setEditingItem(null); }}
        maxWidth="max-w-4xl"
        actions={
          <>
            <button onClick={() => { setIsDialogOpen(false); setEditingItem(null); }} className="btn btn-secondary">Cancel</button>
            <button onClick={handleSave} className="btn btn-primary">Save</button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <h3 className="font-semibold text-sm text-gray-800">Basic Information</h3>
            <select
              value={formData.code}
              onChange={(e) => handleSelectCode(e.target.value)}
              className="w-full px-2 py-1 border rounded text-xs"
            >
              <option value="">Select {activeTab === 'material' ? 'Material' : 'Product'} Code or Enter Manually</option>
              {activeTab === 'material' ? (
                materials.map((m) => (
                  <option key={m.id} value={m.material_code}>
                    {m.material_code} - {m.material_name}
                  </option>
                ))
              ) : (
                products.map((p) => (
                  <option key={p.id} value={p.product_code}>
                    {p.product_code} - {p.product_name}
                  </option>
                ))
              )}
            </select>
            <input type="text" placeholder="Code" value={formData.code} onChange={(e) => setFormData({ ...formData, code: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="text" placeholder="Name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="text" placeholder={activeTab === 'material' ? 'Supplier Name' : 'Customer Name'} value={formData.supplier_customer} onChange={(e) => setFormData({ ...formData, supplier_customer: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="text" placeholder="Description" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input type="text" placeholder="Category" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
              <input type="text" placeholder="Unit" value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
            </div>
            <input type="number" placeholder="Price" value={formData.price} onChange={(e) => setFormData({ ...formData, price: e.target.value })} className="w-full px-2 py-1 border rounded text-xs" />
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-sm text-gray-800">Stock Information</h3>
            <input type="number" placeholder="Stock P1" value={formData.stock_p1} onChange={(e) => setFormData({ ...formData, stock_p1: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="number" placeholder="Stock P2" value={formData.stock_p2} onChange={(e) => setFormData({ ...formData, stock_p2: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="number" placeholder="Receive (PO/GRN)" value={formData.receive_po_grn} onChange={(e) => setFormData({ ...formData, receive_po_grn: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="number" placeholder="Outgoing (Production)" value={formData.outgoing_production} onChange={(e) => setFormData({ ...formData, outgoing_production: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="number" placeholder="Warning Stock" value={formData.warning_stock} onChange={(e) => setFormData({ ...formData, warning_stock: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
            <input type="number" placeholder="Return Stock" value={formData.return_stock} onChange={(e) => setFormData({ ...formData, return_stock: parseInt(e.target.value) || 0 })} className="w-full px-2 py-1 border rounded text-xs" />
            <div className="bg-blue-50 border border-blue-200 p-2 rounded">
              <div className="text-sm font-semibold">Total Stock: {formData.stock_p1 + formData.stock_p2 + formData.receive_po_grn - formData.outgoing_production + formData.return_stock}</div>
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
            <button onClick={handleDownloadTemplate} className="btn btn-secondary flex items-center gap-2">
              <FileDown size={18} /> Download Template
            </button>
            <button onClick={() => setIsImportDialogOpen(false)} className="btn btn-secondary">Cancel</button>
            <button
              onClick={() => {
                const fileInput = document.getElementById('inventory-import-file-input') as HTMLInputElement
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
          <p className="text-sm text-gray-600">
            Upload an Excel file (.xlsx) with columns: 
            {activeTab === 'material' 
              ? ' CODE ITEM, STOCK P1, STOCK P2, RECEIVE (DARI PO/GRN), OUTGOING (UNTUK PRODUKSI), WARNING, RETURN, DESCRIPTION/NAMA ITEM (optional)'
              : ' Code Item, Stock P1, Stock P2, Receive, Outgoing, Return, Description (optional)'}
          </p>
          <input 
            id="inventory-import-file-input"
            type="file" 
            accept=".xlsx,.xls" 
            className="w-full px-3 py-2 border rounded-lg" 
          />
        </div>
      </BaseDialog>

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
