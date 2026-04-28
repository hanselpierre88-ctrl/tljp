import { useState, useRef, useEffect } from 'react'
import { ChevronDown, X } from 'lucide-react'

interface Option {
  value: string
  label: string
  sublabel?: string
}

interface SearchableSelectProps {
  options: Option[]
  value: string
  onChange: (value: string, option?: Option) => void
  placeholder?: string
  className?: string
}

export const SearchableSelect = ({
  options,
  value,
  onChange,
  placeholder = 'Search...',
  className = '',
}: SearchableSelectProps) => {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const selectedOption = options.find(o => o.value === value)

  const filtered = query.trim()
    ? options.filter(o =>
        o.label.toLowerCase().includes(query.toLowerCase()) ||
        o.value.toLowerCase().includes(query.toLowerCase()) ||
        o.sublabel?.toLowerCase().includes(query.toLowerCase())
      ).slice(0, 50)
    : options.slice(0, 50)

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const handleSelect = (option: Option) => {
    onChange(option.value, option)
    setIsOpen(false)
    setQuery('')
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange('')
    setQuery('')
  }

  const handleOpen = () => {
    setIsOpen(true)
    setQuery('')
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Trigger */}
      <div
        onClick={handleOpen}
        className="w-full px-2 py-1.5 border rounded text-xs bg-white cursor-pointer flex items-center justify-between gap-1 hover:border-blue-400 focus-within:border-blue-500"
      >
        <span className={selectedOption ? 'text-gray-900 truncate' : 'text-gray-400 truncate'}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <div className="flex items-center gap-1 flex-shrink-0">
          {value && (
            <button onClick={handleClear} className="text-gray-400 hover:text-gray-600">
              <X size={12} />
            </button>
          )}
          <ChevronDown size={12} className={`text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </div>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg">
          {/* Search input */}
          <div className="p-2 border-b border-gray-100">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Type to search..."
              className="w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:border-blue-500"
              onClick={e => e.stopPropagation()}
            />
          </div>

          {/* Options list */}
          <ul className="max-h-48 overflow-y-auto">
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-xs text-gray-400">No results found</li>
            ) : (
              filtered.map(option => (
                <li
                  key={option.value}
                  onClick={() => handleSelect(option)}
                  className={`px-3 py-2 text-xs cursor-pointer hover:bg-blue-50 ${
                    option.value === value ? 'bg-blue-100 text-blue-800 font-medium' : 'text-gray-800'
                  }`}
                >
                  <div className="font-medium">{option.label}</div>
                  {option.sublabel && option.sublabel !== option.label && (
                    <div className="text-gray-500 truncate text-xs">{option.sublabel}</div>
                  )}
                </li>
              ))
            )}
          </ul>

          {options.length > 50 && (
            <div className="px-3 py-1.5 border-t border-gray-100 text-xs text-gray-400">
              Showing 50 of {options.length} — type to filter
            </div>
          )}
        </div>
      )}
    </div>
  )
}
