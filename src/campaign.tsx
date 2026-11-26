import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'

type Campaign = {slug:string; title:string; gifts:number; claimed:number}

export function Campaigns() {
  const [campaigns,setCampaigns] = useState<Campaign[]>([])
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  async function refresh() {
    const response = await fetch('/api/campaigns')
    if (!response.ok) throw new Error()
    setCampaigns(await response.json())
  }
  useEffect(() => { void refresh().catch(()=>setError('Chưa tải được chiến dịch.')) }, [])
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    try {
      const response = await fetch('/api/campaigns', {
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...data,opensAt:new Date(String(data.opensAt)).toISOString()})
      })
      if (!response.ok) throw new Error()
      form.reset()
      await refresh()
    } catch { setError('Chưa tạo được chiến dịch. Hãy chọn giờ mở quà trong tương lai.') }
    finally { setBusy(false) }
  }
  return <>
    {campaigns.length > 0 && <ul className="inbox">
      {campaigns.map(campaign => <li key={campaign.slug}>
        <a className="secondary" href={'/cay/' + campaign.slug}>{campaign.title}</a>
        <p className="privacy">{campaign.gifts} lời chúc · {campaign.claimed} quà đáp lễ đã nhận</p>
      </li>)}
    </ul>}
    <form onSubmit={event=>void create(event)}>
      <label>Tên cây thương hiệu<input name="title" required maxLength={60}/></label>
      <label>Lời chúc đáp lễ<textarea name="returnWish" required maxLength={300} rows={3}/></label>
      <label>Giờ mở quà trên thiết bị của bạn<input type="datetime-local" name="opensAt" required/></label>
      <p className="privacy">Quà đáp lễ là lời chúc của thương hiệu.</p>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy?'Đang tạo…':'Tạo chiến dịch'}</button>
    </form>
  </>
}

type Pending = {id:string;guestKey:string}
const key = 'wishtree-return-gifts'

export function pendingReturns(): Pending[] {
  try { return JSON.parse(localStorage.getItem(key) ?? '[]') }
  catch { return [] }
}

export function rememberReturn(gift: Pending) {
  const gifts = pendingReturns()
  if (!gifts.some(previous=>previous.id===gift.id)) {
    try {localStorage.setItem(key,JSON.stringify([...gifts,gift]))} catch {}
  }
}

export async function claimReturns() {
  const gifts = pendingReturns()
  const remaining: Pending[] = []
  for (const gift of gifts) {
    try {
      const response = await fetch('/api/claims',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(gift)
      })
      if (!response.ok && response.status !== 409) remaining.push(gift)
    } catch { remaining.push(gift) }
  }
  try { localStorage.setItem(key,JSON.stringify(remaining)) } catch {}
  return remaining.length
}
