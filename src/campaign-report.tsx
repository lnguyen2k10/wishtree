import { useEffect, useState } from 'react'

type ReportRow = {
  id:string|null;label:string;visits:number|null;sent:number;claimed:number;opened:number;allocated:number;redeemed:number
}
type Report = {qrVisits:number;qrSent:number;rows:ReportRow[]}
const headings=['Điểm bán','Lượt mở QR','Lời chúc','Quà đã nhận','Quà đã mở','Voucher đã cấp','Voucher đã đổi']
const formatRate=(count:number,total:number)=>total>0
  ? new Intl.NumberFormat('vi-VN',{style:'percent',maximumFractionDigits:1}).format(count/total) : '—'

function exportReport(slug:string,rows:ReportRow[]){
  const values=rows.map(row=>[row.label,row.visits ?? '',row.sent,row.claimed,row.opened,row.allocated,row.redeemed])
  const csv=[headings,...values].map(row=>row.map(value=>{
    const text=String(value)
    const safe=/^\s*[=+@-]/.test(text)?"'"+text:text
    return '"'+safe.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
  const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
  const link=document.createElement('a')
  link.href=url
  link.download='wishtree-'+slug+'-bao-cao.csv'
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),5000)
}

export function CampaignReport({slug}:{slug:string}){
  const [report,setReport]=useState<Report|null>(null)
  const [error,setError]=useState(false)
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    fetch('/api/campaigns/'+slug+'/report',{signal:controller.signal}).then(async response=>{
      if(!response.ok)throw new Error()
      setReport(await response.json())
    }).catch(()=>{if(!controller.signal.aborted)setError(true)})
    return ()=>controller.abort()
  },[slug,attempt])
  if(error)return <><p role="alert">Chưa tải được báo cáo.</p>
    <button type="button" className="secondary" onClick={()=>{setError(false);setAttempt(value=>value+1)}}>Thử lại</button></>
  if(!report)return <p role="status">Đang tải báo cáo…</p>
  if(!report.rows.length)return <p>Chưa có điểm bán hoặc lượt gửi quà.</p>
  return <section aria-label="Báo cáo theo điểm bán">
    <p><strong>{report.qrSent}</strong> lời chúc từ <strong>{report.qrVisits}</strong> lượt mở QR
      {' · '}{formatRate(report.qrSent,report.qrVisits)} lời chúc trên lượt mở.</p>
    <p className="privacy">Một người có thể mở QR nhiều lần. Chỉ số tính theo lượt mở.</p>
    <div className="campaign-report-table" role="region" aria-label="Số liệu chiến dịch" tabIndex={0}>
      <table>
        <thead><tr>{headings.map(heading=><th scope="col" key={heading}>{heading}</th>)}</tr></thead>
        <tbody>{report.rows.map(row=><tr key={row.id ?? 'direct'}>
          <th scope="row">{row.label}</th><td>{row.visits ?? '—'}</td><td>{row.sent}</td><td>{row.claimed}</td>
          <td>{row.opened}</td><td>{row.allocated}</td><td>{row.redeemed}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <button type="button" className="secondary" onClick={()=>exportReport(slug,report.rows)}>Tải báo cáo CSV</button>
  </section>
}
