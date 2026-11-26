import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Gift, Sparkles, Share2, Volume2, VolumeX, X, TreePine, Check, LockKeyhole, ScanLine, UserRound } from 'lucide-react'
import QRCode from 'qrcode'
import gsap from 'gsap'
import './style.css'
import { AccountForm, type Account } from './account'
import { Campaigns, claimReturns, pendingReturns, rememberReturn } from './campaign'
import { Turnstile } from './turnstile'

const ChristmasScene = lazy(()=>import('./christmas-scene'))
const GiftModel = lazy(()=>import('./gift-model'))
const giftImage = <img className="gift-art" src="/media/reveal.webp" width="500" height="500"
  alt="Hộp quà nhung mở ra trong ánh vàng"/>

class GiftErrorBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state = {failed:false}
  static getDerivedStateFromError() { return {failed:true} }
  render() { return this.state.failed ? giftImage : this.props.children }
}

class SceneBoundary extends Component<{children:ReactNode; onFailure:()=>void},{failed:boolean}> {
  state = {failed:false}
  static getDerivedStateFromError() { return {failed:true} }
  componentDidCatch() { this.props.onFailure() }
  render() { return this.state.failed ? null : this.props.children }
}

const slug = location.pathname.match(/^\/cay\/([a-z0-9_-]+)\/?$/)?.[1] ?? 'giang-sinh'
const visualPreview = import.meta.env.VITE_VISUAL_PREVIEW === '1'
const giftStyles = ['Nhung đỏ', 'Vàng ánh kim', 'Xanh thông']
type Tree = { title: string; opensAt: string; now: string; giftCount: number; ownsTree?:boolean; turnstileSiteKey?:string }
type Modal = 'send' | 'share' | 'sent' | 'reveal' | 'account' | 'inbox' | 'campaigns' | null
const fallback: Tree = {title: 'Cây Giáng sinh cộng đồng', opensAt: '2026-12-24T13:00:00Z', now: new Date().toISOString(), giftCount: 0}

function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => {event.preventDefault(); close()}}>
    <button className="icon close" aria-label="Đóng" onClick={close}><X size={20}/></button>
    <h2 id="dialog-title">{title}</h2>{children}
  </dialog>
}

function App() {
  const [account, setAccount] = useState<Account|null>(null)
  const [returns,setReturns] = useState(()=>pendingReturns().length)
  const [verification,setVerification] = useState('')
  const [verificationAttempt,setVerificationAttempt] = useState(0)
  const verificationError = useCallback(()=>setError('Chưa tải được xác minh chống spam. Hãy thử lại.'),[])
  const [inbox, setInbox] = useState<{id:string;style:number}[]>([])
  const [tree, setTree] = useState<Tree>(fallback)
  const [offset, setOffset] = useState(0)
  const [now, setNow] = useState(Date.now)
  const [modal, setModal] = useState<Modal>(null)
  const [style, setStyle] = useState(0)
  const [step, setStep] = useState(0)
  const [muted, setMuted] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const [model,setModel] = useState(false)
  const [sceneReady,setSceneReady] = useState(false)
  const [sceneMode,setSceneMode] = useState(true)
  const [sent,setSent] = useState(0)
  const [sendingAnimation,setSendingAnimation] = useState<'demo'|'live'|null>(null)
  const [countdownFrame,setCountdownFrame] = useState(3)
  const markSceneReady = useCallback(()=>setSceneReady(true),[])
  const markSceneFailed = useCallback(()=>setSceneReady(false),[])
  const [phase, setPhase] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [openedWish, setOpenedWish] = useState('')
  const scene = useRef<HTMLDivElement>(null)
  const requestId = useRef('')
  const guestKey = useRef('')
  const name = useRef('')
  const wish = useRef('')
  const shareUrl = new URL('/cay/' + slug, location.origin).href

  function refresh(signal?: AbortSignal) {
    return fetch('/api/trees/' + slug, { signal }).then(async response => {
      if (!response.ok) throw new Error('Không tìm thấy cây điều ước.')
      const result: Tree = await response.json()
      setTree(result)
      setOffset(Date.parse(result.now) - Date.now())
    })
  }

  useEffect(() => {
    const controller = new AbortController()
    if (!visualPreview) {
      refresh(controller.signal).catch(() => {})
      fetch('/api/account/me',{signal:controller.signal}).then(async response => {
        if (response.ok) setAccount(await response.json())
      }).catch(() => {})
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { controller.abort(); window.clearInterval(timer) }
  }, [])

  useEffect(() => {
    if (!playing) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPlaying(false)
      setModal('reveal')
      return
    }
    const timers = [
      window.setTimeout(()=>setCountdownFrame(2),1000),
      window.setTimeout(()=>setCountdownFrame(1),2000),
      window.setTimeout(()=>setPhase(2),3000),
      window.setTimeout(()=>setPhase(3),6000),
      window.setTimeout(()=>{
        setPhase(4)
        gsap.to(scene.current,{scale:1.08,duration:3,ease:'power2.inOut'})
      },10000),
      window.setTimeout(()=>setPhase(5),13000),
      window.setTimeout(()=>{setPlaying(false);setModal('reveal')},18000),
    ]
    return () => {
      timers.forEach(timer=>window.clearTimeout(timer))
      gsap.killTweensOf(scene.current)
      gsap.set(scene.current,{clearProps:'transform'})
    }
  }, [playing])

  useEffect(()=>{
    if (!sendingAnimation) return
    const timer=window.setTimeout(()=>{
      setSendingAnimation(null)
      if (sendingAnimation==='live') setModal('sent')
    }, 1400)
    return ()=>window.clearTimeout(timer)
  },[sendingAnimation])

  const seconds = Math.max(0, Math.ceil((Date.parse(tree.opensAt) - now - offset) / 1000))
  const time = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]

  function openSend() {
    requestId.current = crypto.randomUUID()
    guestKey.current = crypto.randomUUID()
    name.current = ''
    wish.current = ''
    setError('')
    setStyle(0)
    setVerification('')
    setStep(0)
    setModal('send')
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step === 0) {
      const fields = new FormData(event.currentTarget)
      name.current = String(fields.get('name')).trim()
      wish.current = String(fields.get('wish')).trim()
      if (!name.current || !wish.current) { setError('Nhập tên và lời chúc để tiếp tục.'); return }
      setError('')
      setStep(1)
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/trees/' + slug + '/gifts', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:name.current,wish:wish.current,style,requestId:requestId.current,guestKey:guestKey.current,turnstileToken:verification})
      })
      if (!response.ok) throw new Error(response.status === 429 ? 'Bạn gửi quá nhanh. Hãy thử lại sau.' : 'Chưa gửi được lời chúc. Vui lòng thử lại.')
      const {id,returnGift} = await response.json()
      if (returnGift) {
        rememberReturn({id,guestKey:guestKey.current})
        setReturns(pendingReturns().length)
        if (account) setReturns(await claimReturns())
      }
      try { localStorage.setItem('wishtree:' + slug, JSON.stringify({id,guestKey:guestKey.current})) } catch {}
      void refresh().catch(() => {})
      if (sceneReady && sceneMode && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setModal(null)
        setSent(current=>current+1)
        setSendingAnimation('live')
      } else setModal('sent')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Mất kết nối. Vui lòng thử lại.') }
    finally { setBusy(false); setVerification(''); setVerificationAttempt(current=>current+1) }
  }

  async function share() {
    setCopied(false)
    setError('')
    setModal('share')
    try { setQr(await QRCode.toDataURL(shareUrl, {width:240, margin:2})) }
    catch { setError('Chưa tạo được mã QR. Bạn vẫn có thể sao chép liên kết.') }
  }

  async function openInbox() {
    setError('')
    setInbox([])
    setModal('inbox')
    try {
      const response = await fetch('/api/trees/' + slug + '/inbox')
      if (!response.ok) throw new Error()
      const result = await response.json()
      setInbox(result.gifts)
    } catch { setError('Chưa tải được hộp quà.') }
  }

  async function reveal(preview: boolean, ownedId?: string) {
    setError('')
    setOpenedWish('')
    if (!preview) {
      try {
        const saved = ownedId ? {id:ownedId} : JSON.parse(localStorage.getItem('wishtree:' + slug) ?? 'null')
        if (!saved) throw new Error('Trình duyệt này chưa lưu quà nào cho cây.')
        const response = await fetch('/api/trees/' + slug + '/gifts/' + saved.id + '/reveal', {
          method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({guestKey:saved.guestKey})
        })
        if (!response.ok) throw new Error('Chưa thể mở hộp quà này.')
        const data = await response.json()
        setOpenedWish(data.wish)
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Chưa thể mở quà.')
        setModal('reveal')
        return
      }
    }
    playReveal()
  }

  function playReveal() {
    const artwork=new Image()
    artwork.src='/media/reveal.webp'
    setModel(false)
    setModal(null)
    setCountdownFrame(3)
    setPhase(1)
    setPlaying(true)
    if (!muted) {
      try {
        const audio = new AudioContext()
        const start = audio.currentTime
        for (const [index, frequency] of [523.25,659.25,783.99,1046.5].entries()) {
          const note = audio.createOscillator()
          const gain = audio.createGain()
          const at = start + index * .16
          note.type = 'sine'
          note.frequency.value = frequency
          gain.gain.setValueAtTime(.05, at)
          gain.gain.exponentialRampToValueAtTime(.001, at + .55)
          note.connect(gain).connect(audio.destination)
          note.start(at)
          note.stop(at + .56)
          if (index === 3) note.onended = () => { void audio.close() }
        }
      } catch {}
    }
  }

  return <div className="app" data-phase={playing ? phase : 0} data-live-scene={sceneReady && sceneMode} data-gift-sending={!!sendingAnimation}>
    <div className="scenery" ref={scene} aria-hidden="true">
      {sceneMode && <SceneBoundary onFailure={markSceneFailed}>
        <Suspense fallback={null}>
          <ChristmasScene phase={playing ? phase : 0} sent={sent} style={style} ready={markSceneReady} paused={!!modal}/>
        </Suspense>
      </SceneBoundary>}
    </div>
    <div className="scrim" aria-hidden="true"/>
    <div className="snow" aria-hidden="true">{Array.from({length:27}, (_, i) =>
      <i key={i} style={{left:((i*37.17)%100)+'%', animationDelay:(-i*.73)+'s', animationDuration:(9+(i%7))+'s'}}/>)}</div>
    {playing && <div className="reveal-effects" aria-live="polite">
      <div className="flare"/>
      {phase===1 && <div className="cinematic-count" aria-label={countdownFrame + ' giây'}>{countdownFrame}</div>}
      {phase===2 && <div className="spiral" aria-hidden="true">
        {Array.from({length:32},(_,i)=><i key={i} style={{'--twist':i*24+'deg','--radius':(18+i*3.7)+'px','--delay':i*.022+'s','--height':i*5+'px'} as CSSProperties}/>)}
      </div>}
      {phase===3 && <div className="fireworks" aria-hidden="true">
        {[0,1,2].map(group=><div key={group}>{Array.from({length:22},(_,i)=><i key={i}
          style={{'--direction':i*360/22+'deg','--distance':(55+(i*29)%110)+'px','--delay':group*.18+'s'} as CSSProperties}/>)}</div>)}
      </div>}
      <button className="secondary" onClick={() => {setPlaying(false); setModal('reveal')}}>Bỏ qua hiệu ứng</button>
    </div>}
    <header>
      <a href="/" className="brand"><TreePine size={22} strokeWidth={1.5}/><span>WishTree</span></a>
      <div className="header-actions">
        {visualPreview && <button className="icon" aria-label={sceneMode?'Dùng ảnh tĩnh':'Bật cảnh 3D'}
          aria-pressed={sceneMode} onClick={()=>{setSceneReady(false);setSceneMode(previous=>!previous)}}><TreePine size={18}/></button>}
        {!visualPreview && <button className="icon" aria-label="Cây của tôi" onClick={() => {setError('');setModal('account')}}><UserRound size={18}/></button>}
        <button className="icon" aria-pressed={!muted} aria-label={muted?'Bật âm thanh':'Tắt âm thanh'} onClick={() => setMuted(!muted)}>{muted?<VolumeX size={18}/>:<Volume2 size={18}/>}</button>
        <button className="secondary share" onClick={() => void share()}><Share2 size={16}/> <span>Chia sẻ cây</span></button>
      </div>
    </header>
    <main>
      <section className="intro">
        <div className="eyebrow"><Sparkles size={15}/> GIÁNG SINH 2026</div>
        <h1>Mùa của những<br/> <em>điều kỳ diệu</em></h1>
        <p>{tree.title}</p>
      </section>
      <section className="controls" aria-label="Gửi và mở quà">
        <div className="countdown">
          <div className="count-label"><LockKeyhole size={14}/> {seconds ? 'MỞ QUÀ SAU' : 'ĐÃ ĐẾN GIỜ MỞ QUÀ'}</div>
          {seconds > 0 && <div className="digits">{time.map((part,i) => <div key={i}><b>{String(part).padStart(2,'0')}</b><small>{['NGÀY','GIỜ','PHÚT','GIÂY'][i]}</small></div>)}</div>}
        </div>
        <div className="actions">
          {!visualPreview && <button className="primary" disabled={!!sendingAnimation || playing} onClick={openSend}><Gift size={19}/> Gửi lời chúc</button>}
          {visualPreview && sceneReady && sceneMode && <button className="primary" disabled={!!sendingAnimation || playing}
            onClick={()=>{setStyle(0);setSent(current=>current+1);setSendingAnimation('demo')}}><Gift size={19}/> Xem thử gửi quà</button>}
          {account && tree.ownsTree && <button className="secondary" onClick={() => void openInbox()}><Gift size={17}/> Quà của tôi</button>}
          <button className="secondary" disabled={!!sendingAnimation || playing} onClick={() => void reveal(visualPreview || seconds > 0)}><Sparkles size={17}/> {visualPreview || seconds > 0 ? 'Xem thử mở quà' : 'Mở quà'}</button>
        </div>
        <div className="tree-count"><span/> {visualPreview ? 'Bản xem thử đồ họa' : tree.giftCount.toLocaleString('vi-VN') + ' hộp quà trên cây'}</div>
      </section>
    </main>
    {modal === 'campaigns' && <Dialog title="Chiến dịch thương hiệu" close={() => setModal(null)}><Campaigns/></Dialog>}
    {modal === 'account' && <Dialog title="Cây của tôi" close={() => setModal(null)}>
      <AccountForm account={account} onLogout={()=>{setAccount(null);setModal(null)}}/>
      {account && <p><button className="secondary" onClick={()=>setModal('campaigns')}>Chiến dịch thương hiệu</button></p>}
      {account && returns>0 && <button className="primary" onClick={async()=>{
        const remaining = await claimReturns()
        setReturns(remaining)
        setError(remaining ? 'Còn quà chờ nhận. Bạn có thể thử lại.' : 'Đã nhận quà đáp lễ trên cây cá nhân.')
      }}>Nhận quà đáp lễ ({returns})</button>}
      {error && <p role="status">{error}</p>}
    </Dialog>}
    {modal === 'inbox' && <Dialog title="Quà trên cây của tôi" close={() => setModal(null)}>
      {error ? <p role="alert">{error}</p> : inbox.length === 0 ? <p>Chưa có hộp quà nào.</p> :
        <ol className="inbox">{inbox.map((gift,index)=><li key={gift.id}>
          <button className="secondary" disabled={seconds > 0} onClick={()=>void reveal(false,gift.id)}>
            {seconds > 0 ? <LockKeyhole size={16}/> : <Gift size={16}/>} Quà {index+1} · {giftStyles[gift.style]}
          </button>
          <button className="secondary" aria-label={'Ẩn quà ' + (index+1)} onClick={async()=>{
            try {
              const response = await fetch('/api/trees/' + slug + '/gifts/' + gift.id + '/hide',{method:'POST'})
              if (!response.ok) throw new Error()
              setInbox(previous=>previous.filter(item=>item.id!==gift.id))
              void refresh().catch(()=>{})
            } catch { setError('Chưa ẩn được hộp quà.') }
          }}>Ẩn</button>
        </li>)}</ol>}
    </Dialog>}
    {modal === 'send' && <Dialog title={step ? 'Chọn hộp quà' : 'Gửi lời chúc'} close={() => setModal(null)}>
      <form onSubmit={event => void send(event)}>
        {step === 0 ? <>
          <label>Tên của bạn<input name="name" required maxLength={60} defaultValue={name.current} autoComplete="nickname"/></label>
          <label>Lời chúc<textarea name="wish" required maxLength={300} rows={4} defaultValue={wish.current}/></label>
          <p className="privacy"><LockKeyhole size={14}/> Lời chúc được giữ riêng tư.</p>
        </> : <fieldset><legend>Kiểu gói quà</legend><div className="gift-options">
          {giftStyles.map((label, i) => <label className={'gift-option gift-' + i} key={label}><input type="radio" name="style" checked={style===i} onChange={() => setStyle(i)}/><Gift size={27}/>{label}</label>)}
        </div></fieldset>}
        {step===1 && tree.turnstileSiteKey && <Turnstile key={verificationAttempt} siteKey={tree.turnstileSiteKey}
          onToken={setVerification} onError={verificationError}/>}
        {error && <p role="alert">{error}</p>}
        <div className="dialog-actions">
          {step > 0 && <button type="button" className="secondary" disabled={busy} onClick={() => {setError('');setStep(0)}}>Quay lại</button>}
          <button className="primary" disabled={busy || (step===1 && !!tree.turnstileSiteKey && !verification)}>{busy ? 'Đang gửi…' : step ? 'Gửi quà' : 'Chọn quà'}</button>
        </div>
      </form>
    </Dialog>}
    {modal === 'share' && <Dialog title="Chia sẻ cây điều ước" close={() => setModal(null)}>
      <div className="qr">{qr && <img src={qr} width="180" height="180" alt="Mã QR dẫn đến cây điều ước"/>}</div>
      <label>Liên kết<input readOnly value={shareUrl} onFocus={event => event.currentTarget.select()}/></label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" onClick={async () => {
        try { await navigator.clipboard.writeText(shareUrl); setCopied(true) }
        catch {setError('Hãy chọn và sao chép liên kết trong ô phía trên.')}
      }}>{copied ? <Check size={17}/> : <ScanLine size={17}/>} {copied ? 'Đã sao chép' : 'Sao chép liên kết'}</button>
    </Dialog>}
    {modal === 'sent' && <Dialog title="Đã gửi lời chúc" close={() => setModal(null)}>
      <p>Hộp quà của bạn đã được thêm vào cây.</p>
      {returns>0 && <p>Quà đáp lễ đang chờ bạn. <button className="secondary" onClick={()=>setModal('account')}>Mở cây của tôi</button></p>}
      <button className="primary" onClick={() => setModal(null)}>Về cây điều ước</button>
    </Dialog>}
    {modal === 'reveal' && <Dialog title={error ? 'Chưa mở được quà' : 'Điều kỳ diệu trong hộp quà'} close={() => setModal(null)}>
      {error ? <p role="alert">{error}</p> : <>
        <GiftErrorBoundary>{model ? <Suspense fallback={giftImage}><GiftModel fallback={giftImage}/></Suspense> : giftImage}</GiftErrorBoundary>
        <p className="wish">{openedWish || 'Chúc bạn một mùa Giáng sinh ấm áp và bình an!'}</p>
        {!openedWish && <p className="privacy">Lời chúc xem thử</p>}
        <div className="dialog-actions">
          <button className="secondary" onClick={playReveal}>Xem lại hiệu ứng</button>
          <button className="secondary" aria-pressed={model} onClick={()=>setModel(!model)}>{model?'Xem ảnh hộp quà':'Xem hộp quà 3D'}</button>
        </div>
      </>}
    </Dialog>}
  </div>
}

createRoot(document.getElementById('root')!).render(<App/>)
