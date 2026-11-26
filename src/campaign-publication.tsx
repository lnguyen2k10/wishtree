import { useEffect,useState } from 'react'
import type { FormEvent } from 'react'
import { timeInput } from './tree-settings'

export const publicationLabels={
  legacy:'Đang nhận lời chúc theo cấu hình cũ',draft:'Bản nháp',pending:'Chờ duyệt',approved:'Đã duyệt',
  scheduled:'Đã lên lịch',paused:'Tạm dừng',
} as const
export type PublicationState=keyof typeof publicationLabels
type Publication={slug:string;state:PublicationState;startsAt:string|null;opensAt:string}
type Review=Publication & {title:string;brandName:string;terms:string;returnWish:string;lastAction:keyof typeof actionLabels|null;lastActionAt:string|null}
const actionLabels={submit:'Gửi duyệt',approve:'Đã duyệt',reject:'Trả về bản nháp',schedule:'Đã lên lịch',pause:'Tạm dừng'}
const timestamp=(value:string)=>new Intl.DateTimeFormat('vi-VN',{
  dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh',
}).format(new Date(value))
const path=(slug:string)=>'/api/campaigns/'+slug+'/publication'

async function transition(slug:string,action:string,startsAt?:string){
  const response=await fetch(path(slug),{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,startsAt})
  })
  if(!response.ok)throw new Error(response.status===409
    ? 'Không thể chuyển trạng thái. Kiểm tra thời gian hoặc tải lại chiến dịch.'
    : 'Chưa cập nhật được chiến dịch.')
}

export function CampaignPublication({campaign,refresh}:{campaign:Publication;refresh:()=>Promise<void>}){
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function act(action:string,startsAt?:string){
    setBusy(true)
    setError('')
    try{await transition(campaign.slug,action,startsAt);await refresh()}
    catch(error){setError(error instanceof Error?error.message:'Chưa cập nhật được chiến dịch.')}
    finally{setBusy(false)}
  }
  function schedule(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const field=new FormData(event.currentTarget).get('startsAt')
    const date=new Date(String(field))
    if(!Number.isFinite(+date))return
    void act('schedule',date.toISOString())
  }
  return <section aria-label="Trạng thái phát hành chiến dịch">
    <p><strong>{publicationLabels[campaign.state]}</strong>{campaign.state==='scheduled' && campaign.startsAt
      ? ' · Nhận lời chúc từ '+timestamp(campaign.startsAt)+' (giờ Việt Nam)' : ''}</p>
    {campaign.state==='draft' && <button type="button" className="secondary" disabled={busy} onClick={()=>void act('submit')}>Gửi duyệt</button>}
    {(campaign.state==='approved' || campaign.state==='paused') && <form onSubmit={schedule}>
      <label>Bắt đầu nhận lời chúc theo giờ thiết bị<input type="datetime-local" name="startsAt" max={timeInput(campaign.opensAt)}
        defaultValue={timeInput(new Date().toISOString())} required/></label>
      <button className="secondary" disabled={busy}>Lên lịch nhận lời chúc</button>
    </form>}
    {campaign.state==='scheduled' && <button type="button" className="secondary" disabled={busy} onClick={()=>void act('pause')}>Tạm dừng nhận lời chúc</button>}
    {error && <p role="alert">{error}</p>}
  </section>
}

export function CampaignAdmin(){
  const [campaigns,setCampaigns]=useState<Review[]|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function load(){
    const response=await fetch('/api/admin/campaigns')
    if(!response.ok)throw new Error(response.status===403?'Trang này dành cho quản trị viên đã đăng nhập.':'Chưa tải được danh sách chiến dịch.')
    setCampaigns((await response.json()).campaigns)
  }
  useEffect(()=>{void load().catch(error=>setError(error.message))},[])
  async function review(slug:string,action:string){
    setBusy(true)
    setError('')
    try{await transition(slug,action);await load()}
    catch(error){setError(error instanceof Error?error.message:'Chưa cập nhật được chiến dịch.')}
    finally{setBusy(false)}
  }
  return <main className="campaign-admin">
    <a href="/">Về WishTree để đăng nhập</a>
    <h1>Duyệt chiến dịch</h1>
    {error && <p role="alert">{error}</p>}
    {!campaigns && !error && <p role="status">Đang tải chiến dịch…</p>}
    {campaigns?.length===0 && <p>Chưa có chiến dịch để duyệt.</p>}
    {campaigns?.map(campaign=><article key={campaign.slug}>
      <h2>{campaign.title}</h2><p>{publicationLabels[campaign.state]} · Mở quà {timestamp(campaign.opensAt)} (giờ Việt Nam)</p>
      {campaign.brandName && <p>{campaign.brandName}</p>}
      {campaign.terms && <p>{campaign.terms}</p>}
      <p>Lời chúc đáp lễ: {campaign.returnWish}</p>
      {campaign.lastAction && campaign.lastActionAt &&
        <p className="privacy">Thao tác gần nhất · {actionLabels[campaign.lastAction]} · {timestamp(campaign.lastActionAt)}</p>}
      <div className="dialog-actions">
        {campaign.state==='pending' && <>
          <button className="primary" disabled={busy} onClick={()=>void review(campaign.slug,'approve')}>Duyệt chiến dịch</button>
          <button className="secondary" disabled={busy} onClick={()=>void review(campaign.slug,'reject')}>Trả về bản nháp</button>
        </>}
        {campaign.state==='scheduled' && <button className="secondary" disabled={busy} onClick={()=>void review(campaign.slug,'pause')}>Tạm dừng</button>}
      </div>
    </article>)}
  </main>
}
