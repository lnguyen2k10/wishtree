import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { ArrowLeft, Gift, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import { durations, loadLedger, skins, writeLedger, type Ledger, type Motion, type Parcel } from './contract'
import { playCues } from './sound'
import './style.css'

const Stage=lazy(()=>import('./stage'))
type Panel='pick'|'compose'|'sent'|'inventory'|'result'|null
class StageBoundary extends Component<{children:ReactNode; fallback:()=>void},{failed:boolean}>{
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.fallback()}
  render(){return this.state.failed ? null : this.props.children}
}
const motionLabels={intro:'Bước vào Wonderland',send:'Điều ước đang bay lên cây',ceremony:'Lễ khai mở',open:'Điều kỳ diệu trong hộp quà'}

export default function Wonderland(){
  const [entered,setEntered]=useState(false)
  const [panel,setPanel]=useState<Panel>(null)
  const [ledger,setLedger]=useState(loadLedger)
  const [motion,setMotion]=useState<Motion|null>(null)
  const [selected,setSelected]=useState(0)
  const [sender,setSender]=useState('')
  const [wish,setWish]=useState('')
  const [anonymous,setAnonymous]=useState(false)
  const [error,setError]=useState('')
  const [parcel,setParcel]=useState<Parcel>()
  const [ready,setReady]=useState(false)
  const [muted,setMuted]=useState(true)
  const [still,setStill]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [renderStage,setRenderStage]=useState(true)
  const showFallback=useCallback(()=>{setReady(false);setRenderStage(false)},[])
  const audio=useRef<AudioContext|null>(null)
  const sheet=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)')
    const listener=()=>setStill(media.matches)
    media.addEventListener('change',listener)
    return ()=>media.removeEventListener('change',listener)
  },[])
  useEffect(()=>{if(panel)sheet.current?.focus()},[panel])
  useEffect(()=>()=>{void audio.current?.close()},[])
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
    const timer=window.setTimeout(()=>finish(motion),Math.max(0,motion.at+motion.length*1000-performance.now()))
    return ()=>clearTimeout(timer)
  },[motion])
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
  const changePanel=(next:Panel)=>{setError('');setPanel(next)}
  const visibleSkin=panel==='pick'||panel==='compose'?selected:null
  return <main className="wl" data-panel={panel ?? undefined} data-rendered={ready} data-motion={motion?.kind} data-entered={entered}>
    <div className="wl-world">
      {entered && renderStage && <StageBoundary fallback={showFallback}><Suspense fallback={null}>
        <Stage motion={motion} selection={visibleSkin} parcels={ledger.parcels} paused={!!panel} still={still}
          ready={()=>setReady(true)} onParcel={item=>{const selected=ledger.parcels.find(parcel=>parcel.id===item.id);if(selected)open(selected)}} onUnavailable={showFallback}/>
      </Suspense></StageBoundary>}
    </div>
    <div className="wl-shade" aria-hidden="true"/>
    <header className="wl-header">
      <span className="wl-brand"><Sparkles size={19}/> WishTree</span>
      <button className="wl-icon" onClick={toggleAudio} aria-label={muted?'Bật âm thanh':'Tắt âm thanh'}>{muted?<VolumeX size={19}/>:<Volume2 size={19}/>}</button>
    </header>
    {!entered && <section className="wl-intro">
      <h1>WishTree<br/>Wonderland</h1>
      <button className="wl-primary" onClick={()=>{setEntered(true);start('intro')}}>Bước vào Wonderland</button>
    </section>}
    {entered && !motion && !panel && <section className="wl-dock" aria-label="Wonderland">
      <h1>Wonderland</h1>
      <p>Cây Giáng Sinh của WishTree</p>
      <div className="wl-actions">
        <button className="wl-primary" onClick={()=>changePanel('pick')}><Gift size={18}/> Gửi một điều ước</button>
        <button className="wl-secondary" onClick={()=>changePanel('inventory')}>Kho quà <span>{ledger.parcels.length}</span></button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>}
    {motion && <section className="wl-film" aria-label={motionLabels[motion.kind]}>
      <p role="status">{motionLabels[motion.kind]}</p>
      {!ready && motion.kind==='open' && <div aria-hidden="true" className="wl-envelope">✦</div>}
      {!ready && (motion.kind==='send'||motion.kind==='open') && <div aria-hidden="true" className="wl-fallback-gift"/>}
      {!ready && motion.kind==='ceremony' && <div aria-hidden="true" className="wl-fallback-sparks"/>}
      <button className="wl-secondary" onClick={()=>finish(motion)}>Bỏ qua</button>
    </section>}
    {panel && <div className="wl-sheet" role="dialog" aria-label={{pick:'Chọn hộp quà',compose:'Viết lời chúc',sent:'Đã gửi quà',inventory:'Kho quà',result:'Lời chúc trong hộp'}[panel]} tabIndex={-1} ref={sheet}
      onKeyDown={event=>{if(event.key==='Escape')changePanel(null)}}>
      <div className="wl-sheet-title">
        <h2>{{pick:'Chọn hộp quà',compose:'Viết lời chúc',sent:'Quà đã lên cây',inventory:'Kho quà',result:'Lời chúc trong hộp'}[panel]}</h2>
        <button className="wl-icon" aria-label="Đóng" onClick={()=>changePanel(null)}><X size={19}/></button>
      </div>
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
        <label>Lời chúc<textarea required maxLength={500} rows={3} value={wish} onChange={event=>setWish(event.target.value)}/></label>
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
