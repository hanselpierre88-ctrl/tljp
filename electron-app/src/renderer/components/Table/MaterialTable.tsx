import React, { useState } from 'react'
import { Material } from '@/api/material'

interface MaterialTableProps {
  data: Material[]
  onEdit: (item: Material) => void
  onDelete: (id: string) => void
  onBulkDelete?: (ids: string[]) => void
  isLoading?: boolean
  rowsPerPage?: number
  startIndex?: number
}

export const MaterialTable: React.FC<MaterialTableProps> = ({
  data,
  onEdit,
  onDelete,
  onBulkDelete,
  isLoading = false,
  rowsPerPage = 20,
  startIndex = 0,
}) => {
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
              <th className="w-32">MATERIAL CODE</th>
              <th className="w-64">MATERIAL NAME</th>
              <th className="w-20">UNIT</th>
              <th className="w-24">CATEGORY</th>
              <th className="w-48">SUPPLIER NAME</th>
              <th className="w-28">PRICE</th>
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
                <td className="w-32 truncate" title={item.material_code}>{item.material_code}</td>
                <td className="w-64 truncate" title={item.material_name}>{item.material_name}</td>
                <td className="w-20 truncate">{item.unit}</td>
                <td className="w-24 truncate">{item.category}</td>
                <td className="w-48 truncate" title={item.supplier_name}>{item.supplier_name}</td>
                <td className="w-28">Rp {item.price.toLocaleString('id-ID')}</td>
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
