import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { RecoveryEmail } from './recovery-email'

type Action = 'login' | 'register' | 'recover'
export type Account = { slug:string; displayName:string; recoveryEmail?:string|null; emailAvailable?:boolean }

export function AccountForm({account,onLogout}: {account:Account|null;onLogout:()=>void}) {
  const [action,setAction] = useState<Action>('login')
  const [allowsEmail,setAllowsEmail]=useState(false)
  const [emailMethod,setEmailMethod]=useState(false)
  const [emailMessage,setEmailMessage]=useState('')
  useEffect(()=>{
    if(account)return
    const cancel=new AbortController()
    fetch('/api/account/recovery-email/status',{signal:cancel.signal}).then(async response=>{
      if(response.ok)setAllowsEmail((await response.json()).available)
    }).catch(()=>{})
    return ()=>cancel.abort()
  },[account])
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [recovered,setRecovered] = useState(false)
  const [created,setCreated] = useState<{slug:string; recoveryCode:string}|null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/account/' + action, {
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...Object.fromEntries(new FormData(event.currentTarget)),method:emailMethod?'email':'code'})
      })
      const data = await response.json()
      if (!response.ok) {
        setError(data.error === 'username_taken' ? 'Tên đăng nhập đã được sử dụng.'
          : data.error === 'invalid_credentials' ? 'Tên đăng nhập hoặc mật khẩu chưa đúng.'
          : data.error === 'invalid_recovery' ? 'Mã khôi phục không hợp lệ hoặc đã được dùng.'
          : 'Chưa thể tiếp tục. Hãy kiểm tra thông tin và thử lại.')
        return
      }
      if (data.recoveryCode) {setRecovered(action==='recover');setCreated(data)}
      else location.assign('/cay/' + data.slug)
    } catch { setError('Chưa kết nối được với máy chủ.') }
    finally { setBusy(false) }
  }

  if (created) return <>
    <p>Lưu mã khôi phục ở nơi riêng tư. Mã này chỉ dùng được một lần.</p>
    <label>Mã khôi phục<input value={created.recoveryCode} readOnly onFocus={event=>event.currentTarget.select()}/></label>
    {recovered ? <button className="primary" onClick={()=>{setCreated(null);setAction('login')}}>Đăng nhập lại</button>
      : <a className="primary" href={'/cay/' + created.slug}>Mở cây của tôi</a>}
  </>

  if (account) return <>
    <p>{account.displayName}</p>
    <div className="dialog-actions">
      <a className="primary" href={'/cay/' + account.slug}>Mở cây của tôi</a>
      <button className="secondary" onClick={async () => {
        try {
          const response = await fetch('/api/account/logout',{method:'POST'})
          if (!response.ok) throw new Error()
          onLogout()
        } catch { setError('Chưa đăng xuất được. Hãy thử lại.') }
      }}>Đăng xuất</button>
    </div>
    {account.emailAvailable && <RecoveryEmail verified={account.recoveryEmail}/>}
    {error && <p role="alert">{error}</p>}
  </>

  return <>
    <div className="account-tabs">
      {([['login','Đăng nhập'],['register','Tạo tài khoản'],['recover','Khôi phục']] as const).map(([key,label]) =>
        <button type="button" className="secondary" key={key} disabled={busy} aria-pressed={action===key}
          onClick={()=>{setAction(key);setError('');setEmailMethod(false);setEmailMessage('')}}>{label}</button>)}
    </div>
    <form key={action} onSubmit={event=>void submit(event)}>
      <label>Tên đăng nhập<input name="username" required pattern="[a-z0-9_]{3,24}" maxLength={24}
        autoComplete="username" autoCapitalize="none" placeholder="vd. nguyen_minh"/></label>
      {action === 'register' && <label>Tên hiển thị<input name="displayName" required maxLength={60} autoComplete="nickname"/></label>}
      {action==='recover' && allowsEmail && <label>Cách khôi phục<select value={emailMethod?'email':'code'}
        onChange={event=>{setEmailMethod(event.target.value==='email');setEmailMessage('')}}>
        <option value="code">Mã khôi phục đã lưu</option><option value="email">Email đã xác minh</option>
      </select></label>}
      {action==='recover' && emailMethod && <button type="button" className="secondary" onClick={async event=>{
        const username=String(new FormData(event.currentTarget.form!).get('username') ?? '')
        if(!/^[a-z0-9_]{3,24}$/.test(username)){setEmailMessage('Nhập tên đăng nhập trước.');return}
        try{
          const response=await fetch('/api/account/recovery-email/request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username})})
          if(!response.ok)throw new Error()
          setEmailMessage('Nếu tài khoản có email đã xác minh, mã đặt lại sẽ được gửi đến email đó.')
        }catch{setEmailMessage('Chưa xử lý được yêu cầu. Hãy thử lại.')}
      }}>Gửi mã qua email</button>}
      {emailMessage && <p role="status">{emailMessage}</p>}
      {action==='recover' && <label>{emailMethod?'Mã nhận qua email':'Mã khôi phục'}<input name="recoveryCode" required pattern="[a-f0-9]{64}" maxLength={64}/></label>}
      <label>{action === 'recover' ? 'Mật khẩu mới' : 'Mật khẩu'}<input type="password" name="password"
        required minLength={12} maxLength={128} autoComplete={action==='login'?'current-password':'new-password'}/></label>
      {action !== 'login' && <p className="privacy">Dùng ít nhất 12 ký tự cho mật khẩu.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy?'Đang xử lý…':action==='register'?'Tạo cây cá nhân':action==='recover'?'Đổi mật khẩu':'Đăng nhập'}</button>
    </form>
  </>
}
