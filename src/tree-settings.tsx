import { useState } from 'react'
import type { FormEvent } from 'react'

export type Theme = 'christmas' | 'tet'
export type Garland = 'gold' | 'rainbow' | 'off'
export type Backdrop = 'outdoor' | 'lodge' | 'studio'
export type Music = 'gentle' | 'celebration' | 'off'
type Settings = {title:string;theme:Theme;opensAt:string;backdrop:Backdrop;garland:Garland;music:Music}
export function timeInput(value:string) {
  const date=new Date(value)
  return new Date(date.getTime()-date.getTimezoneOffset()*60_000).toISOString().slice(0,16)
}

export function TreeSettings({slug,title,theme,opensAt,locked,backdrop,garland,music,preview,onSave}:{
  slug:string;title:string;theme:Theme;opensAt:string;locked:boolean;backdrop:Backdrop;garland:Garland;music:Music;preview?:boolean;onSave:(changes:Settings)=>void
}) {
  const [error,setError]=useState('')
  const [pending,setPending]=useState(false)
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    setError('')
    setPending(true)
    try{
      const fields=Object.fromEntries(new FormData(event.currentTarget))
      const data={...fields,opensAt:locked ? opensAt : new Date(String(fields.opensAt)).toISOString()} as Settings
      if(preview){onSave(data);return}
      const response=await fetch('/api/trees/'+slug+'/settings',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(data)
      })
      if(!response.ok)throw new Error()
      onSave(data)
    }catch{setError('Chưa lưu được cây điều ước.')}
    finally{setPending(false)}
  }
  return <form onSubmit={event=>void save(event)}>
    <label>Tên cây<input name="title" maxLength={60} required defaultValue={title}/></label>
    <label>Mùa lễ<select name="theme" defaultValue={theme}><option value="christmas">Giáng sinh</option><option value="tet">Tết Nguyên đán</option></select></label>
    <label>Bối cảnh<select name="backdrop" defaultValue={backdrop}>
      <option value="outdoor">Ngoài trời</option><option value="lodge">Nhà gỗ</option><option value="studio">Phông sân khấu</option>
    </select></label>
    <label>Dây đèn<select name="garland" defaultValue={garland}>
      <option value="gold">Ánh vàng</option><option value="rainbow">Nhiều màu</option><option value="off">Tắt dây đèn</option>
    </select></label>
    <label>Nhạc nền<select name="music" defaultValue={music}>
      <option value="gentle">Êm dịu</option><option value="celebration">Rộn ràng</option><option value="off">Tắt nhạc nền</option>
    </select></label>
    <label>Giờ mở quà theo giờ thiết bị<input type="datetime-local" name="opensAt" defaultValue={timeInput(opensAt)} disabled={locked} required={!locked}/></label>
    {locked && <p className="privacy">Giờ mở quà đã đến.</p>}
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={pending}>Lưu cây</button>
  </form>
}
