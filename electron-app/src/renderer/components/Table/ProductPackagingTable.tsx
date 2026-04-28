import React, { useState } from 'react'
import { ProductPackaging, BOMItem } from '@/api/productPackaging'

interface ProductPackagingTableProps {
  data: ProductPackaging[]
  onEdit: (item: ProductPackaging) => void
  onDelete: (id: string) => void
  onBulkDelete?: (ids: string[]) => void
  isLoading?: boolean
  rowsPerPage?: number
  startIndex?: number
}

export const ProductPackagingTable: React.FC<ProductPackagingTableProps> = ({
  data,
  onEdit,
  onDelete,
  onBulkDelete,
  isLoading = false,
  rowsPerPage = 20,
  startIndex = 0,
}) => {
  const [showBOMDetail, setShowBOMDetail] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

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

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return
    if (window.confirm(`Delete ${selectedIds.size} selected items?`)) {
      onBulkDelete?.(Array.from(selectedIds))
      setSelectedIds(new Set())
    }
  }

  const allSelected = data.length > 0 && selectedIds.size === data.length
  const someSelected = selectedIds.size > 0 && selectedIds.size < data.length

  if (isLoading) {
    return <div className="text-center py-8">Loading...</div>
  }

  const BOMIndicator = ({ bom, id }: { bom: BOMItem[] | null; id: string }) => {
    const hasBOM = bom && bom.length > 0
    
    return (
      <div className="relative">
        <button
          onClick={() => setShowBOMDetail(showBOMDetail === id ? null : id)}
          className="hover:opacity-80"
          title={hasBOM ? 'Click to view BOM details' : 'No BOM data'}
        >
          <div
            className={`w-4 h-4 rounded-full ${
              hasBOM ? 'bg-green-500' : 'bg-red-500'
            }`}
          />
        </button>
        
        {showBOMDetail === id && hasBOM && (
          <div className="absolute left-0 top-8 z-50 bg-white border border-gray-200 rounded-lg shadow-lg p-4 min-w-[500px]">
            <div className="flex justify-between items-center mb-3">
              <h4 className="font-semibold text-gray-800">BOM Details</h4>
              <button
                onClick={() => setShowBOMDetail(null)}
                className="text-gray-500 hover:text-gray-700"
              >
                ×
              </button>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Kode</th>
                  <th className="text-left py-2">Material Kode</th>
                  <th className="text-left py-2">Nama Material</th>
                  <th className="text-left py-2">Ratio</th>
                </tr>
              </thead>
              <tbody>
                {bom.map((item, idx) => (
                  <tr key={idx} className="border-b">
                    <td className="py-2">{item.kode}</td>
                    <td className="py-2">{item.material_code}</td>
                    <td className="py-2">{item.nama_material}</td>
                    <td className="py-2">{item.ratio}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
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
      <div className="overflow-auto flex-1">
        <table className="table w-full table-fixed">
          <thead className="sticky top-0 z-10 bg-white">
            <tr>
              <th className="w-12">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={input => {
                    if (input) input.indeterminate = someSelected
                  }}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  className="cursor-pointer"
                />
              </th>
              <th className="w-14">NO</th>
              <th className="w-12">BOM</th>
              <th className="w-32">PRODUCT CODE</th>
              <th className="w-64">PRODUCT NAME</th>
              <th className="w-32">PAD CODE</th>
              <th className="w-20">UNIT</th>
              <th className="w-24">CATEGORY</th>
              <th className="w-48">CUSTOMER NAME</th>
              <th className="w-28">PRICE</th>
              <th className="w-28">BUYING PRICE</th>
              <th className="w-28">UPDATED AT</th>
              <th className="w-24">UPDATED BY</th>
              <th className="w-32">ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, index) => (
              <tr key={item.id} className={selectedIds.has(item.id) ? 'bg-blue-50' : ''}>
                <td className="w-12">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(item.id)}
                    onChange={(e) => handleSelectOne(item.id, e.target.checked)}
                    className="cursor-pointer"
                  />
                </td>
                <td className="w-14">{startIndex + index + 1}</td>
                <td className="w-12">
                  <BOMIndicator bom={item.bom} id={item.id} />
                </td>
                <td className="w-32 truncate" title={item.product_code}>{item.product_code}</td>
                <td className="w-64 truncate" title={item.product_name}>{item.product_name}</td>
                <td className="w-32 truncate" title={item.pad_code}>{item.pad_code}</td>
                <td className="w-20 truncate">{item.unit}</td>
                <td className="w-24 truncate">{item.category}</td>
                <td className="w-48 truncate" title={item.customer_name}>{item.customer_name}</td>
                <td className="w-28">Rp {item.price.toLocaleString('id-ID')}</td>
                <td className="w-28">Rp {item.harga_beli.toLocaleString('id-ID')}</td>
                <td className="w-28">{new Date(item.updated_at).toLocaleDateString('id-ID')}</td>
                <td className="w-24 truncate">{item.updated_by}</td>
                <td className="w-32">
                  <div className="flex gap-1">
                    <button
                      onClick={() => onEdit(item)}
                      className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => onDelete(item.id)}
                      className="px-2 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && (
          <div className="text-center py-8 text-gray-500">No data found</div>
        )}
      </div>
    </div>
  )
}
