import { performance } from 'node:perf_hooks'

const endpoint = process.env.WISHTREE_LOAD_URL ?? 'http://127.0.0.1:8788/api/trees/giang-sinh'
const concurrency = Number(process.env.WISHTREE_LOAD_CONCURRENCY ?? 64)
if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('Invalid concurrency')
if (!['127.0.0.1','localhost'].includes(new URL(endpoint).hostname)) {
  throw new Error('This load runner targets local test servers.')
}

for (const visitors of [1000,10000,50000,100000]) {
  let started = 0
  let errors = 0
  const latencies = []
  const start = performance.now()
  await Promise.all(Array.from({length:Math.min(concurrency,visitors)},async ()=>{
    while (started++ < visitors) {
      const requestStart = performance.now()
      try {
        const response = await fetch(endpoint,{signal:AbortSignal.timeout(10000)})
        const data = await response.json()
        if (!response.ok || typeof data.giftCount !== 'number') errors++
      } catch { errors++ }
      latencies.push(performance.now()-requestStart)
    }
  }))
  latencies.sort((a,b)=>a-b)
  const seconds = (performance.now()-start)/1000
  const percentile = value => Number(latencies[Math.ceil(latencies.length*value)-1].toFixed(1))
  console.log(JSON.stringify({visitors,concurrency,errors,seconds:Number(seconds.toFixed(2)),
    requestsPerSecond:Math.round(visitors/seconds),p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99)}))
}
