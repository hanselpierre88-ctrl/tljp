import { useState } from 'react'
import { Sidebar } from './Sidebar'

interface MainLayoutProps {
  children?: React.ReactNode
}

export const MainLayout = ({ children }: MainLayoutProps) => {
  const [currentPage, setCurrentPage] = useState('/product')

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar onNavigate={setCurrentPage} currentPage={currentPage} />
      
      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Content Area */}
        <div className="flex-1 overflow-auto">
          <div className="bg-white m-6 rounded-xl shadow-sm border border-gray-200">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
