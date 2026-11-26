import { useEffect, useRef } from 'react'

interface TurnstileApi {
  ready(callback:()=>void):void
  render(target:HTMLElement, options:Record<string,unknown>):string
  remove(id:string):void
}
declare global { interface Window { turnstile?: TurnstileApi } }
let loader: Promise<TurnstileApi> | undefined

function load(): Promise<TurnstileApi> {
  if (!loader) loader = new Promise<TurnstileApi>((resolve,reject)=>{
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => {
      const api = window.turnstile
      if (api) api.ready(()=>resolve(api))
      else reject(new Error())
    }
    script.onerror = () => {script.remove();reject(new Error())}
    document.head.append(script)
  }).catch(error => {loader=undefined;throw error})
  return loader
}

export function Turnstile({siteKey,onToken,onError}:{
  siteKey:string; onToken:(token:string)=>void; onError:()=>void
}) {
  const target = useRef<HTMLDivElement>(null)
  useEffect(()=>{
    let disposed = false
    let widget: string | undefined
    load().then(api=>{
      if (disposed || !target.current) return
      widget=api.render(target.current,{
        sitekey:siteKey,theme:'dark',size:'flexible',action:'send_wish',
        callback:onToken,'expired-callback':()=>onToken(''),'error-callback':onError
      })
    }).catch(()=>{if (!disposed) onError()})
    return () => {disposed=true;if(widget) window.turnstile?.remove(widget)}
  },[siteKey,onToken,onError])
  return <div ref={target} aria-label="Xác minh chống spam"/>
}
