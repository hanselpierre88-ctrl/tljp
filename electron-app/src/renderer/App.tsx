import { useState, useEffect } from 'react'
import { ProductPackagingPage } from './pages/ProductPackaging'
import { MaterialPage } from './pages/Material'
import { CustomerPage } from './pages/Customer'
import { SupplierPage } from './pages/Supplier'
import { InventoryPage } from './pages/Inventory'
import { SalesOrderPage } from './pages/SalesOrder'
import { PPICPage } from './pages/PPIC'
import { PurchasingPage } from './pages/Purchasing'
import { ProductionDailyPage } from './pages/ProductionDaily'
import { DeliveryNotePage } from './pages/DeliveryNote'
import { ReturnPage } from './pages/Return'
import { InvoicePage } from './pages/Invoice'
import { SupplierPaymentPage } from './pages/SupplierPayment'
import { ExpensesPage } from './pages/Expenses'
import { ARPage } from './pages/AR'
import { APPage } from './pages/AP'
import { TaxPage } from './pages/Tax'
import { LedgerPage } from './pages/Ledger'
import { ReportPage } from './pages/Report'
import { SettingsPage } from './pages/Settings'
import { LoginPage } from './pages/Login'
import { Sidebar } from './components/Layout/Sidebar'
import { authAPI, activityLogAPI, AppUser } from '@/api/auth'
import './styles/globals.css'

function App() {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null)
  const [isAuthLoading, setIsAuthLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(() => localStorage.getItem('lastPage') || '/product')
  const [currentBg, setCurrentBg] = useState(() => localStorage.getItem('appBg') || '#f8fafc')

  useEffect(() => {
    checkAuth()
  }, [])

  const checkAuth = async () => {
    try {
      const user = await authAPI.getCurrentUser()
      setCurrentUser(user)
      if (user) {
        const saved = localStorage.getItem('lastPage') || '/product'
        const canAccess = user.role === 'admin' || (user.allowed_modules || []).includes(saved)
        if (canAccess) {
          setCurrentPage(saved)
        } else if (user.role !== 'admin' && user.allowed_modules?.length > 0) {
          setCurrentPage(user.allowed_modules[0])
          localStorage.setItem('lastPage', user.allowed_modules[0])
        }
      }
    } catch { setCurrentUser(null) }
    finally { setIsAuthLoading(false) }
  }

  const handleLogin = async () => {
    const user = await authAPI.getCurrentUser()
    setCurrentUser(user)
    if (user) {
      await activityLogAPI.log('LOGIN', 'auth', `${user.full_name} signed in`)
      // Restore last page if accessible, else use first allowed module
      const saved = localStorage.getItem('lastPage') || '/product'
      const canAccess = user.role === 'admin' || (user.allowed_modules || []).includes(saved)
      if (canAccess) {
        setCurrentPage(saved)
      } else if (user.role !== 'admin' && user.allowed_modules?.length > 0) {
        setCurrentPage(user.allowed_modules[0])
        localStorage.setItem('lastPage', user.allowed_modules[0])
      }
    }
  }

  const handleLogout = async () => {
    if (currentUser) await activityLogAPI.log('LOGOUT', 'auth', `${currentUser.full_name} signed out`)
    await authAPI.signOut()
    localStorage.removeItem('lastPage')
    setCurrentUser(null)
  }

  const handleNavigate = (path: string) => {
    if (!currentUser) return
    if (currentUser.role === 'admin' || (currentUser.allowed_modules || []).includes(path)) {
      setCurrentPage(path)
      localStorage.setItem('lastPage', path)
    }
  }

  const allowedModules = currentUser?.role === 'admin'
    ? undefined  // undefined = show all
    : currentUser?.allowed_modules || []

  if (isAuthLoading) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-400">Loading...</div>
  }

  if (!currentUser) {
    return <LoginPage onLogin={handleLogin} />
  }

  const renderPage = () => {
    switch (currentPage) {
      case '/product': return <ProductPackagingPage />
      case '/material': return <MaterialPage />
      case '/customer': return <CustomerPage />
      case '/supplier': return <SupplierPage />
      case '/inventory': return <InventoryPage />
      case '/sales': return <SalesOrderPage />
      case '/ppic': return <PPICPage />
      case '/purchasing': return <PurchasingPage />
      case '/production': return <ProductionDailyPage />
      case '/delivery': return <DeliveryNotePage />
      case '/return': return <ReturnPage />
      case '/invoice': return <InvoicePage />
      case '/supplier-payment': return <SupplierPaymentPage />
      case '/expenses': return <ExpensesPage />
      case '/ar': return <ARPage />
      case '/ap': return <APPage />
      case '/tax': return <TaxPage />
      case '/ledger': return <LedgerPage />
      case '/report': return <ReportPage />
      case '/settings': return <SettingsPage currentUser={currentUser} onThemeChange={setCurrentBg} />
      default: return <ProductPackagingPage />
    }
  }

  return (
    <div className="flex h-screen" style={{ backgroundColor: currentBg }} id="app-root">
      <Sidebar
        onNavigate={handleNavigate}
        currentPage={currentPage}
        allowedModules={allowedModules}
        currentUser={currentUser}
        onLogout={handleLogout}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-auto p-4">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-full">
            {renderPage()}
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
