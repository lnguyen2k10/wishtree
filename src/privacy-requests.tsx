import { useEffect,useState } from 'react'
import type { FormEvent } from 'react'
import { AdminLayout } from './admin-layout'

const labels={access:'Xem dữ liệu',correction:'Sửa dữ liệu',deletion:'Xóa dữ liệu'}
type RequestRow={id:string;kind:keyof typeof labels;details:string;handledAt:string|null;response:string|null;username?:string}
type PrivacyView={requests:RequestRow[]}

function PrivacyRequests({admin=false}:{admin?:boolean}){
  const path=admin?'/api/admin/privacy':'/api/account/privacy'
  const [data,setData]=useState<PrivacyView|null>(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  async function load(){
    const response=await fetch(path)
    if(!response.ok)throw new Error(response.status===403?'Cần đăng nhập bằng tài khoản quản trị.':'Chưa tải được yêu cầu.')
    setData(await response.json())
  }
  const fail=(error:unknown)=>setError(error instanceof Error?error.message:'Chưa xử lý được yêu cầu.')
  useEffect(()=>{void load().catch(fail).finally(()=>setBusy(false))},[path])

  async function submit(event:FormEvent<HTMLFormElement>,id?:string){
    event.preventDefault()
    const form=event.currentTarget
    setBusy(true)
    setError('')
    try{
      const response=await fetch(id?path+'/'+id+'/resolve':path,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))
      })
      if(!response.ok)throw new Error(response.status===409
        ? admin?'Yêu cầu đã được xử lý.':'Đã có yêu cầu cùng loại đang chờ.'
        : 'Chưa lưu được yêu cầu.')
      form.reset()
      await load()
    }catch(error){fail(error)}
    finally{setBusy(false)}
  }

  return <>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Đang xử lý…</p>}
    {data && !admin && <form onSubmit={event=>void submit(event)}>
      <label>Loại yêu cầu<select name="kind">{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label>Nội dung yêu cầu<textarea name="details" required maxLength={500} rows={3}/></label>
      <button className="secondary" disabled={busy}>Gửi yêu cầu dữ liệu</button>
    </form>}
    {data && data.requests.length===0 && <p>Chưa có yêu cầu dữ liệu.</p>}
    {data?.requests.map(item=><article key={item.id}>
      <strong>{labels[item.kind]}</strong>
      <p>{item.username && '@'+item.username+' · '}{item.handledAt?'Đã xử lý':'Đang chờ'}</p>
      <p className="privacy-detail">{item.details}</p>
      {item.response && <p className="privacy-detail">Phản hồi: {item.response}</p>}
      {admin && !item.handledAt && <form onSubmit={event=>void submit(event,item.id)}>
        <label>Phản hồi sau khi xử lý<textarea name="response" required maxLength={500} rows={3}/></label>
        <button className="secondary" disabled={busy}>Đánh dấu đã xử lý</button>
      </form>}
    </article>)}
  </>
}

export function AccountPrivacy(){
  const [open,setOpen]=useState(false)
  return <section>
    <button type="button" className="secondary" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>Yêu cầu về dữ liệu</button>
    {open && <PrivacyRequests/>}
  </section>
}
export function AdminPrivacy(){
  return <AdminLayout title="Yêu cầu về dữ liệu"><PrivacyRequests admin/></AdminLayout>
}
