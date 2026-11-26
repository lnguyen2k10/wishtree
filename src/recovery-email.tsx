import { useState } from 'react'
import type { FormEvent } from 'react'

export function RecoveryEmail({verified}:{verified?:string|null}) {
  const [email,setEmail]=useState(verified ?? '')
  const [verify,setVerify]=useState(false)
  const [pending,setPending]=useState(false)
  const [message,setMessage]=useState('')

  async function submit(action:'setup'|'confirm',event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    setPending(true)
    setMessage('')
    try{
      const response=await fetch('/api/account/recovery-email/'+action,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))
      })
      if(!response.ok)throw new Error()
      const result=await response.json()
      if(action==='setup'){
        setVerify(true)
        setMessage('Đã gửi mã xác minh. Mã hết hạn sau 20 phút.')
      }else{
        setEmail(result.email)
        setVerify(false)
        setMessage('Email khôi phục đã được xác minh.')
      }
    }catch{setMessage(action==='setup'?'Chưa gửi được mã. Kiểm tra email và mật khẩu.':'Mã không hợp lệ hoặc đã hết hạn.')}
    finally{setPending(false)}
  }

  return <details className="recovery-email">
    <summary>Email khôi phục</summary>
    {email && <p>Email đã xác minh · {email}</p>}
    {verify ? <form onSubmit={event=>void submit('confirm',event)}>
      <label>Mã xác minh email<input name="code" required pattern="[a-f0-9]{64}" maxLength={64}/></label>
      <div className="dialog-actions">
        <button className="secondary" disabled={pending}>Xác minh</button>
        <button type="button" className="secondary" onClick={()=>setVerify(false)}>Nhập lại email</button>
      </div>
    </form> : <form onSubmit={event=>void submit('setup',event)}>
      <label>Email khôi phục<input name="email" type="email" maxLength={254} required autoComplete="email" defaultValue={email}/></label>
      <label>Mật khẩu hiện tại<input name="password" type="password" required autoComplete="current-password"/></label>
      <button className="secondary" disabled={pending}>Gửi mã xác minh</button>
    </form>}
    {message && <p role="status">{message}</p>}
  </details>
}
