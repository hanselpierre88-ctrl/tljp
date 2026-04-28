import { useState, useRef } from 'react'
import { ChevronLeft, Package, ShoppingCart, Settings, BarChart3, Menu, Box, UserCheck, Truck, Warehouse, ClipboardList, ShoppingBag, Factory, FileText, RotateCcw, Receipt, CreditCard, Wallet, TrendingUp, TrendingDown, Calculator, BookOpen } from 'lucide-react'

interface MenuItem {
  id: string
  label: string
  icon: React.ReactNode
  path: string
}

interface SidebarProps {
  onNavigate?: (path: string) => void
  currentPage?: string
  allowedModules?: string[]  // undefined = show all (admin)
  currentUser?: { full_name: string; email: string; role: string } | null
  onLogout?: () => void
}

const menuItems: MenuItem[] = [
  { id: 'product', label: 'Product', icon: <Package size={20} />, path: '/product' },
  { id: 'material', label: 'Material', icon: <Box size={20} />, path: '/material' },
  { id: 'customer', label: 'Customer', icon: <UserCheck size={20} />, path: '/customer' },
  { id: 'supplier', label: 'Supplier', icon: <Truck size={20} />, path: '/supplier' },
  { id: 'inventory', label: 'Inventory', icon: <Warehouse size={20} />, path: '/inventory' },
  { id: 'sales', label: 'Sales Order', icon: <ShoppingCart size={20} />, path: '/sales' },
  { id: 'ppic', label: 'PPIC', icon: <ClipboardList size={20} />, path: '/ppic' },
  { id: 'purchasing', label: 'Purchasing', icon: <ShoppingBag size={20} />, path: '/purchasing' },
  { id: 'production', label: 'Production Daily', icon: <Factory size={20} />, path: '/production' },
  { id: 'delivery', label: 'Delivery Note', icon: <FileText size={20} />, path: '/delivery' },
  { id: 'return', label: 'Return', icon: <RotateCcw size={20} />, path: '/return' },
  { id: 'invoice', label: 'Invoice', icon: <Receipt size={20} />, path: '/invoice' },
  { id: 'supplier-payment', label: 'Supplier Payment', icon: <CreditCard size={20} />, path: '/supplier-payment' },
  { id: 'expenses', label: 'Expenses', icon: <Wallet size={20} />, path: '/expenses' },
  { id: 'ar', label: 'AR', icon: <TrendingUp size={20} />, path: '/ar' },
  { id: 'ap', label: 'AP', icon: <TrendingDown size={20} />, path: '/ap' },
  { id: 'tax', label: 'Tax', icon: <Calculator size={20} />, path: '/tax' },
  { id: 'ledger', label: 'Ledger', icon: <BookOpen size={20} />, path: '/ledger' },
  { id: 'report', label: 'Report', icon: <BarChart3 size={20} />, path: '/report' },
  { id: 'settings', label: 'Settings', icon: <Settings size={20} />, path: '/settings' },
]

export const Sidebar = ({ onNavigate, currentPage = '/product', allowedModules, currentUser, onLogout }: SidebarProps) => {
  const [isExpanded, setIsExpanded] = useState(true)
  const [tooltip, setTooltip] = useState<{ label: string; y: number } | null>(null)

  const visibleItems = allowedModules === undefined
    ? menuItems
    : menuItems.filter(item => item.path === '/settings' || allowedModules.includes(item.path))

  const handleMouseEnter = (label: string, e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    setTooltip({ label, y: rect.top + rect.height / 2 })
  }

  return (
    <div
      className={`${
        isExpanded ? 'w-64' : 'w-20'
      } bg-white border-r border-gray-200 transition-all duration-300 ease-in-out flex flex-col shadow-sm`}
    >
        {/* Header */}
        <div className="flex items-center justify-between p-3 border-b border-gray-200">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/tljp.png" alt="TLJP" className="w-9 h-9 object-contain flex-shrink-0 rounded"
              onError={e => { e.currentTarget.style.display='none' }} />
            {isExpanded && (
              <div className="min-w-0">
                <div className="text-xs font-bold text-gray-800 leading-tight truncate">PT. TRIMA LAKSANA</div>
                <div className="text-xs font-bold text-blue-600 leading-tight truncate">JAYA PRATAMA</div>
              </div>
            )}
          </div>
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
          >
            {isExpanded ? (
              <ChevronLeft size={18} className="text-gray-600" />
            ) : (
              <Menu size={18} className="text-gray-600" />
            )}
          </button>
        </div>

        {/* Menu Items */}
        <nav className="flex-1 overflow-y-auto py-4">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              className="relative"
              onMouseEnter={(e) => handleMouseEnter(item.label, e)}
              onMouseLeave={() => setTooltip(null)}
            >
              <button
                onClick={() => onNavigate?.(item.path)}
                className={`w-full flex items-center gap-3 px-4 py-3 text-gray-700 hover:bg-blue-50 transition-colors ${
                  !isExpanded && 'justify-center'
                } ${currentPage === item.path ? 'bg-blue-100 border-r-4 border-blue-600' : ''}`}
              >
                <span className="text-gray-600 flex-shrink-0">{item.icon}</span>
                {isExpanded && (
                  <span className="text-sm font-medium truncate">{item.label}</span>
                )}
              </button>
            </div>
          ))}
        </nav>

        {/* Tooltip — only when collapsed */}
        {tooltip && !isExpanded && (
          <div
            className="fixed z-[9999] pointer-events-none"
            style={{ left: isExpanded ? '272px' : '88px', top: tooltip.y, transform: 'translateY(-50%)' }}
          >
            <div className="bg-gray-900 text-white text-xs px-3 py-1.5 rounded-lg whitespace-nowrap shadow-lg flex items-center gap-1">
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900" />
              {tooltip.label}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="border-t border-gray-200 p-4">
          <div className="flex items-center gap-3 px-2 py-2 text-gray-600 text-sm">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs font-bold">
              {currentUser?.full_name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            {isExpanded && (
              <div className="min-w-0 flex-1">
                <p className="font-medium text-gray-800 truncate text-xs">{currentUser?.full_name || 'User'}</p>
                <p className="text-xs text-gray-500 truncate">{currentUser?.email || ''}</p>
              </div>
            )}
            {isExpanded && onLogout && (
              <button onClick={onLogout} className="text-xs text-gray-400 hover:text-red-500 flex-shrink-0" title="Sign out">⏻</button>
            )}
          </div>
        </div>
    </div>
  )
}
