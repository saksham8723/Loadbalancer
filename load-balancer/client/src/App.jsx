import React, { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import { gsap } from 'gsap'
import ChartCard from './components/ChartCard.jsx'
import QueuedSender from './components/QueuedSender.jsx'

const SERVER_COLORS = ['#60a5fa', '#a78bfa', '#34d399', '#f472b6']

function useDarkMode() {
  const [dark, setDark] = useState(true)
  useEffect(() => {
    const root = document.documentElement
    if (dark) root.classList.add('dark')
    else root.classList.remove('dark')
  }, [dark])
  return { dark, setDark }
}

function Controls({ algorithm, setAlgorithm }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Controls</h2>
      </div>
      <div className="flex items-center gap-3">
        <label className="text-sm text-gray-600 dark:text-gray-300">Algorithm</label>
        <select value={algorithm} onChange={e => setAlgorithm(e.target.value)} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 rounded px-3 py-2 border border-gray-300 dark:border-gray-700">
          <option value="round-robin">Round Robin</option>
          <option value="random">Random</option>
          <option value="least-connections">Least Connections</option>
          <option value="weighted-least-connections">Weighted Least Connections</option>
        </select>
      </div>
    </div>
  )
}

function Diagram({ lastRoute }) {
  const containerRef = useRef(null)

  useEffect(() => {
    if (!lastRoute || !containerRef.current) return
    const { serverIndex } = lastRoute
    const nodes = containerRef.current.querySelectorAll('[data-node]')
    const client = nodes[0]
    const balancer = nodes[1]
    const server = nodes[2 + serverIndex]

    const startX = client.offsetLeft + client.offsetWidth
    const startY = client.offsetTop + client.offsetHeight / 2
    const midX = balancer.offsetLeft + balancer.offsetWidth / 2
    const midY = balancer.offsetTop + balancer.offsetHeight / 2
    const endX = server.offsetLeft + server.offsetWidth / 2
    const endY = server.offsetTop + server.offsetHeight / 2

    const line = document.createElement('div')
    line.className = 'absolute bg-green-500 h-1 rounded'
    line.style.left = startX + 'px'
    line.style.top = startY + 'px'
    line.style.width = '0px'
    containerRef.current.appendChild(line)

    const revertToRed = (el) => {
      gsap.to(el, { backgroundColor: '#ef4444', borderColor: '#fecaca', duration: 0.3 })
    }

    const tl = gsap.timeline({ onComplete: () => { line.remove() } })
    tl.to(client, { backgroundColor: '#22c55e', borderColor: '#86efac', duration: 0.2 })
      .to(line, { width: (midX - startX), duration: 0.35, ease: 'power1.out' }, '<')
      .to(balancer, { backgroundColor: '#22c55e', borderColor: '#86efac', duration: 0.2 })
      .to(line, { x: (endX - startX), width: 2, duration: 0.4, ease: 'power1.inOut' }, '<')
      .to(server, { backgroundColor: '#22c55e', borderColor: '#86efac', duration: 0.2 })
      .add(() => {
        setTimeout(() => {
          revertToRed(client)
          revertToRed(balancer)
          revertToRed(server)
        }, 200)
      })
  }, [lastRoute])

  return (
    <div ref={containerRef} className="relative h-full w-full p-6">
      <div className="h-full flex items-center justify-between">
        <div className="flex flex-col items-center gap-2">
          <div data-node className="w-16 h-16 rounded-full bg-red-500 border-2 border-red-300 shadow-md"></div>
          <span className="text-xs text-gray-700 dark:text-gray-200">Client</span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <div data-node className="w-16 h-16 rounded-full bg-red-500 border-2 border-red-300 shadow-md"></div>
          <span className="text-xs text-gray-700 dark:text-gray-200">Load Balancer</span>
        </div>
        <div className="grid grid-cols-2 gap-6">
          {[0,1,2,3].map(i => (
            <div key={i} className="flex flex-col items-center gap-2">
              <div data-node className="w-16 h-16 rounded-full bg-red-500 border-2 border-red-300 shadow-md"></div>
              <span className="text-xs text-gray-700 dark:text-gray-200">Server {i+1}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Logs({ logs }) {
  return (
    <div className="h-full overflow-y-auto overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="sticky top-0 bg-white dark:bg-gray-800 z-10">
          <tr className="text-left text-gray-600 dark:text-gray-300">
            <th className="px-2 py-1">#</th>
            <th className="px-2 py-1">Algorithm</th>
            <th className="px-2 py-1">Server</th>
            <th className="px-2 py-1">Latency</th>
            <th className="px-2 py-1">Time</th>
          </tr>
        </thead>
        <tbody className="text-gray-800 dark:text-gray-100">
          {logs.map((l, idx) => (
            <tr key={l.id} className="border-t border-gray-200 dark:border-gray-800">
              <td className="px-2 py-1">{idx+1}</td>
              <td className="px-2 py-1">{l.algo}</td>
              <td className="px-2 py-1">{l.serverId}</td>
              <td className="px-2 py-1">{l.latencyMs} ms</td>
              <td className="px-2 py-1">{new Date(l.timestamp).toLocaleTimeString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function App() {
  const { dark, setDark } = useDarkMode()
  const [algorithm, setAlgorithm] = useState('round-robin')
  const [logs, setLogs] = useState([])
  const [dist, setDist] = useState({})
  const [lastRoute, setLastRoute] = useState(null)

  useEffect(() => {
    axios.get('/api/config', { params: { algorithm } })
  }, [algorithm])

  function addLog(entry) {
    setLogs(prev => [{ id: crypto.randomUUID(), ...entry }, ...prev].slice(0, 200))
  }

  const total = useMemo(() => Object.values(dist).reduce((a, b) => a + b, 0), [dist])

  function onProcessed(items) {
    for (const it of items) {
      const serverId = it.targetServer
      addLog({ algo: it.algorithm, serverId, latencyMs: it.latencyMs, timestamp: it.timestamp })
      setDist(prev => ({ ...prev, [serverId]: (prev[serverId] || 0) + 1 }))
      const index = ['server-1','server-2','server-3','server-4'].indexOf(serverId)
      setLastRoute({ serverIndex: Math.max(0, index) })
    }
  }

  return (
    <div className="h-full grid grid-cols-12 gap-4 p-4">
      <div className="col-span-3 space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Load Balancer</h1>
          <button onClick={() => setDark(!dark)} className="px-2 py-1 rounded border border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-100">{dark ? 'Light' : 'Dark'}</button>
        </div>
        <Controls algorithm={algorithm} setAlgorithm={setAlgorithm} />
        <QueuedSender onProcessed={onProcessed} />
        <div className="rounded-md border border-gray-300 dark:border-gray-700 p-3 bg-white dark:bg-gray-800">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">Stats</h3>
            <button 
              onClick={() => setDist({})} 
              className="px-2 py-1 text-xs rounded bg-red-500 text-white hover:bg-red-600 transition"
            >
              Clear Stats
            </button>
          </div>
          <ChartCard dist={dist} />
          <div className="text-sm text-gray-700 dark:text-gray-200 space-y-1 mt-3">
            {['server-1','server-2','server-3','server-4'].map((id, i) => (
              <div key={id} className="flex items-center justify-between">
                <span className="flex items-center gap-2"><span className="inline-block w-3 h-3 rounded-full" style={{ backgroundColor: SERVER_COLORS[i] }} /> {id}</span>
                <span>{dist[id] || 0}</span>
              </div>
            ))}
            <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-700">
              <span>Total</span><span>{total}</span>
            </div>
          </div>
        </div>
      </div>
      <div className="col-span-5 rounded-md border border-gray-300 dark:border-gray-700 overflow-hidden bg-gray-50 dark:bg-gray-900">
        <Diagram lastRoute={lastRoute} />
      </div>
      <div className="col-span-4 rounded-md border border-gray-300 dark:border-gray-700 p-3 bg-white dark:bg-gray-800 flex flex-col h-full">
        <div className="flex items-center justify-between mb-2 flex-shrink-0">
          <h3 className="font-semibold text-gray-900 dark:text-gray-100">Live Logs</h3>
          <button 
            onClick={() => setLogs([])} 
            className="px-2 py-1 text-xs rounded bg-red-500 text-white hover:bg-red-600 transition"
          >
            Clear Logs
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden">
          <Logs logs={logs} />
        </div>
      </div>
    </div>
  )
}
