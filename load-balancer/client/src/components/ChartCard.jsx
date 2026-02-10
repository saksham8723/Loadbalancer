import React, { useEffect, useRef } from 'react'
import { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js'

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend)

export default function ChartCard({ dist }) {
  const canvasRef = useRef(null)
  const chartRef = useRef(null)

  useEffect(() => {
    const ctx = canvasRef.current.getContext('2d')
    chartRef.current = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: ['server-1', 'server-2', 'server-3', 'server-4'],
        datasets: [{
          label: 'Requests',
          data: [0,0,0,0],
          backgroundColor: ['#60a5fa', '#a78bfa', '#34d399', '#f472b6']
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    })
    return () => chartRef.current?.destroy()
  }, [])

  useEffect(() => {
    if (!chartRef.current) return
    const ids = ['server-1', 'server-2', 'server-3', 'server-4']
    chartRef.current.data.datasets[0].data = ids.map(id => dist[id] || 0)
    chartRef.current.update()
  }, [dist])

  return (
    <div className="h-48">
      <canvas ref={canvasRef} />
    </div>
  )
}
