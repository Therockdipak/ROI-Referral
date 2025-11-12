'use client'

import { LucideIcon } from 'lucide-react'
import Chart from './Chart'

interface StatCardProps {
  title: string
  value: string
  subtitle?: string
  icon?: LucideIcon
  showChart?: boolean
  chartColor?: string
  className?: string
}

export default function StatCard({ 
  title, 
  value, 
  subtitle, 
  icon: Icon, 
  showChart = true, 
  chartColor = "#31487A",
  className = ""
}: StatCardProps) {
  return (
    <div className={`stat-card ${className}`}>
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-gray-600 text-sm font-medium mb-1">{title}</h3>
          <div className="text-2xl font-bold text-gray-900 mb-1">{value}</div>
          {subtitle && (
            <p className="text-gray-500 text-xs">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className="p-2 bg-hover rounded-lg">
            <Icon size={20} className="" color='#31487A'/>
          </div>
        )}
      </div>
      
      {showChart && (
        <div className="mt-4 hidden md:block">
          <Chart className="h-16" color={chartColor} />
          <div className="text-right text-xs text-gray-400 mt-1">14/08</div>
        </div>
      )}
    </div>
  )
}