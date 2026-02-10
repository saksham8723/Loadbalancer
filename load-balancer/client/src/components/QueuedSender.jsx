import React, { useEffect, useRef, useState } from 'react'
import axios from 'axios'

export default function QueuedSender({ onProcessed }) {
  const [count, setCount] = useState(5)
  const [delay, setDelay] = useState(true)
  const [status, setStatus] = useState({ queueLength: 0, paused: false, processing: false })
  const [polling, setPolling] = useState(true)
  const latestSeqRef = useRef(0)

  async function enqueue() {
    await axios.post('/api/queue/enqueue', null, { params: { count, delay } })
    const s = await axios.get('/api/queue/status')
    setStatus(s.data)
  }

  async function pause() {
    const r = await axios.post('/api/queue/pause')
    setStatus(prev => ({ ...prev, paused: r.data.paused }))
  }

  async function resume() {
    const r = await axios.post('/api/queue/resume')
    setStatus(prev => ({ ...prev, paused: r.data.paused }))
  }

  useEffect(() => {
    let iv1 = setInterval(async () => {
      try {
        const s = await axios.get('/api/queue/status')
        setStatus(s.data)
      } catch {}
    }, 800)
    return () => clearInterval(iv1)
  }, [])

  useEffect(() => {
    if (!polling) return
    let iv = setInterval(async () => {
      try {
        const r = await axios.get('/api/processed', { params: { since: latestSeqRef.current } })
        if (r.data?.items?.length) {
          latestSeqRef.current = r.data.latestSeq
          onProcessed?.(r.data.items)
        }
      } catch {}
    }, 700)
    return () => clearInterval(iv)
  }, [polling, onProcessed])

  return (
    <div className="rounded-md border border-gray-300 dark:border-gray-700 p-3 bg-white dark:bg-gray-800 space-y-3">
      <h3 className="font-semibold text-gray-900 dark:text-gray-100">Queued Sender</h3>
      <div className="flex items-center gap-3">
        <label className="text-sm text-gray-700 dark:text-gray-200">Count</label>
        <input type="number" min={1} max={1000} value={count} onChange={e => setCount(Number(e.target.value || 1))} className="w-24 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 rounded px-3 py-2 border border-gray-300 dark:border-gray-700" />
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
          <input type="checkbox" checked={delay} onChange={e => setDelay(e.target.checked)} /> Random latency
        </label>
      </div>
      <div className="flex gap-2">
        <button onClick={enqueue} className="px-3 py-2 rounded bg-primary-600 text-white hover:bg-primary-700">Enqueue</button>
        {status.paused ? (
          <button onClick={resume} className="px-3 py-2 rounded bg-green-600 text-white hover:bg-green-700">Resume</button>
        ) : (
          <button onClick={pause} className="px-3 py-2 rounded bg-yellow-600 text-white hover:bg-yellow-700">Pause</button>
        )}
        <button onClick={() => setPolling(p => !p)} className="px-3 py-2 rounded bg-gray-600 text-white hover:bg-gray-700">{polling ? 'Stop Poll' : 'Start Poll'}</button>
      </div>
      <div className="text-xs text-gray-700 dark:text-gray-300">
        Queue: {status.queueLength} | {status.processing ? 'Processing' : 'Idle'} | {status.paused ? 'Paused' : 'Running'}
      </div>
    </div>
  )
}
