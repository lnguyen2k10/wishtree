import { useEffect,useState } from 'react'
import type { FormEvent } from 'react'
import { AdminLayout } from './admin-layout'

type Metrics={checkedAt:string;accounts:number;suspended:number;campaigns:number;pending:number;receiving:number;pendingReports:number}
type User={id:string;username:string;displayName:string;suspendedAt:string|null;isAdmin:boolean}

async function loadAdmin<T>(path:string,options?:RequestInit):Promise<T>{
  const response=await fetch('/api/admin'+path,options)
  if(!response.ok)throw new Error(response.status===403?'Cần đăng nhập bằng tài khoản quản trị.'
    : response.status===409?'Trạng thái đã thay đổi hoặc tài khoản được bảo vệ.':'Chưa tải được dữ liệu quản trị.')
  return response.json()
}

const errorMessage=(error:unknown)=>error instanceof Error?error.message:'Yêu cầu chưa thành công.'

export function AdminOverview(){
  const [metrics,setMetrics]=useState<Metrics|null>(null)
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    loadAdmin<Metrics>('/overview',{signal:controller.signal}).then(setMetrics)
      .catch(error=>{if(!controller.signal.aborted)setError(errorMessage(error))})
    return ()=>controller.abort()
  },[attempt])
  const refresh=()=>{setMetrics(null);setError('');setAttempt(value=>value+1)}
  return <AdminLayout title="Tổng quan quản trị">
    {!metrics && !error && <p role="status">Đang tải số liệu…</p>}
    {error && <p role="alert">{error}</p>}
    {metrics && <>
      <p role="status">Đã kết nối cơ sở dữ liệu lúc {new Intl.DateTimeFormat('vi-VN',{timeStyle:'medium',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(metrics.checkedAt))} (giờ Việt Nam).</p>
      <dl className="campaign-stats">
        <div><dt>Tài khoản</dt><dd>{metrics.accounts}</dd></div>
        <div><dt>Đã khóa</dt><dd>{metrics.suspended}</dd></div>
        <div><dt>Chiến dịch</dt><dd>{metrics.campaigns}</dd></div>
        <div><dt>Chờ duyệt</dt><dd>{metrics.pending}</dd></div>
        <div><dt>Đang nhận quà</dt><dd>{metrics.receiving}</dd></div>
        <div><dt>Báo cáo chờ xem xét</dt><dd>{metrics.pendingReports}</dd></div>
      </dl>
      <p className="privacy">Hiện chưa có số liệu hàng đợi.</p>
    </>}
    <button type="button" className="secondary" disabled={!metrics && !error} onClick={refresh}>Làm mới số liệu</button>
  </AdminLayout>
}

export function AdminUsers(){
  const [query,setQuery]=useState('')
  const [search,setSearch]=useState('')
  const [users,setUsers]=useState<User[]>([])
  const [next,setNext]=useState<string|null>(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  const [selected,setSelected]=useState<User|null>(null)

  async function load(value:string,after?:string){
    setBusy(true)
    setError('')
    try{
      const params=new URLSearchParams({q:value})
      if(after)params.set('after',after)
      const result=await loadAdmin<{users:User[];next:string|null}>('/users?'+params)
      setUsers(current=>after?[...current,...result.users]:result.users)
      setNext(result.next)
    }catch(error){setError(errorMessage(error))}
    finally{setBusy(false)}
  }

  useEffect(()=>{void load('')},[])
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    setSelected(null)
    const value=query.trim()
    setSearch(value)
    setUsers([])
    setNext(null)
    void load(value)
  }

  async function change(user:User){
    setBusy(true)
    setError('')
    try{
      await loadAdmin('/users/'+user.id+'/status',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({suspended:!user.suspendedAt})
      })
      setSelected(null)
      await load(search)
    }catch(error){setError(errorMessage(error));setBusy(false)}
  }

  return <AdminLayout title="Quản lý người dùng">
    <form onSubmit={submit}>
      <label>Tên đăng nhập hoặc tên hiển thị<input type="search" value={query} maxLength={60} onChange={event=>setQuery(event.target.value)}/></label>
      <button className="primary" disabled={busy}>Tìm tài khoản</button>
    </form>
    {busy && <p role="status">Đang xử lý…</p>}
    {error && <p role="alert">{error}</p>}
    {!busy && !error && !users.length && <p>Không tìm thấy tài khoản.</p>}
    {users.map(user=><article key={user.id}>
      <h2>{user.displayName}</h2>
      <p>@{user.username} · {user.isAdmin?'Quản trị viên':user.suspendedAt?'Đã khóa':'Đang hoạt động'}</p>
      {!user.isAdmin && (selected?.id===user.id ? <div className="dialog-actions">
        <button type="button" className="primary" disabled={busy} onClick={()=>void change(user)}>
          {user.suspendedAt?'Xác nhận mở khóa':'Xác nhận khóa'}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={()=>setSelected(null)}>Hủy</button>
      </div> : <button type="button" className="secondary" disabled={busy} onClick={()=>setSelected(user)}>
        {user.suspendedAt?'Mở khóa tài khoản':'Khóa tài khoản'}
      </button>)}
    </article>)}
    {next && <button className="secondary" disabled={busy} onClick={()=>void load(search,next)}>Xem thêm</button>}
  </AdminLayout>
}
