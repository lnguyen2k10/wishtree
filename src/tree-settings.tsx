import { useState } from 'react'
import type { FormEvent } from 'react'
import { backdrops, garlands, seasons, tracks } from './scene-catalog'

export type Theme = 'christmas' | 'tet'
export type Garland = 'gold' | 'rainbow' | 'off'
export type Backdrop = 'outdoor' | 'lodge' | 'studio'
export type Music = 'gentle' | 'celebration' | 'off'
export type Decoration = {theme:Theme;backdrop:Backdrop;garland:Garland;music:Music}
export type Settings = Decoration & {title:string;opensAt:string}

export function timeInput(value:string) {
  const date=new Date(value)
  return new Date(date.getTime()-date.getTimezoneOffset()*60_000).toISOString().slice(0,16)
}

function Choices<T extends string>({name,value,options,onChange}:{
  name:string;value:T;options:{id:T;label:string;image?:string|null;color?:string}[];onChange:(value:T)=>void
}) {
  return <fieldset className="choice-set">
    <legend>{name}</legend>
    <div className="choice-options">{options.map(option=><button type="button" key={option.id}
      aria-pressed={option.id===value} onClick={()=>onChange(option.id)}>
      {option.image && <img src={option.image} alt=""/>}{option.color && <i className="choice-swatch" aria-hidden="true" style={{background:option.color}}/>}{option.label}
    </button>)}</div>
  </fieldset>
}

export function TreeSettings({slug,title,theme,opensAt,locked,backdrop,garland,music,preview,onSave,onPreview}:Settings & {
  slug:string;locked:boolean;preview?:boolean;onSave:(changes:Settings)=>void;onPreview:(decor:Decoration)=>void
}) {
  const [decor,setDecor]=useState<Decoration>({theme,backdrop,garland,music})
  const [error,setError]=useState('')
  const [pending,setPending]=useState(false)

  function choose<K extends keyof Decoration>(key:K,value:Decoration[K]){
    const next={...decor,[key]:value}
    setDecor(next)
    onPreview(next)
  }

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    setError('')
    setPending(true)
    try{
      const fields=new FormData(event.currentTarget)
      const data={...decor,title:String(fields.get('title')).trim(),opensAt:locked ? opensAt : new Date(String(fields.get('opensAt'))).toISOString()}
      if(!data.title)throw new Error()
      if(!preview){
        const response=await fetch('/api/trees/'+slug+'/settings',{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
        })
        if(!response.ok)throw new Error()
        data.opensAt=(await response.json()).opensAt ?? data.opensAt
      }
      onSave(data)
    }catch{setError('Chưa lưu được cây điều ước.')}
    finally{setPending(false)}
  }

  return <form onSubmit={event=>void save(event)}>
    <Choices name="Cây" value={decor.theme} options={(Object.keys(seasons) as Theme[]).map(id=>({id,label:seasons[id].name,image:seasons[id].tree}))} onChange={value=>choose('theme',value)}/>
    <Choices name="Bối cảnh" value={decor.backdrop} options={(Object.keys(backdrops) as Backdrop[]).map(id=>({id,label:backdrops[id].name,image:id==='outdoor'?seasons[decor.theme].outdoor:backdrops[id].thumbnail}))} onChange={value=>choose('backdrop',value)}/>
    <Choices name="Dây đèn" value={decor.garland} options={(Object.keys(garlands) as Garland[]).map(id=>({id,label:garlands[id].name,color:garlands[id].color}))} onChange={value=>choose('garland',value)}/>
    <Choices name="Nhạc nền" value={decor.music} options={(Object.keys(tracks) as Music[]).map(id=>({id,label:tracks[id]}))} onChange={value=>choose('music',value)}/>
    <label>Tên cây<input name="title" maxLength={60} required defaultValue={title}/></label>
    <label>Giờ mở quà<input type="datetime-local" name="opensAt" defaultValue={timeInput(opensAt)} disabled={locked} required={!locked}/></label>
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={pending}>{pending?'Đang lưu…':'Lưu cây'}</button>
  </form>
}
