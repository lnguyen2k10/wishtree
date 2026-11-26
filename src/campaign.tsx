import { CampaignPublication, type PublicationState } from './campaign-publication'
import { CampaignReport } from './campaign-report'
import { createQrPdf } from './qr-pdf'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import QRCode from 'qrcode'
import { timeInput, type Theme } from './tree-settings'
import { seasons } from './scene-catalog'

type Campaign = {
  slug:string;title:string;theme:Theme;opensAt:string;returnWish:string
  brandName:string;brandColor:string;logoUrl:string|null;terms:string;vouchersEnabled:boolean
  gifts:number;claimed:number;opened:number;hidden:number;state:PublicationState;startsAt:string|null
}
const campaignPanels = {settings:'Thiết lập',locations:'Điểm bán',stock:'Kho quà',contacts:'Liên hệ',report:'Báo cáo'} as const
type CampaignPanel=keyof typeof campaignPanels
type Location = {id:string;label:string;visits:number;gifts:number}
type Inventory = {enabled:boolean;stock:number;allocated:number;redeemed:number;approvalAvailable:boolean; drawAvailable:boolean; mode:'fixed'|'draw'; odds:number}

export function Campaigns() {
  const [campaigns,setCampaigns]=useState<Campaign[]>([])
  const [selected,setSelected]=useState('')
  const [panel,setPanel]=useState<CampaignPanel>('settings')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const active=campaigns.find(campaign=>campaign.slug===selected)

  async function refresh() {
    const response=await fetch('/api/campaigns')
    if(!response.ok)throw new Error()
    setCampaigns(await response.json())
  }
  useEffect(()=>{void refresh().catch(()=>setError('Chưa tải được chiến dịch.'))},[])

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const form=event.currentTarget
    const data=Object.fromEntries(new FormData(form))
    try {
      const response=await fetch('/api/campaigns',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...data,slug:active?.slug,
          opensAt:active && (active.gifts>0 || Date.parse(active.opensAt)<=Date.now())
            ? active.opensAt : new Date(String(data.opensAt)).toISOString()})
      })
      if(!response.ok)throw new Error()
      const result=await response.json()
      await refresh()
      setSelected(result.slug)
    } catch {setError('Chưa lưu được chiến dịch. Hãy kiểm tra thông tin và giờ mở quà.')}
    finally {setBusy(false)}
  }

  return <>
    <label>Chiến dịch<select value={selected} onChange={event=>{setSelected(event.target.value);setPanel('settings');setError('')}}>
      <option value="">Tạo chiến dịch mới</option>
      {campaigns.map(campaign=><option key={campaign.slug} value={campaign.slug}>{campaign.title}</option>)}
    </select></label>
    {active && <>
      <CampaignPublication key={active.slug} campaign={active} refresh={refresh}/>
      <dl className="campaign-stats">
        <div><dt>Lời chúc</dt><dd>{active.gifts}</dd></div>
        <div><dt>Đã nhận</dt><dd>{active.claimed}</dd></div>
        <div><dt>Đã mở</dt><dd>{active.opened}</dd></div>
        <div><dt>Đã ẩn</dt><dd>{active.hidden}</dd></div>
      </dl>
      <div className="campaign-links">
        <a className="secondary" href={'/cay/'+active.slug}>Mở cây và hộp thư</a>
        {['legacy','draft'].includes(active.state) && <a className="secondary" href={'/cay/'+active.slug+'?trangtri=1'}>Trang trí trên cây</a>}
      </div>
      <nav className="campaign-nav" aria-label="Khu vực quản lý chiến dịch">
        {(Object.keys(campaignPanels) as CampaignPanel[]).map(item=><button key={item} type="button"
          aria-pressed={panel===item} disabled={busy} onClick={()=>setPanel(item)}>{campaignPanels[item]}</button>)}
      </nav>
    </>}
    {panel==='settings' && (!active || ['legacy','draft'].includes(active.state)) && <form key={selected} onSubmit={event=>void save(event)}>
      <label>Tên cây thương hiệu<input name="title" required maxLength={60} defaultValue={active?.title}/></label>
      <label>Mùa lễ<select name="theme" defaultValue={active?.theme ?? 'christmas'}>
        {Object.entries(seasons).map(([key,season])=><option value={key} key={key}>{season.name}</option>)}
      </select></label>
      <label>Tên thương hiệu<input name="brandName" maxLength={60} defaultValue={active?.brandName}/></label>
      <label>Màu nhận diện<input type="color" name="brandColor" defaultValue={active?.brandColor ?? '#e9c580'}/></label>
      <label>URL logo HTTPS<input type="url" name="logoUrl" maxLength={500} defaultValue={active?.logoUrl ?? ''}/></label>
      <label>Lời chúc đáp lễ<textarea name="returnWish" required maxLength={300} rows={3} defaultValue={active?.returnWish}/></label>
      <label>Điều kiện tham gia<textarea name="terms" maxLength={1200} rows={3} defaultValue={active?.terms}/></label>
      <label>Giờ mở quà theo giờ thiết bị<input type="datetime-local" name="opensAt" required
        disabled={!!active && (active.gifts>0 || Date.parse(active.opensAt)<=Date.now())}
        defaultValue={active ? timeInput(active.opensAt) : ''}/></label>
      {active && active.gifts>0 && <p className="privacy">Giờ mở đã được cố định khi chiến dịch nhận lời chúc đầu tiên.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy?'Đang lưu…':active?'Lưu chiến dịch':'Tạo chiến dịch'}</button>
    </form>}
    {active && panel==='report' && <CampaignReport key={active.slug} slug={active.slug}/>}
    {active && panel!=='settings' && panel!=='report' && <CampaignTools key={active.slug} slug={active.slug} panel={panel}/>}
  </>
}

function CampaignTools({slug,panel}:{slug:string;panel:Exclude<CampaignPanel,'settings'|'report'>}) {
  const [locations,setLocations]=useState<Location[]>([])
  const [inventory,setInventory]=useState<Inventory|null>(null)
  const [qr,setQr]=useState<{label:string;image:string;link:string}|null>(null)
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const path='/api/campaigns/'+slug

  async function load() {
    const [places,stock]=await Promise.all([fetch(path+'/locations'),fetch(path+'/vouchers')])
    if(!places.ok || !stock.ok)throw new Error()
    setLocations((await places.json()).locations)
    setInventory(await stock.json())
  }
  useEffect(()=>{void load().catch(()=>setMessage('Chưa tải được điểm bán hoặc kho voucher.'))},[slug])

  async function post(action:string,data:object) {
    setBusy(true)
    setMessage('')
    try {
      const response=await fetch(path+action,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
      })
      const result=await response.json()
      if(!response.ok)throw new Error(result.error)
      await load()
      if(action.endsWith('/stock'))setMessage('Đã thêm '+result.added+' mã mới.')
      else setMessage('Đã cập nhật.')
    } catch (error) {
      const code=error instanceof Error ? error.message : ''
      setMessage(code==='terms_or_stock_missing' ? 'Cần điều kiện tham gia và ít nhất một voucher còn trong kho.'
        : code==='rules_locked' ? 'Quy tắc đã khóa sau khi mở phát thưởng.'
        : code==='not_available' ? 'Mã chưa được cấp, đã dùng hoặc thuộc chiến dịch khác.'
        : 'Chưa cập nhật được. Hãy kiểm tra dữ liệu và thử lại.')
    } finally {setBusy(false)}
  }

  function submit(action:string,event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data=Object.fromEntries(new FormData(event.currentTarget))
    if(action==='/vouchers/stock'){
      void post(action,{label:data.label,codes:String(data.codes).split(/\s+/).filter(Boolean)})
    }else if(action==='/vouchers/draw-config')void post(action,{mode:data.mode,odds:Math.round(Number(data.percent)*100)})
    else void post(action,data)
  }

  async function showQr(location:Location){
    const link=new URL('/cay/'+slug,window.location.origin)
    link.searchParams.set('diem',location.id)
    try{
      setQr({label:location.label,link:link.href,image:await QRCode.toDataURL(link.href,{width:260,margin:2})})
    }catch{setMessage('Chưa tạo được mã QR.')}
  }

  async function exportContacts(){
    try{
      const rows:string[]=['Email,Đồng ý lúc']
      let after=''
      for(;;){
        const response=await fetch(path+'/contacts'+(after?'?after='+after:''))
        if(!response.ok)throw new Error()
        const {contacts}=await response.json() as {contacts:{id:string;email:string;consentedAt:string}[]}
        for(const contact of contacts){
          const normalized=/^[=+@-]/.test(contact.email) ? "'"+contact.email : contact.email
          rows.push('"'+normalized.replaceAll('"','""')+'","'+contact.consentedAt+'"')
        }
        if(contacts.length<100)break
        after=contacts[contacts.length-1].id
      }
      const url=URL.createObjectURL(new Blob(['\ufeff'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}))
      const link=document.createElement('a')
      link.href=url
      link.download='lien-he-chien-dich.csv'
      link.click()
      window.setTimeout(()=>URL.revokeObjectURL(url),5000)
    }catch{setMessage('Chưa xuất được danh sách liên hệ.')}
  }

  return <div className="campaign-tools">
    {panel==='locations' && <section aria-label="QR theo điểm bán">
      <form onSubmit={event=>submit('/locations',event)}>
        <label>Tên điểm bán<input name="label" maxLength={80} required/></label>
        <button className="secondary" disabled={busy}>Tạo QR điểm bán</button>
      </form>
      <ul className="inbox">{locations.map(location=><li key={location.id}>
        <button className="secondary" onClick={()=>void showQr(location)}>QR {location.label}</button>
        <span>{location.visits} lượt truy cập · {location.gifts} lời chúc</span>
      </li>)}</ul>
      {qr && <div className="qr">
        <img src={qr.image} alt={'Mã QR '+qr.label} width="180" height="180"/>
        <a href={qr.link}>Mở liên kết điểm bán</a>
        <a href={qr.image} download="wishtree-qr.png">Tải QR PNG</a>
        <button className="secondary" type="button" onClick={()=>{
          try{
            const url=URL.createObjectURL(createQrPdf(qr.link))
            const link=document.createElement('a')
            link.href=url
            link.download='wishtree-qr.pdf'
            link.click()
            window.setTimeout(()=>URL.revokeObjectURL(url),5000)
          }catch{setMessage('Chưa tạo được PDF. Vui lòng thử lại.')}
        }}>Tải QR PDF</button>
      </div>}
    </section>}
    {inventory && panel==='stock' && <section aria-label="Kho và đổi voucher">
      <p>{inventory.stock} voucher · {inventory.allocated} đã cấp · {inventory.redeemed} đã đổi</p>
      <form onSubmit={event=>submit('/vouchers/stock',event)}>
        <label>Tên phần quà<input name="label" maxLength={100} required/></label>
        <label>Mỗi dòng một mã voucher<textarea name="codes" maxLength={3300} rows={4} required/></label>
        <button className="secondary" disabled={busy}>Thêm vào kho</button>
      </form>
      {inventory.approvalAvailable && inventory.drawAvailable && <form onSubmit={event=>submit('/vouchers/draw-config',event)}>
        <label>Cách phân bổ<select name="mode" defaultValue={inventory.mode}><option value="fixed">Theo thứ tự mở</option>
          <option value="draw">Rút thăm</option></select></label>
        <label>Xác suất rút trúng khi còn quà (%)<input name="percent" type="number" min=".01" max="100" step=".01"
          defaultValue={inventory.odds/100} required/></label>
        <button className="secondary" disabled={busy || inventory.enabled}>Lưu cách phân bổ</button>
      </form>}
      {inventory.approvalAvailable ? <>
        <p><button className="secondary" disabled={busy} onClick={()=>void post('/vouchers/enable',{enabled:!inventory.enabled})}>
          {inventory.enabled?'Tạm dừng cấp voucher':'Bật cấp voucher'}
        </button></p>
        <form onSubmit={event=>submit('/vouchers/redeem',event)}>
          <label>Mã khách xuất trình<input name="code" maxLength={80} required/></label>
          <button className="secondary" disabled={busy}>Xác nhận đổi voucher</button>
        </form>
      </> : <p className="privacy">Kho đang ở chế độ chuẩn bị. Việc cấp và đổi voucher chưa được kích hoạt.</p>}
    </section>}
    {panel==='contacts' && <section aria-label="Liên hệ đã đồng ý">
      <p className="privacy">Danh sách chỉ gồm người đã đồng ý liên hệ về chiến dịch.</p>
      <button className="secondary" onClick={()=>void exportContacts()}>Tải CSV</button>
    </section>}
    {message && <p role="status">{message}</p>}
  </div>
}

export type Pending = {id:string;guestKey:string;guestTree?:string}
const key = 'wishtree-return-gifts'

export function pendingReturns(): Pending[] {
  try { const list=JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(list) ? list : [] }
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
  const claimed=new Set<string>()
  for (const gift of gifts) {
    try {
      const response=await fetch('/api/claims',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(gift)
      })
      if(response.ok || response.status===409)claimed.add(gift.id)
    }catch{}
  }
  const remaining=pendingReturns().filter(gift=>!claimed.has(gift.id))
  try{localStorage.setItem(key,JSON.stringify(remaining))}catch{}
  return remaining.length
}
