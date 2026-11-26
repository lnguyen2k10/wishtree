import { useState } from 'react'
import type { FormEvent } from 'react'

type Action = 'login' | 'register' | 'recover'
export type Account = { slug:string; displayName:string }

export function AccountForm({account,onLogout}: {account:Account|null;onLogout:()=>void}) {
  const [action,setAction] = useState<Action>('login')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [created,setCreated] = useState<{slug:string; recoveryCode:string}|null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/account/' + action, {
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))
      })
      const data = await response.json()
      if (!response.ok) {
        setError(data.error === 'username_taken' ? 'Tên đăng nhập đã được sử dụng.'
          : data.error === 'invalid_credentials' ? 'Tên đăng nhập hoặc mật khẩu chưa đúng.'
          : data.error === 'invalid_recovery' ? 'Mã khôi phục không hợp lệ hoặc đã được dùng.'
          : 'Chưa thể tiếp tục. Hãy kiểm tra thông tin và thử lại.')
        return
      }
      if (action === 'recover') setAction('login')
      else if (data.recoveryCode) setCreated(data)
      else location.assign('/cay/' + data.slug)
    } catch { setError('Chưa kết nối được với máy chủ.') }
    finally { setBusy(false) }
  }

  if (created) return <>
    <p>Lưu mã khôi phục ở nơi riêng tư. Mã này chỉ dùng được một lần.</p>
    <label>Mã khôi phục<input value={created.recoveryCode} readOnly onFocus={event=>event.currentTarget.select()}/></label>
    <a className="primary" href={'/cay/' + created.slug}>Mở cây của tôi</a>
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
    {error && <p role="alert">{error}</p>}
  </>

  return <>
    <div className="account-tabs">
      {([['login','Đăng nhập'],['register','Tạo tài khoản'],['recover','Khôi phục']] as const).map(([key,label]) =>
        <button type="button" className="secondary" key={key} disabled={busy} aria-pressed={action===key}
          onClick={()=>{setAction(key);setError('')}}>{label}</button>)}
    </div>
    <form key={action} onSubmit={event=>void submit(event)}>
      <label>Tên đăng nhập<input name="username" required pattern="[a-z0-9_]{3,24}" maxLength={24}
        autoComplete="username" autoCapitalize="none" placeholder="vd. nguyen_minh"/></label>
      {action === 'register' && <label>Tên hiển thị<input name="displayName" required maxLength={60} autoComplete="nickname"/></label>}
      {action === 'recover' && <label>Mã khôi phục<input name="recoveryCode" required pattern="[a-f0-9]{64}" maxLength={64}/></label>}
      <label>{action === 'recover' ? 'Mật khẩu mới' : 'Mật khẩu'}<input type="password" name="password"
        required minLength={12} maxLength={128} autoComplete={action==='login'?'current-password':'new-password'}/></label>
      {action !== 'login' && <p className="privacy">Dùng ít nhất 12 ký tự cho mật khẩu.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy?'Đang xử lý…':action==='register'?'Tạo cây cá nhân':action==='recover'?'Đổi mật khẩu':'Đăng nhập'}</button>
    </form>
  </>
}
