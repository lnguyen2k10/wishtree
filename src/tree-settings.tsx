import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { prepareBackground, treeSizes, type TreeSize } from './tree-media'
import { backdrops, garlands, seasons, tracks } from './scene-catalog'

export type Theme = 'christmas' | 'tet'
export type Garland = 'gold' | 'rainbow' | 'off'
export type Backdrop = 'outdoor' | 'lodge' | 'studio'
export type Music = 'gentle' | 'celebration' | 'off'
export type Decoration = {theme:Theme;backdrop:Backdrop;garland:Garland;music:Music;size?:TreeSize;photo?:string|null}
export type Settings = Decoration & {title:string;opensAt:string}

export function treeBackgroundUrl(slug:string,version:string|null|undefined){
  return version ? '/api/trees/'+encodeURIComponent(slug)+'/background?v='+encodeURIComponent(version) : null
}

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

export function TreeSettings({slug,title,theme,opensAt,locked,backdrop,garland,music,size,photo,preview,onSave,onPreview}:Settings & {
  slug:string;locked:boolean;preview?:boolean;onSave:(changes:Settings)=>void;onPreview:(decor:Decoration)=>void
}) {
  const [decor,setDecor]=useState<Decoration>({theme,backdrop,garland,music,size:size ?? 'medium',photo})
  const [upload,setUpload]=useState<string|null|undefined>(undefined)
  const [preparing,setPreparing]=useState(false)
  const [error,setError]=useState('')
  const [pending,setPending]=useState(false)
  const active=useRef(true)
  const currentDecor=useRef(decor)
  const previewDecoration=useRef(onPreview)
  useEffect(()=>{previewDecoration.current=onPreview},[onPreview])
  useEffect(()=>{
    active.current=true
    return ()=>{active.current=false}
  },[])

  function choose<K extends keyof Decoration>(key:K,value:Decoration[K]){
    const next={...currentDecor.current,[key]:value}
    currentDecor.current=next
    setDecor(next)
    previewDecoration.current(next)
  }

  async function pickPhoto(file:File){
    setPreparing(true)
    setError('')
    try{
      const image=await prepareBackground(file)
      if(!active.current)return
      setUpload(image)
      choose('photo',image)
    }catch(error){
      setError(error instanceof Error?error.message:'Chưa mở được ảnh nền.')
    }finally{setPreparing(false)}
  }

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(preparing || pending)return
    setError('')
    setPending(true)
    try{
      const fields=new FormData(event.currentTarget)
      const data={...decor,title:String(fields.get('title')).trim(),opensAt:locked ? opensAt : new Date(String(fields.get('opensAt'))).toISOString()}
      if(!data.title)throw new Error()
      if(!preview){
        const response=await fetch('/api/trees/'+slug+'/settings',{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,photo:upload})
        })
        if(!response.ok)throw new Error()
        const saved=await response.json() as {opensAt:string;size:TreeSize;backgroundVersion:string|null}
        data.opensAt=saved.opensAt
        data.size=saved.size
        data.photo=treeBackgroundUrl(slug,saved.backgroundVersion)
      }
      if(active.current)onSave(data)
    }catch{setError('Chưa lưu được cây điều ước.')}
    finally{setPending(false)}
  }

  return <form onSubmit={event=>void save(event)}>
    <Choices name="Cây" value={decor.theme} options={(Object.keys(seasons) as Theme[]).map(id=>({id,label:seasons[id].name,image:seasons[id].tree}))} onChange={value=>choose('theme',value)}/>
    <Choices name="Kích cỡ cây" value={decor.size ?? 'medium'} options={(Object.keys(treeSizes) as TreeSize[]).map(id=>({id,label:treeSizes[id].label}))} onChange={value=>choose('size',value)}/>
    <Choices name="Bối cảnh" value={decor.backdrop} options={(Object.keys(backdrops) as Backdrop[]).map(id=>({id,label:backdrops[id].name,image:id==='outdoor'?seasons[decor.theme].outdoor:backdrops[id].thumbnail}))} onChange={value=>choose('backdrop',value)}/>
    <label>Ảnh nền riêng<input type="file" accept="image/jpeg,image/png,image/webp" disabled={preparing || pending} onChange={event=>{
      const file=event.currentTarget.files?.[0]
      event.currentTarget.value=''
      if(file)void pickPhoto(file)
    }}/></label>
    {!preview && <p className="privacy">Khi lưu, bất kỳ ai mở liên kết cây đều xem được ảnh nền này.</p>}
    {decor.photo && <button type="button" className="secondary" disabled={preparing || pending} onClick={()=>{setUpload(null);choose('photo',null)}}>Gỡ ảnh nền</button>}
    {preparing && <p role="status">Đang xử lý ảnh…</p>}
    <Choices name="Dây đèn" value={decor.garland} options={(Object.keys(garlands) as Garland[]).map(id=>({id,label:garlands[id].name,color:garlands[id].color}))} onChange={value=>choose('garland',value)}/>
    <Choices name="Nhạc nền" value={decor.music} options={(Object.keys(tracks) as Music[]).map(id=>({id,label:tracks[id]}))} onChange={value=>choose('music',value)}/>
    <label>Tên cây<input name="title" maxLength={60} required defaultValue={title}/></label>
    <label>Giờ mở quà<input type="datetime-local" name="opensAt" defaultValue={timeInput(opensAt)} disabled={locked} required={!locked}/></label>
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={pending || preparing}>{pending?'Đang lưu…':'Lưu cây'}</button>
  </form>
}
