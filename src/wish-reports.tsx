import { useEffect,useState } from 'react'
import type { FormEvent } from 'react'
import { AdminLayout } from './admin-layout'

const reasons={spam:'Spam hoặc quảng cáo',abuse:'Quấy rối hoặc xúc phạm',private_data:'Thông tin riêng tư',other:'Lý do khác'}
const outcomes={hidden:'Đã ẩn lời chúc',dismissed:'Đã xem xét và giữ lời chúc'}
type Report={id:string;reason:keyof typeof reasons;outcome:keyof typeof outcomes|null;title:string}
type Review=Report & {details:string;wish:string;sender:string}

export function WishReport({slug,id}:{slug:string;id:string}){
  const [busy,setBusy]=useState(false)
  const [sent,setSent]=useState(false)
  const [error,setError]=useState('')
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    setBusy(true);setError('')
    try{
      const response=await fetch('/api/trees/'+slug+'/gifts/'+id+'/report',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))
      })
      if(!response.ok && response.status!==409)throw new Error()
      setSent(true)
    }catch{setError('Chưa gửi được báo cáo. Vui lòng thử lại.')}
    finally{setBusy(false)}
  }
  if(sent)return <p role="status">Đã ghi nhận báo cáo. Xem kết quả trong mục Cây của tôi.</p>
  return <details>
    <summary>Báo cáo lời chúc</summary>
    <form onSubmit={event=>void submit(event)}>
      <label>Lý do<select name="reason">{Object.entries(reasons).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>Chi tiết (không bắt buộc)<textarea name="details" maxLength={500} rows={2}/></label>
      <button className="secondary" disabled={busy}>Gửi báo cáo</button>
    </form>
    {error && <p role="alert">{error}</p>}
  </details>
}

export function AccountWishReports(){
  const [reports,setReports]=useState<Report[]|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function load(){
    setBusy(true);setError('')
    try{
      const response=await fetch('/api/account/wish-reports')
      if(!response.ok)throw new Error()
      setReports((await response.json()).reports)
    }catch{setError('Chưa tải được báo cáo.')}
    finally{setBusy(false)}
  }
  return <section>
    <button type="button" className="secondary" disabled={busy} onClick={()=>void load()}>Báo cáo lời chúc của tôi</button>
    {busy && <p role="status">Đang tải báo cáo…</p>}
    {error && <p role="alert">{error}</p>}
    {reports?.length===0 && <p>Chưa có báo cáo lời chúc.</p>}
    {!!reports?.length && <ul>{reports.map(report=><li key={report.id}>{report.title} · {reasons[report.reason]} ·
      {' '}{report.outcome?outcomes[report.outcome]:'Đang chờ xem xét'}</li>)}</ul>}
  </section>
}

export function AdminModeration(){
  const [reports,setReports]=useState<Review[]|null>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function load(){
    const response=await fetch('/api/admin/moderation')
    if(!response.ok)throw new Error(response.status===403?'Cần đăng nhập bằng tài khoản quản trị.':'Chưa tải được báo cáo.')
    setReports((await response.json()).reports)
  }
  useEffect(()=>{void load().catch(error=>setError(error.message))},[])
  async function review(id:string,outcome:keyof typeof outcomes){
    setBusy(true);setError('')
    try{
      const response=await fetch('/api/admin/moderation/'+id+'/review',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({outcome})
      })
      if(!response.ok)throw new Error()
      await load()
    }catch{setError('Chưa cập nhật được. Hãy tải lại để xem trạng thái mới nhất.')}
    finally{setBusy(false)}
  }
  return <AdminLayout title="Kiểm duyệt lời chúc">
    {error && <p role="alert">{error}</p>}
    {!reports && !error && <p role="status">Đang tải báo cáo…</p>}
    {reports?.length===0 && <p>Chưa có báo cáo.</p>}
    {reports?.map(report=><article key={report.id}>
      <h2>{report.title}</h2>
      <p>{reasons[report.reason]} · {report.outcome?outcomes[report.outcome]:'Đang chờ xem xét'}</p>
      {report.details && <p className="privacy-detail">{report.details}</p>}
      <blockquote className="privacy-detail">{report.wish}</blockquote>
      <p>Từ {report.sender}</p>
      {!report.outcome && <div className="dialog-actions">
        <button className="primary" disabled={busy} onClick={()=>void review(report.id,'hidden')}>Ẩn lời chúc</button>
        <button className="secondary" disabled={busy} onClick={()=>void review(report.id,'dismissed')}>Giữ lời chúc</button>
      </div>}
    </article>)}
  </AdminLayout>
}
