import type { ReactNode } from 'react'

export function AdminLayout({title,children}:{title:string;children:ReactNode}){
  const pages=[['/admin','Tổng quan'],['/admin/users','Người dùng'],['/admin/campaigns','Chiến dịch'],['/admin/privacy','Yêu cầu dữ liệu'],['/admin/moderation','Kiểm duyệt']]
  return <main className="campaign-admin">
    <a href="/">Về WishTree</a>
    <nav className="campaign-nav" aria-label="Quản trị WishTree">
      {pages.map(([href,label])=><a key={href} href={href} className="secondary"
        aria-current={location.pathname.replace(/\/$/,'')===href?'page':undefined}>{label}</a>)}
    </nav>
    <h1>{title}</h1>
    {children}
  </main>
}
