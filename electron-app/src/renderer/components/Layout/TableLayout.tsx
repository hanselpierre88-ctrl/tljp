import React from 'react'

interface TableLayoutProps {
  children: React.ReactNode
  searchBar?: React.ReactNode
  actions?: React.ReactNode
  pagination?: React.ReactNode
  title?: string
}

export const TableLayout: React.FC<TableLayoutProps> = ({
  children,
  searchBar,
  actions,
  pagination,
  title,
}) => {
  return (
    <div className="flex flex-col h-full p-3">
      {/* Search and Actions Bar */}
      {(title || searchBar || actions) && (
        <div className="flex gap-3 mb-3 flex-shrink-0 items-center">
          {title && <h2 className="text-xl font-bold text-gray-800">{title}</h2>}
          {searchBar && <div className="flex-1 min-w-0">{searchBar}</div>}
          {actions && <div className="flex gap-3">{actions}</div>}
        </div>
      )}

      {/* Table Content */}
      <div className="flex-1 overflow-hidden">{children}</div>

      {/* Pagination */}
      {pagination && <div className="mt-3 flex-shrink-0">{pagination}</div>}
    </div>
  )
}
