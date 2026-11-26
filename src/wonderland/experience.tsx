import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { ArrowLeft, Gift, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import { durations, loadLedger, skins, writeLedger, type Ledger, type Motion, type Parcel } from './contract'
import QRCode from 'qrcode'
import { LayeredScene } from '../layered-scene'
import { backdrops, garlands, seasons, tracks } from '../scene-catalog'
import { startTreeMusic } from '../tree-music'
import { designLink, prepareBackground, readDecoration, saveDecoration, treeSizes, type ReviewDecoration } from './decoration'
import { playCues } from './sound'
import './style.css'

const Stage=lazy(()=>import('./stage'))
type Panel='pick'|'compose'|'sent'|'inventory'|'result'|'settings'|'share'|null
class StageBoundary extends Component<{children:ReactNode; fallback:()=>void},{failed:boolean}>{
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.fallback()}
  render(){return this.state.failed ? null : this.props.children}
}
const ignoreAnchors=()=>{}
const sampleWishes=[
  'Chúc bạn một mùa Giáng sinh an lành và ấm áp!',
  'Mong những điều bạn đang ấp ủ sẽ sớm thành hiện thực.',
]

function CeremonyCountdown({started}:{started:number}){
  const [seconds,setSeconds]=useState(3)
  useEffect(()=>{
    const update=()=>setSeconds(Math.max(0,3-Math.floor((performance.now()-started)/1000)))
    update()
    const timers=[1,2,3].map(second=>window.setTimeout(update,Math.max(0,started+second*1000-performance.now())))
    return ()=>timers.forEach(clearTimeout)
  },[started])
  return seconds>0?<span className="wl-ceremony-count" aria-hidden="true">{seconds}</span>:null
}

const motionLabels={intro:'Bước vào Wonderland',send:'Điều ước đang bay lên cây',ceremony:'Lễ khai mở',open:'Điều kỳ diệu trong hộp quà'}

export default function Wonderland(){
  const [entered,setEntered]=useState(()=>new URLSearchParams(location.search).has('design'))
  const [decor,setDecor]=useState(readDecoration)
  const [draft,setDraft]=useState<ReviewDecoration|null>(null)
  const [qr,setQr]=useState('')
  const [copied,setCopied]=useState(false)
  const [preparingPhoto,setPreparingPhoto]=useState(false)
  const photoRequest=useRef(0)
  const currentDecor=draft ?? decor
  const shareUrl=useMemo(()=>designLink(decor),[decor])
  const [panel,setPanel]=useState<Panel>(null)
  const [ledger,setLedger]=useState(loadLedger)
  const [motion,setMotion]=useState<Motion|null>(null)
  const [selected,setSelected]=useState(0)
  const [sender,setSender]=useState('')
  const [wish,setWish]=useState('')
  const [anonymous,setAnonymous]=useState(false)
  const [error,setError]=useState('')
  const [parcel,setParcel]=useState<Parcel>()
  const [muted,setMuted]=useState(true)
  const [still,setStill]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [renderStage,setRenderStage]=useState(true)
  const showFallback=useCallback(()=>{setChristmasReady(false);setRenderStage(false)},[])
  const [christmasReady,setChristmasReady]=useState(false)
  const ready=currentDecor.theme==='christmas' && christmasReady
  const musicStop=useRef<(()=>void)|undefined>(undefined)
  const audio=useRef<AudioContext|null>(null)
  const dock=useRef<HTMLElement>(null)
  const sheet=useRef<HTMLDivElement>(null)
  const wishField=useRef<HTMLTextAreaElement>(null)
  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)')
    const listener=()=>setStill(media.matches)
    media.addEventListener('change',listener)
    return ()=>media.removeEventListener('change',listener)
  },[])
  useEffect(()=>{if(panel)sheet.current?.focus()},[panel])
  useEffect(()=>{
    const element=dock.current
    const root=element?.closest<HTMLElement>('.wl')
    if(!element || !root)return
    const fit=()=>root.style.setProperty('--wl-dock-height',element.offsetHeight+'px')
    const observer=new ResizeObserver(fit)
    fit()
    observer.observe(element)
    return ()=>observer.disconnect()
  },[entered,panel,motion])
  useEffect(()=>()=>{void audio.current?.close();musicStop.current?.()},[])
  useEffect(()=>{
    if(muted)return
    try{musicStop.current=startTreeMusic(currentDecor.theme,currentDecor.music)}catch{}
    return ()=>{musicStop.current?.();musicStop.current=undefined}
  },[muted,currentDecor.theme,currentDecor.music])
  useEffect(()=>{
    if(panel!=='share')return
    let cancelled=false
    void QRCode.toDataURL(shareUrl,{width:220,margin:2}).then(data=>{if(!cancelled)setQr(data)}).catch(()=>{})
    return ()=>{cancelled=true}
  },[panel,shareUrl])
  useEffect(()=>{
    if(!motion || muted || !audio.current)return
    const cue=playCues(audio.current,motion.kind,.44,(performance.now()-motion.at)/1000)
    return ()=>cue.disconnect()
  },[motion,muted])
  function save(value:Ledger){
    try{writeLedger(value);setLedger(value);setError('');return true}
    catch{setError('Thiết bị chưa lưu được thay đổi. Vui lòng thử lại.');return false}
  }
  function finish(current:Motion){
    setMotion(null)
    switch(current.kind){
      case 'send':setPanel('sent');break
      case 'ceremony':setPanel('inventory');break
      case 'open':setPanel('result');break
    }
  }
  useEffect(()=>{
    if(!motion)return
    if(still){finish(motion);return}
    const timer=window.setTimeout(()=>finish(motion),Math.max(0,motion.at+motion.length*1000-performance.now()))
    return ()=>clearTimeout(timer)
  },[motion,still])
  function start(kind:Motion['kind'],item?:Parcel){
    const current={kind,at:performance.now(),length:durations[kind],parcel:item}
    setPanel(null)
    if(still)finish(current)
    else setMotion(current)
  }
  function toggleAudio(){
    if(muted){
      try{
        audio.current ??= new AudioContext()
        void audio.current.resume().then(()=>setMuted(false)).catch(()=>setMuted(true))
      }catch{setMuted(true)}
    }else setMuted(true)
  }
  function send(event:FormEvent){
    event.preventDefault()
    const message=wish.trim()
    if(!message){setError('Hãy viết một lời chúc trước khi gửi.');return}
    const latest=loadLedger()
    const occupied=new Set(latest.parcels.map(gift=>gift.slot))
    const slot=Array.from({length:1000},(_,index)=>index).find(index=>!occupied.has(index))
    if(slot===undefined){setError('Cây đã đủ 1.000 hộp quà.');return}
    const item={id:crypto.randomUUID(),slot,skin:selected,sender:anonymous?'Ẩn danh':sender.trim() || 'Một người bạn',wish:message,opened:false}
    if(!save({...latest,parcels:[...latest.parcels,item]}))return
    setParcel(item);setWish('');setSender('');setAnonymous(false)
    start('send',item)
  }
  function ceremony(){
    if(save({...loadLedger(),ceremonySeen:true}))start('ceremony')
  }
  function open(item:Parcel,replay=false){
    setError('')
    const latest=loadLedger()
    const current=latest.parcels.find(gift=>gift.id===item.id)
    if(!current)return
    if(current.opened && !replay){setParcel(current);setPanel('result');return}
    const opened={...current,opened:true}
    if(!save({...latest,parcels:latest.parcels.map(gift=>gift.id===opened.id?opened:gift)}))return
    setParcel(opened);start('open',opened)
  }
  const changePanel=(next:Panel)=>{
    setError('')
    photoRequest.current++
    setPreparingPhoto(false)
    setDraft(next==='settings'?{...decor}:null)
    if(next==='share'){setCopied(false);setQr('')}
    setPanel(next)
  }
  function updateDraft<K extends keyof ReviewDecoration>(key:K,value:ReviewDecoration[K]){
    setDraft(previous=>previous?{...previous,[key]:value}:previous)
  }
  async function chooseBackground(file:File){
    const request=++photoRequest.current
    setPreparingPhoto(true)
    setError('')
    try{
      const photo=await prepareBackground(file)
      if(request===photoRequest.current)updateDraft('photo',photo)
    }catch(error){
      if(request===photoRequest.current)setError(error instanceof Error?error.message:'Chưa mở được ảnh nền.')
    }finally{
      if(request===photoRequest.current)setPreparingPhoto(false)
    }
  }
  function commitDecoration(event:FormEvent){
    event.preventDefault()
    const title=draft?.title.trim()
    if(!draft || !title || preparingPhoto)return
    try{
      const next={...draft,title}
      saveDecoration(next)
      setDecor(next)
      changePanel(null)
    }catch{setError('Chưa lưu được trang trí trên thiết bị này.')}
  }
  const sceneGifts=useMemo(()=>ledger.parcels.map(item=>({s:item.slot,v:item.skin})),[ledger.parcels])
  const layered=currentDecor.theme==='tet' || currentDecor.backdrop!=='outdoor' || !!currentDecor.photo || !renderStage
  useEffect(()=>{if(currentDecor.theme==='tet')setChristmasReady(false)},[currentDecor.theme])
  const treeScale=treeSizes[currentDecor.size].scale
  const visibleSkin=panel==='pick'||panel==='compose'?selected:null
  return <main className="wl" style={{'--wl-tree-scale':treeScale} as CSSProperties} data-tree-size={currentDecor.size} data-custom-backdrop={layered} data-panel={panel ?? undefined} data-rendered={ready} data-motion={motion?.kind} data-entered={entered}>
    {entered && currentDecor.photo && <img className="wl-own-background" src={currentDecor.photo} alt="" aria-hidden="true"/>}
    <div className="wl-world">
      {entered && layered && <LayeredScene theme={currentDecor.theme} backdrop={currentDecor.backdrop} garland={currentDecor.garland}
        gifts={sceneGifts} landing={motion?.kind==='send'?motion.parcel?.slot ?? null:null} style={motion?.parcel?.skin ?? selected}
        phase={motion?.kind==='open'?5:0} visibleTree={!ready} hideBackdrop={!!currentDecor.photo} onReady={ignoreAnchors}/>}
      {entered && currentDecor.theme==='christmas' && renderStage && <StageBoundary fallback={showFallback}><Suspense fallback={null}>
        <Stage motion={motion} selection={visibleSkin} parcels={ledger.parcels} paused={!!panel} still={still} garland={currentDecor.garland} treeScale={treeScale}
          ready={()=>setChristmasReady(true)} onParcel={item=>{const selected=ledger.parcels.find(parcel=>parcel.id===item.id);if(selected)open(selected)}} onUnavailable={showFallback}/>
      </Suspense></StageBoundary>}
    </div>
    <div className="wl-shade" aria-hidden="true"/>
    <header className="wl-header">
      <span className="wl-brand"><Sparkles size={19}/> WishTree</span>
        {import.meta.env.VITE_VISUAL_PREVIEW==='1' && <a className="wl-secondary wl-company" href="/cay/thuong-hieu-demo">Cây công ty mẫu</a>}
      <button className="wl-icon" onClick={toggleAudio} aria-label={muted?'Bật âm thanh':'Tắt âm thanh'}>{muted?<VolumeX size={19}/>:<Volume2 size={19}/>}</button>
    </header>
    {!entered && <section className="wl-intro">
      <h1>WishTree<br/>Wonderland</h1>
      <button className="wl-primary" onClick={()=>{setEntered(true);start('intro')}}>Bước vào Wonderland</button>
    </section>}
    {entered && !motion && !panel && <section ref={dock} className="wl-dock" aria-label="Wonderland">
      <h1>{decor.title}</h1>
      <p>{decor.theme==='tet'?'Cây mai đón Tết':'Cây Giáng sinh'}</p>
      <div className="wl-actions">
        <button className="wl-primary" onClick={()=>changePanel('pick')}><Gift size={18}/> Gửi một điều ước</button>
        <button className="wl-secondary" onClick={()=>changePanel('inventory')}>Kho quà <span>{ledger.parcels.length}</span></button>
        <button className="wl-secondary" onClick={()=>changePanel('settings')}>Trang trí cây</button>
        <button className="wl-secondary" onClick={()=>changePanel('share')}>Chia sẻ cây</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>}
    {motion && <section className="wl-film" aria-label={motionLabels[motion.kind]}>
      <p role="status">{motionLabels[motion.kind]}</p>
      {motion.kind==='ceremony' && <CeremonyCountdown started={motion.at}/>}
      {!ready && motion.kind==='open' && <div aria-hidden="true" className="wl-envelope">✦</div>}
      {!ready && (motion.kind==='send'||motion.kind==='open') && <div aria-hidden="true" className="wl-fallback-gift"/>}
      {!ready && motion.kind==='ceremony' && <div aria-hidden="true" className="wl-fallback-sparks"/>}
      <button className="wl-secondary" onClick={()=>finish(motion)}>Bỏ qua</button>
    </section>}
    {panel && <div className="wl-sheet" role="dialog" aria-label={{pick:'Chọn hộp quà',compose:'Viết lời chúc',sent:'Đã gửi quà',inventory:'Kho quà',result:'Lời chúc trong hộp',settings:'Trang trí cây',share:'Chia sẻ cây'}[panel]} tabIndex={-1} ref={sheet}
      onKeyDown={event=>{if(event.key==='Escape')changePanel(null)}}>
      <div className="wl-sheet-title">
        <h2>{{pick:'Chọn hộp quà',compose:'Viết lời chúc',sent:'Quà đã lên cây',inventory:'Kho quà',result:'Lời chúc trong hộp',settings:'Trang trí cây',share:'Chia sẻ cây'}[panel]}</h2>
        <button className="wl-icon" aria-label="Đóng" onClick={()=>changePanel(null)}><X size={19}/></button>
      </div>
      {panel==='settings' && draft && <form onSubmit={commitDecoration}>
        <label>Tên cây<input required maxLength={60} value={draft.title} onChange={event=>updateDraft('title',event.target.value)}/></label>
        <label>Loại cây<select value={draft.theme} onChange={event=>updateDraft('theme',event.target.value as ReviewDecoration['theme'])}>
          {Object.entries(seasons).map(([id,item])=><option key={id} value={id}>{id==='tet'?'Cây mai đón Tết':item.name}</option>)}
        </select></label>
        <label>Kích cỡ cây<select value={draft.size} onChange={event=>updateDraft('size',event.target.value as ReviewDecoration['size'])}>
          {Object.entries(treeSizes).map(([id,item])=><option key={id} value={id}>{item.label}</option>)}
        </select></label>
        <label>Bối cảnh<select value={draft.backdrop} onChange={event=>updateDraft('backdrop',event.target.value as ReviewDecoration['backdrop'])}>
          {Object.entries(backdrops).map(([id,item])=><option key={id} value={id}>{item.name}</option>)}
        </select></label>
        <label>Ảnh nền riêng<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>{
          const file=event.currentTarget.files?.[0]
          event.currentTarget.value=''
          if(file)void chooseBackground(file)
        }}/></label>
        {preparingPhoto && <p role="status">Đang xử lý ảnh nền…</p>}
        {draft.photo && <button type="button" className="wl-secondary" disabled={preparingPhoto} onClick={()=>updateDraft('photo',undefined)}>Gỡ ảnh nền</button>}
        <label>Dây đèn<select value={draft.garland} onChange={event=>updateDraft('garland',event.target.value as ReviewDecoration['garland'])}>
          {Object.entries(garlands).map(([id,item])=><option key={id} value={id}>{item.name}</option>)}
        </select></label>
        <label>Nhạc nền<select value={draft.music} onChange={event=>updateDraft('music',event.target.value as ReviewDecoration['music'])}>
          {Object.entries(tracks).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select></label>
        <button className="wl-primary" type="submit" disabled={preparingPhoto}>Lưu cây</button>
      </form>}
      {panel==='share' && <>
        <p>Link chia sẻ tên cây, kích cỡ và trang trí. Ảnh nền riêng và quà thử lưu trên thiết bị này.</p>
        {qr && <img className="wl-qr" src={qr} width={158} height={158} alt="Mã QR chia sẻ thiết kế cây"/>}
        <label>Liên kết<input readOnly value={shareUrl} onFocus={event=>event.target.select()}/></label>
        <button className="wl-primary" onClick={async()=>{
          try{await navigator.clipboard.writeText(shareUrl);setCopied(true)}catch{setError('Hãy chọn và sao chép liên kết ở ô phía trên.')}
        }}>{copied?'Đã sao chép':'Sao chép liên kết'}</button>
      </>}
      {panel==='pick' && <>
        {!ready && <img className="wl-pick-fallback" alt="" src="/media/layer-gift.webp" style={{filter:'hue-rotate('+[0,42,126,216,32,326][selected]+'deg)'}}/>}
        <div className="wl-skins">{skins.map((skin,index)=><button key={skin.name} className="wl-skin" aria-pressed={selected===index} onClick={()=>setSelected(index)}>
          <span style={{'--box':skin.color,'--ribbon':skin.ribbon} as CSSProperties}/>{skin.name}
        </button>)}</div>
        <p className="wl-detail">{skins[selected].detail}</p>
        <button className="wl-primary" onClick={()=>changePanel('compose')}>Viết lời chúc</button>
      </>}
      {panel==='compose' && <form onSubmit={send}>
        <label>Tên người gửi<input maxLength={60} value={sender} disabled={anonymous} onChange={event=>setSender(event.target.value)} placeholder="Một người bạn"/></label>
        <label className="wl-check"><input type="checkbox" checked={anonymous} onChange={event=>setAnonymous(event.target.checked)}/> Gửi ẩn danh</label>
        <label>Lời chúc<textarea ref={wishField} required maxLength={500} rows={3} value={wish} onChange={event=>setWish(event.target.value)}/></label>
        {!wish.trim() && <details className="wl-samples"><summary>Gợi ý lời chúc</summary>
          {sampleWishes.map(sample=><button key={sample} type="button" className="wl-secondary" onClick={()=>{setWish(sample);setError('');wishField.current?.focus()}}>{sample}</button>)}
        </details>}
        <div className="wl-actions"><button type="button" className="wl-secondary" onClick={()=>changePanel('pick')}><ArrowLeft size={15}/> Đổi hộp</button>
          <button className="wl-primary" type="submit">Gửi quà lên cây</button></div>
      </form>}
      {panel==='sent' && <><p>Hộp {skins[parcel?.skin ?? 0].name} đã được lưu ở nhánh số {(parcel?.slot ?? 0)+1}.</p>
        <button className="wl-primary" onClick={()=>changePanel('inventory')}>Vào kho quà</button></>}
      {panel==='inventory' && <>
        {ledger.parcels.length ? <ul className="wl-inventory">{ledger.parcels.map(item=><li key={item.id}>
          <button className="wl-secondary" onClick={()=>open(item)}>
            <Gift size={17}/> <span>{skins[item.skin].name} · Nhánh {item.slot+1}</span><small>{item.opened?'Đã mở':'Chưa mở'}</small>
          </button>
        </li>)}</ul> : <p>Chưa có quà trên cây.</p>}
        {ledger.parcels.length>0?<button className={ledger.ceremonySeen?'wl-secondary':'wl-primary'} onClick={ceremony}><Sparkles size={17}/>{ledger.ceremonySeen?'Xem lại lễ khai mở':'Bắt đầu lễ khai mở'}</button>
          :<button className="wl-primary" onClick={()=>changePanel('pick')}>Chọn hộp quà đầu tiên</button>}
      </>}
      {panel==='result' && parcel && <>
        <blockquote>{parcel.wish}</blockquote><p>Từ {parcel.sender}</p>
        <div className="wl-actions"><button className="wl-primary" onClick={()=>changePanel('inventory')}>Về kho quà</button>
          <button className="wl-secondary" onClick={()=>open(parcel,true)}>Xem lại hiệu ứng</button></div>
      </>}
      {error && <p role="alert">{error}</p>}
    </div>}
    <footer className="wl-footer">Bản duyệt Gate 01 · Quà lưu trên thiết bị</footer>
  </main>
}
