import { Client } from 'pg'
import type { R2Bucket, Fetcher, ExecutionContext } from '@cloudflare/workers-types'
import api, { type Bindings } from './api'

type Env = Omit<Bindings, 'DB'> & {
  HYPERDRIVE?: {connectionString: string}
  MEDIA?: R2Bucket
  ASSETS: Fetcher
}

const mediaFiles = new Set(['/media/forest.webp','/media/forest-mobile.webp','/media/reveal.webp','/media/gift.glb','/media/fir.glb','/media/forest-clearing.webp','/media/mai.glb','/media/tet.webp','/media/tet-clearing.webp','/media/lodge.webp','/media/layer-pine.webp','/media/layer-mai.webp','/media/layer-gift.webp'])

export default {
  async fetch(request: Request, env: Env, context:ExecutionContext): Promise<Response> {
    const pathname = new URL(request.url).pathname
    if (request.method === 'GET' && env.MEDIA && mediaFiles.has(pathname)) {
      try {
        const asset = await env.MEDIA.get(pathname.slice(1))
        if (asset) return new Response(asset.body as unknown as ReadableStream, {
          headers:{'Content-Type':pathname.endsWith('.glb')?'model/gltf-binary':'image/webp','Cache-Control':'public, max-age=3600',ETag:asset.httpEtag}
        })
      } catch { /* Use bundled static assets if R2 is temporarily unavailable. */ }
    }
    if (!pathname.startsWith('/api/')) return await env.ASSETS.fetch(request as never) as unknown as Response
    if (pathname === '/api/health') return Response.json({status:'ok'})
    if (!env.HYPERDRIVE) return Response.json({error:'database_not_configured'}, {status:503})
    if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) {
      return Response.json({error:'verification_not_configured'}, {status:503})
    }
    const database = new Client({connectionString: env.HYPERDRIVE.connectionString, connectionTimeoutMillis:5000})
    try {
      await database.connect()
      return await api.fetch(request, {...env, DB:database, DEFER:job=>context.waitUntil(job)})
    } catch {
      return Response.json({error:'temporarily_unavailable'}, {status:503})
    } finally {
      await database.end().catch(() => {})
    }
  }
}
