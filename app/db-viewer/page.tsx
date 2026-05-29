'use client'
import { useState, useEffect } from 'react'

export default function DatabaseViewer() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<string>('poles')
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null)

  const fetchDb = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/db-viewer')
      if (!res.ok) throw new Error('Failed to fetch data')
      const json = await res.json()
      setData(json)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDb()
  }, [])

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this pole and all its related cascade data?')) return
    
    try {
      const res = await fetch('/api/db-viewer/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: 'poles', id }),
      })
      
      const responseData = await res.json()
      if (!res.ok) {
        alert(`Error: ${responseData.error || 'Failed to delete row'}`)
      } else {
        // Refresh the database view after successful deletion
        await fetchDb()
      }
    } catch (err: any) {
      alert(`Error: ${err.message}`)
    }
  }

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc'
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc'
    }
    setSortConfig({ key, direction })
  }

  if (loading) return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-8 font-mono">
      <div className="text-blue-400 animate-pulse text-xl">Loading database contents...</div>
    </div>
  )
  
  if (error) return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-8 font-mono">
      <div className="bg-red-900/20 text-red-400 border border-red-800 p-6 rounded-lg shadow-xl">
        <h2 className="text-xl font-bold mb-2">Error</h2>
        <p>{error}</p>
      </div>
    </div>
  )
  
  if (!data || !data.data) return null

  const tables = Object.keys(data.data)
  const activeData = data.data[activeTab] || []
  
  // Sort data logic
  const sortedData = [...activeData]
  if (sortConfig !== null) {
    sortedData.sort((a, b) => {
      const valA = a[sortConfig.key] ?? ''
      const valB = b[sortConfig.key] ?? ''
      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1
      return 0
    })
  }

  const columns = activeData.length > 0 ? Object.keys(activeData[0]) : []

  return (
    <div className="min-h-screen bg-gray-950 text-gray-200 p-6 sm:p-10 font-sans">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Database Viewer</h1>
          <p className="text-sm text-gray-400 mt-1">Explore local SQLite data for the dashboard.</p>
        </div>
        <a 
          href="/" 
          className="text-sm font-medium bg-gray-800 text-gray-300 hover:text-white hover:bg-gray-700 px-4 py-2 rounded-lg transition-colors border border-gray-700 shadow-sm"
        >
          &larr; Back to Dashboard
        </a>
      </div>

      <div className="w-full max-w-[100vw] overflow-x-auto pb-1.5 mb-6 custom-scrollbar">
        <div className="flex gap-2 min-w-max border-b border-gray-800">
          {tables.map(table => (
            <button
              key={table}
              onClick={() => { setActiveTab(table); setSortConfig(null) }}
              className={`px-5 py-2.5 rounded-t-xl font-medium text-sm transition-all focus:outline-none flex items-center gap-2 ${
                activeTab === table 
                  ? 'bg-gray-800 text-blue-400 border border-gray-700 border-b-0 shadow-sm' 
                  : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/50 border border-transparent'
              }`}
            >
              {table}
              <span className={`text-xs px-2 py-0.5 rounded-full ${
                activeTab === table ? 'bg-gray-900 text-blue-500' : 'bg-gray-800/80 text-gray-500'
              }`}>
                {data.summary[table]?.rowCount || 0}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto bg-gray-900 rounded-xl border border-gray-800 shadow-2xl custom-scrollbar">
        {sortedData.length === 0 ? (
          <div className="p-16 text-center">
            <p className="text-gray-500 text-lg">No rows found in the "{activeTab}" table.</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm whitespace-nowrap">
            <thead>
              <tr className="bg-gray-950 border-b border-gray-800">
                {columns.map(col => (
                  <th 
                    key={col} 
                    onClick={() => handleSort(col)}
                    className="px-4 py-3 font-semibold text-gray-400 cursor-pointer hover:bg-gray-800 hover:text-gray-200 select-none border-r border-gray-800 last:border-r-0 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3 font-mono text-[13px]">
                      {col}
                      {sortConfig?.key === col && (
                        <span className="text-blue-500 text-xs">
                          {sortConfig.direction === 'asc' ? '▲' : '▼'}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
                {activeTab === 'poles' && (
                  <th className="px-4 py-3 font-semibold text-gray-400 border-l border-gray-800 bg-gray-950 sticky right-0 z-10 w-28 text-center shadow-[-4px_0_15px_-3px_rgba(0,0,0,0.5)]">
                    ACTIONS
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {sortedData.map((row: any, i: number) => (
                <tr key={i} className="border-b border-gray-800/50 hover:bg-gray-800 transition-colors group">
                  {columns.map(col => (
                    <td key={col} className="px-4 py-3 border-r border-gray-800/50 last:border-r-0 text-gray-300 truncate max-w-[300px]" title={String(row[col] ?? '')}>
                      {row[col] === null ? (
                        <span className="text-gray-600 italic font-mono text-[13px]">NULL</span>
                      ) : (
                        <span className="font-mono text-[13px]">{String(row[col])}</span>
                      )}
                    </td>
                  ))}
                  {activeTab === 'poles' && (
                    <td className="px-4 py-2 border-l border-gray-800/50 bg-[#121826] group-hover:bg-gray-800 sticky right-0 z-10 text-center shadow-[-4px_0_15px_-3px_rgba(0,0,0,0.3)] transition-colors">
                      <button 
                        onClick={() => handleDelete(row.id)}
                        className="bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white border border-red-500/20 hover:border-red-500 px-3 py-1.5 rounded text-xs font-semibold transition-all shadow-sm"
                      >
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Global styles for custom scrollbar within this page */}
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          height: 10px;
          width: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #111827; 
          border-radius: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #374151; 
          border-radius: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #4b5563; 
        }
      `}} />
    </div>
  )
}
