import type { Bindings } from './api.ts'

export function recoveryEmailAvailable(env:Bindings) {
  return Boolean(env.SEND_RECOVERY_EMAIL || (env.RECOVERY_EMAIL_API_KEY && env.RECOVERY_EMAIL_FROM))
}

export async function sendRecoveryEmail(env:Bindings,to:string,code:string,purpose:'verify'|'reset') {
  if(env.SEND_RECOVERY_EMAIL)return env.SEND_RECOVERY_EMAIL(to,code,purpose)
  const subject=purpose==='verify'?'Xác minh email khôi phục WishTree':'Mã đặt lại mật khẩu WishTree'
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(7000),
    headers:{Authorization:'Bearer '+env.RECOVERY_EMAIL_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({from:env.RECOVERY_EMAIL_FROM,to:[to],subject,
      text:'Mã của bạn là: '+code+'\n\nMã dùng một lần và hết hạn sau 20 phút. Bạn có thể bỏ qua thư nếu không yêu cầu mã.'})
  })
  if(!response.ok)throw new Error('Email delivery failed')
}
