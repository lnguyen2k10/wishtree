import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Building2, Gift, Sparkles, Share2, Volume2, VolumeX, X, TreePine, Check, LockKeyhole, ScanLine, UserRound } from 'lucide-react'
import QRCode from 'qrcode'
import gsap from 'gsap'
import './style.css'
import { AccountForm, type Account } from './account'
import { GreetingCard, cardArt, cardMusic, type CardMedia } from './greeting-card'
import { AdminModeration, WishReport } from './wish-reports'
import { AdminPrivacy } from './privacy-requests'
import { AdminOverview, AdminUsers } from './administration'
import { CampaignAdmin } from './campaign-publication'
import { Campaigns, claimReturns, pendingReturns, rememberReturn } from './campaign'
import { Turnstile } from './turnstile'
import { treeSizes, type TreeSize } from './tree-media'
import { TreeSettings, treeBackgroundUrl, type Decoration, type Backdrop, type Garland, type Music, type Theme } from './tree-settings'
import { startTreeMusic } from './tree-music'
import { downloadKeepsake } from './keepsake'
import type { SceneGift } from './scene-slots'
import { playCues } from './wonderland/sound'
import { durations, type Motion, type SceneParcel } from './wonderland/contract'
import { linkOutgoingWishes, rememberSent } from './outgoing-wishes'
import { LayeredScene } from './layered-scene'
import { sampleWishes, seasons, wraps } from './scene-catalog'
import { previewGifts, savePreviewGift, type PreviewGift } from './preview-gifts'
import { contactReceipts, keepContactReceipt, withdrawContacts } from './contact-receipts'

const WonderlandStage = lazy(()=>import('./wonderland/stage'))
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
const guestMode=slug.startsWith('tam-') && !visualPreview
const campaignLocation=new URLSearchParams(location.search).get('diem')
const giftStyles = wraps.map(wrap=>wrap.name)
const demoCampaign=visualPreview && slug==='thuong-hieu-demo'
type Tree = {
  title:string; opensAt:string; now:string; giftCount:number; theme:Theme; ownsTree?:boolean; kind?:string; campaignAccepting?:boolean|null; campaignState?:string|null; campaignStartsAt?:string|null
  turnstileSiteKey?:string; ownerName?:string|null; ceremonySeen?:boolean; brandName?:string|null; brandColor?:string|null
  logoUrl?:string|null; terms?:string|null; drawOdds?:number|null; sceneGifts?:SceneGift[]
  backdrop:Backdrop; garland:Garland; music:Music; size?:TreeSize; photo?:string|null; backgroundVersion?:string|null
}
type InboxState='all'|'locked'|'ready'|'opened'
type InboxGift={id:string;style:number;opensAt:string;openedAt:string|null}
type Voucher={label:string;code:string;redeemed:boolean;mode:'fixed'|'draw'}
type Modal = 'send' | 'share' | 'sent' | 'reveal' | 'account' | 'inbox' | 'campaigns' | 'settings' | 'reply' | null
const previewDecorationKey='wishtree-preview-decoration:'+slug
const fallback: Tree = {
  title:slug==='tet'?'Cây mai đón Tết':demoCampaign?'Cây quà mùa lễ':'Cây Giáng sinh cộng đồng',
  ...(demoCampaign?{kind:'campaign',brandName:'Chiến dịch mẫu WishTree'}:{}),
  opensAt:slug==='tet'?'2027-02-05T17:00:00Z':'2026-12-24T13:00:00Z',
  now:new Date().toISOString(),giftCount:0,theme:slug==='tet'?'tet':'christmas',
  backdrop:'outdoor',garland:'gold',music:'gentle'
}

function initialTree():Tree {
  if(!visualPreview)return fallback
  try{
    const saved=JSON.parse(localStorage.getItem(previewDecorationKey) ?? 'null')
    if(saved && typeof saved.title==='string' && typeof saved.opensAt==='string' &&
       Object.hasOwn(seasons,saved.theme) && ['outdoor','lodge','studio'].includes(saved.backdrop) &&
       ['gold','rainbow','off'].includes(saved.garland) && ['gentle','celebration','off'].includes(saved.music) &&
       Number.isFinite(Date.parse(saved.opensAt))){
      return {...fallback,title:saved.title,opensAt:saved.opensAt,theme:saved.theme,
        backdrop:saved.backdrop,garland:saved.garland,music:saved.music,
        size:Object.hasOwn(treeSizes,saved.size)?saved.size:undefined,
        photo:typeof saved.photo==='string' && saved.photo.startsWith('data:image/jpeg;base64,')?saved.photo:undefined}
    }
  }catch{}
  return fallback
}

function Dialog({ title, children, close, flow }: { title: string; children: ReactNode; close: () => void; flow?:boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className={flow?'flow-panel':undefined} aria-labelledby="dialog-title" onCancel={event => {event.preventDefault(); close()}}>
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
  const inboxRequest=useRef(0)
  const [inboxState,setInboxState]=useState<InboxState>('all')
  const [inbox,setInbox] = useState<InboxGift[]>([])
  const [moreInbox,setMoreInbox]=useState(false)
  const [loadingInbox,setLoadingInbox]=useState(false)
  const [openingGift,setOpeningGift]=useState(false)
  const revealVersion=useRef(0)
  const branchLookup=useRef(false)
  const [voucher,setVoucher]=useState<Voucher|null>(null)
  const [guestTree,setGuestTree]=useState('')
  const [contactAllowed,setContactAllowed]=useState(false)
  const [contactEmail,setContactEmail]=useState('')
  const [contactRevoked,setContactRevoked]=useState(false)
  const [revocable,setRevocable]=useState(()=>contactReceipts(slug).length)
  const [withdrawing,setWithdrawing]=useState(false)
  const [treeIssue,setTreeIssue]=useState('')
  const [demoGifts,setDemoGifts]=useState<PreviewGift[]>(()=>visualPreview?previewGifts(slug):[])
  const [sceneGifts,setSceneGifts]=useState<SceneGift[]>(()=>visualPreview?previewGifts(slug).map(g=>({s:g.slot,v:g.style})):[])
  const [landing,setLanding]=useState<number|null>(null)
  const [landed,setLanded]=useState(true)
  const [anchorCount,setAnchorCount]=useState(0)
  const musicStop=useRef<(()=>void)|null>(null)
  const guest=pendingReturns().find(item=>item.guestTree===slug)
  const [tree, setTree] = useState<Tree>(initialTree)
  const [offset, setOffset] = useState(0)
  const [now, setNow] = useState(Date.now)
  const [modal, setModal] = useState<Modal>(null)
  const [style, setStyle] = useState(0)
  const [draftMedia,setDraftMedia]=useState<CardMedia>({})
  const [openedMedia,setOpenedMedia]=useState<CardMedia>({})
  const [anonymous,setAnonymous]=useState(false)
  const composeWish=useRef<HTMLTextAreaElement>(null)
  const [step, setStep] = useState(0)
  const [muted, setMuted] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const [model,setModel] = useState(false)
  const [sceneReady,setSceneReady] = useState(false)
  const [sceneMode,setSceneMode] = useState(!visualPreview && location.pathname.startsWith('/cay/'))
  const [layerCount,setLayerCount]=useState(0)
  const [stageMotion,setStageMotion]=useState<Motion|null>(null)
  const revealParcel=useRef<SceneParcel|undefined>(undefined)
  const [draftDecor,setDraftDecor]=useState<Decoration|null>(null)
  const [sent,setSent] = useState(0)
  const [sendingAnimation,setSendingAnimation] = useState<'demo'|'live'|null>(null)
  const displayDecor=draftDecor ?? tree
  const [missingPhoto,setMissingPhoto]=useState<string>()
  const backgroundPhoto=displayDecor.photo===missingPhoto?null:displayDecor.photo
  const treeScale=treeSizes[displayDecor.size ?? 'medium']?.scale ?? 1
  const enhancedStage=sceneMode && !visualPreview && displayDecor.theme==='christmas'
  const attachedParcels=useMemo(()=>sceneGifts.map(({s,v})=>({id:String(s),slot:s,skin:v})),[sceneGifts])
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
  const giftCount=visualPreview?demoGifts.length:tree.giftCount
  const [countdownFrame,setCountdownFrame] = useState(3)
  const markSceneReady = useCallback((count:number)=>{setSceneReady(true);setAnchorCount(count)},[])
  const markSceneFailed = useCallback(()=>{setSceneReady(false);setSceneMode(false)},[])
  const [phase, setPhase] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [startingCeremony,setStartingCeremony]=useState(false)
  const ceremonyRequest=useRef(false)
  const ceremony=stageMotion?.kind==='ceremony'
  const animationBusy=playing || ceremony || startingCeremony
  const [reportGift,setReportGift]=useState('')
  const [openedWish, setOpenedWish] = useState('')
  const [revealFromInbox,setRevealFromInbox]=useState(false)
  const [revealStyle,setRevealStyle]=useState(0)
  const [openedSender,setOpenedSender]=useState('')
  const [replyId,setReplyId]=useState('')
  const [replySent,setReplySent]=useState(false)
  const scene = useRef<HTMLDivElement>(null)
  const requestId = useRef('')
  const guestKey = useRef('')
  const name = useRef('')
  const wish = useRef('')
  const shareUrl = new URL('/cay/' + slug, location.origin).href

  async function refresh(signal?:AbortSignal) {
    const response=await fetch(guestMode ? '/api/guest-trees/'+slug+'/read' : '/api/trees/'+slug,
      guestMode ? {signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({guestKey:guest?.guestKey})} : {signal})
    if (!response.ok) throw new Error(response.status===404 ? 'Không tìm thấy cây điều ước trên trình duyệt này.' : 'Chưa kết nối được cây điều ước.')
    const result:Tree=await response.json()
    setTree({...fallback,...result,photo:treeBackgroundUrl(slug,result.backgroundVersion),...(guestMode?{giftCount:1}:null)})
    setOffset(Date.parse(result.now)-Date.now())
    setTreeIssue('')
    if(guestMode) setSceneGifts(result.sceneGifts ?? [])
    return result
  }

  async function refreshScene(signal?:AbortSignal) {
    const response=await fetch('/api/trees/'+slug+'/scene',{signal})
    if(response.ok)setSceneGifts((await response.json()).gifts)
  }

  useEffect(() => {
    const controller = new AbortController()
    if (!visualPreview) {
      refresh(controller.signal).then(result=>{
        if(result.ownsTree && new URLSearchParams(location.search).get('trangtri')==='1')setModal('settings')
      }).catch(error => {if(!controller.signal.aborted)setTreeIssue(error.message)})
      if(!guestMode)void refreshScene(controller.signal).catch(()=>{})
      fetch('/api/account/me',{signal:controller.signal}).then(async response=>{
        if (!response.ok) return
        const profile:Account=await response.json()
        setAccount(profile)
        if(profile.slug===slug)void linkOutgoingWishes()
        if(profile.slug===slug && pendingReturns().length){
          const remaining=await claimReturns()
          if(controller.signal.aborted)return
          setReturns(remaining)
          void refresh(controller.signal).catch(()=>{})
          void refreshScene(controller.signal).catch(()=>{})
        }
      }).catch(()=>{})
      if(campaignLocation && slug.startsWith('thuong-hieu-')){
        void fetch('/api/campaigns/'+slug+'/visit',{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:campaignLocation})
        }).catch(()=>{})
      }
    }
    const visitAgain=()=>{
      if(document.hidden || visualPreview)return
      void refresh(controller.signal).catch(()=>{})
      if(!guestMode)void refreshScene(controller.signal).catch(()=>{})
    }
    document.addEventListener('visibilitychange',visitAgain)
    const timer=window.setInterval(()=>setNow(Date.now()),1000)
    return ()=>{
      controller.abort();window.clearInterval(timer);musicStop.current?.()
      document.removeEventListener('visibilitychange',visitAgain)
    }
  },[])

  function toggleMusic(){
    if(muted){
      try{musicStop.current=startTreeMusic(displayDecor.theme,displayDecor.music)}catch{}
    }else{
      musicStop.current?.()
      musicStop.current=null
    }
    setMuted(!muted)
  }

  useEffect(() => {
    if (!playing) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPlaying(false)
      setModal('reveal')
      return
    }
    if(stageMotion?.kind==='open')return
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
  }, [playing,stageMotion])

  useEffect(()=>{
    if (!sendingAnimation) return
    const timer=window.setTimeout(()=>{
      setSendingAnimation(null)
      setStageMotion(null)
      setLanding(null)
      setModal('sent')
    }, stageMotion?.kind==='send'?durations.send*1000:1400)
    return ()=>window.clearTimeout(timer)
  },[sendingAnimation,stageMotion])

  function finishReveal(){
    setStageMotion(null)
    setPlaying(false)
    setModal('reveal')
  }

  useEffect(()=>{
    if(!playing || stageMotion?.kind!=='open')return
    const timer=window.setTimeout(finishReveal,Math.max(0,stageMotion.at+stageMotion.length*1000-performance.now()))
    return ()=>window.clearTimeout(timer)
  },[playing,stageMotion])

  const seconds = Math.max(0, Math.ceil((Date.parse(tree.opensAt) - now - offset) / 1000))
  const campaignCanReceive=tree.campaignState==='scheduled' && tree.campaignStartsAt
    ? Date.parse(tree.campaignStartsAt)<=now+offset && seconds>0
    : tree.campaignAccepting!==false
  const time = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]

  function cancelDecoration(){
    if(sceneMode && draftDecor?.theme && draftDecor.theme!==tree.theme)setSceneReady(false)
    if(draftDecor && !muted){
      musicStop.current?.()
      try{musicStop.current=startTreeMusic(tree.theme,tree.music)}catch{}
    }
    setDraftDecor(null)
    setModal(null)
  }

  function openSend() {
    requestId.current = crypto.randomUUID()
    guestKey.current = crypto.randomUUID()
    name.current = ''
    wish.current = ''
    setAnonymous(false)
    setDraftMedia({})
    setError('')
    setStyle(0)
    setVerification('')
    setGuestTree('')
    setContactAllowed(false);setContactEmail('');setContactRevoked(false)
    setStep(0)
    setModal('send')
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step === 0) {
      const fields = new FormData(event.currentTarget)
      name.current = String(fields.get('name') ?? '').trim()
      wish.current = String(fields.get('wish')).trim()
      if ((!anonymous && !name.current) || !wish.current) { setError('Nhập tên hoặc chọn ẩn danh, rồi viết lời chúc.'); return }
      if(Array.from(wish.current).length>500){setError('Lời chúc tối đa 500 ký tự.');return}
      setError('')
      setStep(1)
      return
    }
    if(visualPreview){
      if(demoGifts.length>=1000){setError('Cây xem thử đã đủ 1.000 hộp.');return}
      const example={id:requestId.current,style,slot:demoGifts.length,wish:demoCampaign?'Cảm ơn bạn đã ghé thăm cây. Chúc bạn một mùa lễ rực rỡ!':wish.current,sender:demoCampaign?'Chiến dịch mẫu WishTree':anonymous?'Ẩn danh':name.current}
      savePreviewGift(slug,example)
      setDemoGifts(current=>[...current,example])
      setSceneGifts(current=>[...current,{s:example.slot,v:style}])
      finishSend(example.slot,'demo')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/trees/' + slug + '/gifts', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:anonymous?undefined:name.current,anonymous,wish:wish.current,style,requestId:requestId.current,guestKey:guestKey.current,turnstileToken:verification,location:campaignLocation,contactConsent:contactAllowed,contactEmail:contactAllowed?contactEmail:undefined,cardArt:draftMedia.art,cardMusic:draftMedia.music})
      })
      if (!response.ok) {
        if(tree.kind==='campaign' && response.status===409)void refresh().catch(()=>{})
        throw new Error(response.status===429?'Bạn gửi quá nhanh. Hãy thử lại sau.'
          : 'Chưa gửi được lời chúc. Vui lòng thử lại.')
      }
      const {id,slot,returnGift,guestTree:temporary} = await response.json()
      setLanded(typeof slot==='number')
      if(!anonymous && !account && !returnGift && tree.kind==='personal' && tree.ownerName){
        rememberSent({slug,id,guestKey:guestKey.current})
      }
      if (returnGift) {
        rememberReturn({id,guestKey:guestKey.current,guestTree:temporary})
        setGuestTree(account ? '' : temporary)
        setReturns(pendingReturns().length)
        if (account) void claimReturns().then(setReturns)
      }
      if(contactAllowed && contactEmail && returnGift){
        keepContactReceipt(slug,{id,guestKey:guestKey.current})
        setRevocable(contactReceipts(slug).length)
      }
      try { localStorage.setItem('wishtree:' + slug, JSON.stringify({id,guestKey:guestKey.current})) } catch {}
      void refresh().catch(() => {})
      if(typeof slot==='number')setSceneGifts(current=>current.some(gift=>gift.s===slot) ? current : [...current,{s:slot,v:style}])
      void refreshScene().catch(()=>{})
      finishSend(slot,'live')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Mất kết nối. Vui lòng thử lại.') }
    finally { setBusy(false); setVerification(''); setVerificationAttempt(current=>current+1) }
  }

  function finishSend(slot:number|null,mode:'demo'|'live'){
    if(typeof slot==='number' && (layerCount>slot || (sceneReady && sceneMode)) && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      setModal(null)
      setLanding(slot)
      if(enhancedStage && sceneReady){
        setStageMotion({kind:'send',at:performance.now(),length:durations.send,parcel:{id:String(slot),slot,skin:style}})
      }
      setSent(current=>current+1)
      setSendingAnimation(mode)
    }else setModal('sent')
  }

  async function revokeContacts(){
    setWithdrawing(true)
    setError('')
    try{
      const remaining=await withdrawContacts(slug)
      setRevocable(remaining)
      setContactRevoked(remaining===0)
    }finally{setWithdrawing(false)}
  }

  async function share() {
    setCopied(false)
    setError('')
    setModal('share')
    try { setQr(await QRCode.toDataURL(shareUrl, {width:240, margin:2})) }
    catch { setError('Chưa tạo được mã QR. Bạn vẫn có thể sao chép liên kết.') }
  }

  async function openInbox(after?:string,state=inboxState) {
    const version=++inboxRequest.current
    setError('')
    if(!after){setInbox([]);setMoreInbox(false)}
    setModal('inbox')
    if(visualPreview){setInbox(demoGifts.map(g=>({...g,opensAt:new Date(0).toISOString(),openedAt:null})));return}
    setLoadingInbox(true)
    try {
      const query=new URLSearchParams({state})
      if(after)query.set('after',after)
      const response=await fetch('/api/trees/'+slug+'/inbox?'+query)
      if(!response.ok)throw new Error()
      const result=await response.json()
      if(version!==inboxRequest.current)return
      setInbox(current=>after ? [...current,...result.gifts] : result.gifts)
      setMoreInbox(result.gifts.length===50)
    } catch {if(version===inboxRequest.current)setError('Chưa tải được hộp quà.')}
    finally{if(version===inboxRequest.current)setLoadingInbox(false)}
  }

  function finishCeremony(){
    setStageMotion(null)
    setPhase(0)
    void openInbox(undefined,'all')
    setInboxState('all')
  }

  async function startCeremony(replay=false){
    if(ceremonyRequest.current || animationBusy || sendingAnimation)return
    ceremonyRequest.current=true
    setStartingCeremony(true)
    setError('')
    try{
      const response=await fetch('/api/trees/'+slug+'/ceremony',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({replay})
      })
      if(!response.ok)throw new Error()
      const {state}=await response.json()
      if(state!=='locked')setTree(previous=>({...previous,ceremonySeen:true}))
      if(state!=='play' || matchMedia('(prefers-reduced-motion: reduce)').matches){
        finishCeremony()
        return
      }
      setModal(null)
      setPhase(1)
      setCountdownFrame(3)
      setStageMotion({kind:'ceremony',at:performance.now(),length:durations.ceremony})
    }catch{setError('Chưa bắt đầu được lễ khai mở. Vui lòng thử lại.')}
    finally{ceremonyRequest.current=false;setStartingCeremony(false)}
  }

  useEffect(()=>{
    if(stageMotion?.kind!=='ceremony')return
    const schedule=(seconds:number,callback:()=>void)=>window.setTimeout(callback,
      Math.max(0,stageMotion.at+seconds*1000-performance.now()))
    const timers=[
      schedule(1,()=>setCountdownFrame(2)),schedule(2,()=>setCountdownFrame(1)),
      schedule(3,()=>setPhase(2)),schedule(6,()=>setPhase(4)),schedule(9,()=>setPhase(3)),
      schedule(14,()=>setPhase(4)),schedule(durations.ceremony,finishCeremony),
    ]
    return ()=>timers.forEach(clearTimeout)
  },[stageMotion])

  useEffect(()=>{
    if(stageMotion?.kind!=='ceremony' || muted)return
    let audio:AudioContext|undefined
    try{
      audio=new AudioContext()
      playCues(audio,'ceremony',.36,(performance.now()-stageMotion.at)/1000)
      void audio.resume().catch(()=>{})
    }catch{}
    return ()=>{if(audio)void audio.close().catch(()=>{})}
  },[stageMotion,muted])

  async function openBranch(parcel:SceneParcel){
    if(!tree.ownsTree || branchLookup.current || openingGift || modal || animationBusy || sendingAnimation)return
    branchLookup.current=true
    try{
      const response=await fetch('/api/trees/'+slug+'/inbox?slot='+parcel.slot)
      if(!response.ok)throw new Error()
      const {gifts}=await response.json() as {gifts:InboxGift[]}
      const gift=gifts[0]
      if(!gift)throw new Error()
      if(Date.parse(gift.opensAt)>Date.now()+offset){
        await openInbox()
        return
      }
      await reveal(false,gift.id)
    }catch{
      setError('Chưa tải được hộp quà. Vui lòng thử lại từ kho quà.')
      setModal('inbox')
    }finally{branchLookup.current=false}
  }

  async function reveal(preview:boolean,ownedId?:string) {
    if(openingGift)return
    const version=++revealVersion.current
    setError('')
    setRevealFromInbox(Boolean(ownedId))
    setRevealStyle(inbox.find(g=>g.id===ownedId)?.style ?? (guestMode?sceneGifts[0]?.v ?? 0:style))
    setReportGift('')
    setOpenedMedia({})
    setOpenedWish('')
    setOpenedSender('')
    setReplyId('');setReplySent(false)
    setVoucher(null)
    revealParcel.current=undefined
    if(visualPreview && ownedId){
      const gift=demoGifts.find(item=>item.id===ownedId)
      if(gift){setOpenedWish(gift.wish);setOpenedSender(gift.sender)}
    }else if(!preview){
      setOpeningGift(true)
      try{
        const saved=guestMode ? guest : ownedId ? {id:ownedId,guestKey:undefined} : JSON.parse(localStorage.getItem('wishtree:'+slug) ?? 'null')
        if(!saved)throw new Error('Trình duyệt này chưa lưu quà nào cho cây.')
        const path=guestMode?'/api/guest-trees/'+slug+'/open':'/api/trees/'+slug+'/gifts/'+saved.id+'/reveal?scene=1'
        const request={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({guestKey:saved.guestKey})}
        const response=await fetch(path,request)
        if(!response.ok)throw new Error('Chưa thể mở hộp quà này.')
        const data=await response.json()
        setOpenedWish(data.wish)
        setOpenedMedia({art:data.art,music:data.music,source:data.source ?? (guestMode?data.sender:null)})
        if(ownedId && tree.ownsTree)setReportGift(ownedId)
        setOpenedSender(data.sender)
        if(Number.isInteger(data.style))setRevealStyle(data.style)
        const slot=Number.isInteger(data.slot)?data.slot:guestMode?sceneGifts[0]?.s ?? -1:-1
        revealParcel.current={id:String(slot),slot,skin:data.style ?? (guestMode?sceneGifts[0]?.v ?? 0:style)}
        if(data.canReply && ownedId)setReplyId(ownedId)
        // The same authenticated request can be retried to read its existing allocation.
        void fetch('/api/vouchers/'+(data.id ?? saved.id)+'/open',request)
          .then(async reward=>{if(reward.ok){const result=await reward.json();if(version===revealVersion.current)setVoucher(result.voucher)}}).catch(()=>{})
      }catch(cause){
        setError(cause instanceof Error?cause.message:'Chưa thể mở quà.')
        setModal('reveal')
        return
      }finally{setOpeningGift(false)}
    }
    playReveal()
  }

  function playReveal() {
    const artwork=new Image()
    artwork.src='/media/reveal.webp'
    setModel(false)
    if(reducedMotion){
      finishReveal()
      return
    }
    setModal(null)
    setCountdownFrame(3)
    setPhase(1)
    setPlaying(true)
    if(enhancedStage && sceneReady && !reducedMotion){
      setStageMotion({kind:'open',at:performance.now(),length:durations.open,
        parcel:revealParcel.current ?? {id:'sample',slot:-1,skin:revealStyle}})
    }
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

  const stagePlaying=enhancedStage && sceneReady && !!stageMotion
  return <div className="app" data-ceremony={ceremony} data-theme={displayDecor.theme} data-backdrop={displayDecor.backdrop} data-editor={modal==='settings'}
    data-tier={giftCount>=100?3:giftCount>=50?2:giftCount>=10?1:0}
    data-anchor-count={sceneMode && sceneReady?anchorCount:layerCount}
    style={{'--brand-accent':tree.brandColor ?? undefined,'--live-tree-scale':treeScale} as CSSProperties} data-phase={(playing || ceremony) && !stagePlaying ? phase : 0} data-live-scene={sceneReady && sceneMode} data-gift-sending={!!sendingAnimation}>
    <div className="scenery" ref={scene} aria-hidden="true">
      {backgroundPhoto && <img className="tree-own-background" src={backgroundPhoto} alt="" onError={()=>setMissingPhoto(backgroundPhoto)}/>}
      <LayeredScene theme={displayDecor.theme} backdrop={displayDecor.backdrop} garland={displayDecor.garland} gifts={sceneGifts}
        landing={landing} style={playing?revealStyle:style} phase={playing?phase:0}
        visibleTree={!sceneMode || !sceneReady} hideBackdrop={!!backgroundPhoto} onReady={setLayerCount}/>
      {sceneMode && <SceneBoundary key={displayDecor.theme} onFailure={markSceneFailed}>
        <Suspense fallback={null}>
          {enhancedStage ? <div className="live-wonderland" data-owner-interaction={!!tree.ownsTree && !modal && !animationBusy && !sendingAnimation}><WonderlandStage motion={stageMotion} selection={null}
            parcels={attachedParcels} paused={!!modal} still={reducedMotion} garland={displayDecor.garland} treeScale={treeScale}
            ready={markSceneReady} onUnavailable={markSceneFailed} onParcel={tree.ownsTree?openBranch:undefined}/></div> : <ChristmasScene treeScale={treeScale} theme={displayDecor.theme} garland={displayDecor.garland} gifts={sceneGifts} landing={landing} phase={playing ? phase : 0} sent={sent} style={playing?revealStyle:style} ready={markSceneReady} paused={!!modal && modal!=='settings'}/>}
        </Suspense>
      </SceneBoundary>}
    </div>
    <div className="scrim" aria-hidden="true"/>
    <div className="snow" aria-hidden="true">{Array.from({length:27}, (_, i) =>
      <i key={i} style={{left:((i*37.17)%100)+'%', animationDelay:(-i*.73)+'s', animationDuration:(9+(i%7))+'s'}}/>)}</div>
    {(playing || ceremony) && <div className="reveal-effects" aria-live="polite">
      {ceremony && <p className="live-ceremony-label">Lễ khai mở</p>}
      {!stagePlaying && <div className="flare"/>}
      {(!stagePlaying || ceremony) && phase===1 && <div className="cinematic-count" aria-label={countdownFrame + ' giây'}>{countdownFrame}</div>}
      {!stagePlaying && phase===2 && <div className="spiral" aria-hidden="true">
        {Array.from({length:32},(_,i)=><i key={i} style={{'--twist':i*24+'deg','--radius':(18+i*3.7)+'px','--delay':i*.022+'s','--height':i*5+'px'} as CSSProperties}/>)}
      </div>}
      {!stagePlaying && phase===3 && <div className="fireworks" aria-hidden="true">
        {[0,1,2].map(group=><div key={group}>{Array.from({length:22},(_,i)=><i key={i}
          style={{'--direction':i*360/22+'deg','--distance':(55+(i*29)%110)+'px','--delay':group*.18+'s'} as CSSProperties}/>)}</div>)}
      </div>}
      <button className="secondary" onClick={ceremony?finishCeremony:finishReveal}>Bỏ qua hiệu ứng</button>
    </div>}
    <header>
      <a href="/" className="brand"><TreePine size={22} strokeWidth={1.5}/><span>WishTree</span></a>
      {visualPreview && <nav className="season-nav" aria-label="Chọn cây">
        <a aria-current={slug==='giang-sinh'?'page':undefined} href="/">Thông</a>
        <a aria-current={slug==='tet'?'page':undefined} href="/cay/tet">Mai Tết</a>
        <a aria-current={demoCampaign?'page':undefined} href="/cay/thuong-hieu-demo">Công ty</a>
      </nav>}
      <div className="header-actions">
        {<button className="icon renderer-toggle" aria-label={sceneMode?'Chuyển sang cảnh lớp động':'Bật cảnh 3D'}
          aria-pressed={sceneMode} disabled={animationBusy || !!sendingAnimation} onClick={()=>{setSceneReady(false);setSceneMode(previous=>!previous)}}><TreePine size={18}/></button>}
        {!visualPreview && <button className="icon" aria-label="Cây công ty" disabled={animationBusy} onClick={()=>setModal('campaigns')}><Building2 size={18}/></button>}
        {!visualPreview && <button className="icon" aria-label="Cây của tôi" disabled={animationBusy} onClick={() => {setError('');setModal('account')}}><UserRound size={18}/></button>}
        <button className="icon" aria-pressed={!muted} aria-label={muted?'Bật âm thanh':'Tắt âm thanh'} onClick={toggleMusic}>{muted?<VolumeX size={18}/>:<Volume2 size={18}/>}</button>
        {!guestMode && <button className="secondary share" aria-label="Chia sẻ cây" disabled={animationBusy} onClick={() => void share()}><Share2 size={16}/> <span>Chia sẻ cây</span></button>}
      </div>
    </header>
    <main>
      <section className="intro">
        <div className="eyebrow"><Sparkles size={15}/> {seasons[displayDecor.theme].name.toUpperCase()}</div>
        <h1>{tree.title}</h1>
        <p className="tree-owner">
          {tree.logoUrl && <img src={tree.logoUrl} alt="" referrerPolicy="no-referrer" width="28" height="28"/>}
          {tree.brandName || (tree.ownerName ? 'Chủ cây · '+tree.ownerName : guestMode ? 'Cây tạm của bạn' : 'Cây cộng đồng WishTree')}
        </p>
        {treeIssue && <p role="alert">{treeIssue}</p>}
      </section>
      <section className="controls" aria-label="Gửi và mở quà">
        <div className="experience-dock">
          <div className="dock-status">
            <small>{seconds ? 'Mở quà sau' : 'Đã đến giờ mở quà'}</small>
            {seconds>0 && <strong aria-label={`${time[0]} ngày ${time[1]} giờ ${time[2]} phút ${time[3]} giây`}>{time[0]} ngày · {time.slice(1).map(part=>String(part).padStart(2,'0')).join(':')}</strong>}
            <span className="action-caption">{visualPreview?demoGifts.length:tree.giftCount} hộp quà</span>
          </div>
          <div className="actions">
            {!guestMode && <button className="primary" disabled={!!sendingAnimation || animationBusy || !!treeIssue || (tree.kind==='campaign' && !campaignCanReceive)} onClick={openSend}>
              <Gift size={17}/> {visualPreview?'Xem thử gửi quà':'Gửi lời chúc'}
            </button>}
            {((account && tree.ownsTree) || (visualPreview && demoGifts.length>0)) && <button className="secondary"
              disabled={!!sendingAnimation || animationBusy} onClick={()=>void openInbox()}><Gift size={16}/> Quà của tôi</button>}
            {((account && tree.ownsTree && (!tree.campaignState || ['legacy','draft'].includes(tree.campaignState))) || visualPreview) && <button className="secondary"
              disabled={!!sendingAnimation || animationBusy} onClick={()=>setModal('settings')}>{visualPreview?'Trang trí thử':'Trang trí cây'}</button>}
            {guestMode && !treeIssue && <button className="primary" onClick={()=>setModal('account')}>Giữ cây và quà</button>}
            {<button className="secondary"
              disabled={!!sendingAnimation || animationBusy || !!treeIssue || openingGift || (guestMode && seconds>0)}
              onClick={()=>void (account && tree.ownsTree && seconds===0 && !visualPreview?startCeremony():reveal(visualPreview || seconds>0))}>
              <Sparkles size={16}/> {visualPreview || (!guestMode && seconds>0)?'Xem thử mở quà':'Mở quà'}
            </button>}
          </div>
        </div>
        {!visualPreview && tree.ownsTree && tree.ceremonySeen && seconds===0 && <button className="secondary"
          disabled={animationBusy || !!sendingAnimation} onClick={()=>void startCeremony(true)}>Xem lại lễ khai mở</button>}
        {tree.kind==='campaign' && !campaignCanReceive && <p role="status">Cây công ty hiện chưa nhận lời chúc.</p>}
        {!modal && error && <p role="alert">{error}</p>}
        {visualPreview && <p className="dock-foot">Dữ liệu xem thử lưu trên thiết bị này.</p>}
        {revocable>0 && <button className="secondary" disabled={withdrawing} onClick={()=>void revokeContacts()}>Rút đồng ý liên hệ</button>}
        {contactRevoked && <p role="status">Đã rút đồng ý liên hệ.</p>}
      </section>
    </main>
    {modal==='settings' && <aside className="scene-editor" aria-labelledby="editor-title" onKeyDown={event=>{
      if(event.key==='Escape')cancelDecoration()
    }}>
      <header className="editor-header">
        <h2 id="editor-title">Trang trí cây</h2>
        <button className="icon" aria-label="Hủy trang trí" onClick={cancelDecoration}><X size={18}/></button>
      </header>
      <button className="secondary editor-audio" type="button" aria-pressed={!muted} onClick={toggleMusic}>
        {muted?<VolumeX size={15}/>:<Volume2 size={15}/>} {muted?'Nghe thử nhạc nền':'Tắt nghe thử'}
      </button>
      <TreeSettings slug={slug} title={tree.title} theme={tree.theme} opensAt={tree.opensAt} locked={seconds===0 || (tree.kind==='campaign' && giftCount>0)}
        backdrop={tree.backdrop} garland={tree.garland} music={tree.music} size={tree.size} photo={tree.photo} preview={visualPreview} onPreview={next=>{
          if(sceneMode && next.theme!==displayDecor.theme)setSceneReady(false)
          setDraftDecor(next)
          if(!muted){musicStop.current?.();try{musicStop.current=startTreeMusic(next.theme,next.music)}catch{}}
        }} onSave={changes=>{
          if(visualPreview){try{localStorage.setItem(previewDecorationKey,JSON.stringify(changes))}catch{}}
          setTree(current=>({...current,...changes}))
          setDraftDecor(null)
          setModal(null)
        }}/>
    </aside>}
    {modal === 'campaigns'  && <Dialog flow title="Cây công ty" close={() => setModal(null)}>
      {account?<Campaigns/>:<>
        <p>Tạo cây thương hiệu để nhận lời chúc và quản lý quà đáp lễ theo chiến dịch.</p>
        <button className="primary" onClick={()=>{setError('');setModal('account')}}>Đăng nhập hoặc tạo tài khoản</button>
      </>}
    </Dialog>}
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
    {modal === 'inbox' && <Dialog flow title="Quà trên cây của tôi" close={() => setModal(null)}>
      {!visualPreview && <label>Trạng thái quà<select value={inboxState} disabled={loadingInbox} onChange={event=>{
        const next=event.target.value as InboxState
        setInboxState(next)
        void openInbox(undefined,next)
      }}>
        <option value="all">Tất cả</option>
        <option value="locked">Chưa đến giờ</option>
        <option value="ready">Có thể mở</option>
        <option value="opened">Đã mở</option>
      </select></label>}
      {error ? <p role="alert">{error}</p> : inbox.length === 0 ? <p role="status">{loadingInbox?'Đang tải hộp quà…':'Chưa có hộp quà nào.'}</p> :
        <ol className="inbox">{inbox.map((gift,index)=><li key={gift.id}>
          <button className="secondary" disabled={openingGift || Date.parse(gift.opensAt)>now+offset} onClick={()=>void reveal(false,gift.id)}>
            {Date.parse(gift.opensAt)>now+offset ? <LockKeyhole size={16}/> : <Gift size={16}/>} Quà {index+1} · {giftStyles[gift.style]}{gift.openedAt?' · Đã mở':''}
          </button>
          {!visualPreview && <button className="secondary" aria-label={'Ẩn quà ' + (index+1)} onClick={async()=>{
            try {
              const response = await fetch('/api/trees/' + slug + '/gifts/' + gift.id + '/hide',{method:'POST'})
              if (!response.ok) throw new Error()
              setInbox(previous=>previous.filter(item=>item.id!==gift.id))
              void refresh().catch(()=>{})
              void refreshScene().catch(()=>{})
            } catch { setError('Chưa ẩn được hộp quà.') }
          }}>Ẩn</button>}
        </li>)}</ol>}
      {moreInbox && inbox.length>0 && <button className="secondary" disabled={loadingInbox} onClick={()=>void openInbox(inbox[inbox.length-1].id)}>Xem thêm quà</button>}
    </Dialog>}
    {modal === 'send' && <Dialog flow title={step ? 'Chọn hộp quà' : 'Gửi lời chúc'} close={() => setModal(null)}>
      <form onSubmit={event => void send(event)}>
        {step === 0 ? <>
          <label>Tên của bạn<input name="name" disabled={anonymous} required={!anonymous} maxLength={60} defaultValue={name.current} autoComplete="nickname"/></label>
          <label className="check-field"><input type="checkbox" checked={anonymous} onChange={event=>setAnonymous(event.target.checked)}/> Gửi ẩn danh</label>
          <label>Lời chúc<textarea ref={composeWish} name="wish" required maxLength={1000} rows={4} defaultValue={wish.current}/></label>
          <details><summary>Gợi ý lời chúc</summary>
            {sampleWishes.map(sample=><button className="secondary" type="button" key={sample} onClick={()=>{
              if(composeWish.current){composeWish.current.value=sample;composeWish.current.focus()}
            }}>{sample}</button>)}
          </details>
          {!visualPreview && <details>
            <summary>Kèm thiệp ảnh hoặc nhạc</summary>
            <label>Thiệp ảnh<select value={draftMedia.art ?? ''} onChange={event=>{
              const art=event.target.value as CardMedia['art']
              setDraftMedia(current=>({...current,art:art || undefined}))
            }}><option value="">Không kèm ảnh</option>
              {Object.entries(cardArt).map(([id,item])=><option key={id} value={id}>{item.label}</option>)}
            </select></label>
            <label>Nhạc kèm thiệp<select value={draftMedia.music ?? ''} onChange={event=>{
              const music=event.target.value as CardMedia['music']
              setDraftMedia(current=>({...current,music:music || undefined}))
            }}><option value="">Không kèm nhạc</option>
              {Object.entries(cardMusic).map(([id,label])=><option key={id} value={id}>{label}</option>)}
            </select></label>
          </details>}
          <p className="privacy"><LockKeyhole size={14}/> Lời chúc được giữ riêng tư.</p>
          {tree.terms && <details><summary>Điều kiện tham gia</summary><p>{tree.terms}</p>
            {tree.drawOdds && <p>Xác suất rút trúng khi còn quà: {tree.drawOdds/100}% mỗi tài khoản.</p>}</details>}
        </> : <fieldset><legend>Kiểu gói quà</legend><img className="wrapping-preview" data-wrap={style} src="/media/layer-gift.webp" alt=""/><div className="gift-options">
          {giftStyles.map((label, i) => <label className={'gift-option gift-' + i} style={{'--wrap-accent':wraps[i].color} as CSSProperties} key={label}><input type="radio" name="style" checked={style===i} onChange={() => setStyle(i)}/><img data-wrap={i} src="/media/layer-gift.webp" alt=""/>{label}</label>)}
        </div></fieldset>}
        {step===1 && !visualPreview && tree.kind==='campaign' && <div className="contact-consent">
          <label><input type="checkbox" checked={contactAllowed} onChange={event=>setContactAllowed(event.target.checked)}/>
            Tôi đồng ý để ban tổ chức liên hệ qua email về chiến dịch này</label>
          {contactAllowed && <label>Email liên hệ<input value={contactEmail} type="email" required maxLength={254}
            onChange={event=>setContactEmail(event.target.value)}/></label>}
        </div>}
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
      <div className="dialog-actions">
        {qr && <a className="secondary" href={qr} download="wishtree-qr.png">Tải QR</a>}
        <a className="secondary" href={'https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(shareUrl)} target="_blank" rel="noreferrer">Facebook</a>
        {typeof navigator.share==='function' && <button className="secondary" onClick={()=>void navigator.share({url:shareUrl,title:tree.title}).catch(()=>{})}>Zalo và ứng dụng khác</button>}
      </div>
      <button className="primary" onClick={async () => {
        try { await navigator.clipboard.writeText(shareUrl); setCopied(true) }
        catch {setError('Hãy chọn và sao chép liên kết trong ô phía trên.')}
      }}>{copied ? <Check size={17}/> : <ScanLine size={17}/>} {copied ? 'Đã sao chép' : 'Sao chép liên kết'}</button>
    </Dialog>}
    {modal === 'sent' && <Dialog flow title="Đã gửi lời chúc" close={() => setModal(null)}>
      <p>{landed ? 'Hộp quà của bạn đã được thêm vào cây.' : 'Cây đã dùng hết 1.000 vị trí. Quà của bạn vẫn được lưu trong hộp thư.'}</p>
      {demoCampaign && <p>Quà đáp lễ đã sẵn sàng trong hộp thư xem thử.</p>}
      {visualPreview && <button className="secondary" onClick={()=>void openInbox()}>Xem quà nhận được</button>}
      {guestTree && <p><a className="secondary" href={'/cay/'+guestTree}>Xem cây tạm và quà đáp lễ</a></p>}
      {!anonymous && !account && !guestTree && tree.ownerName && tree.kind==='personal' && <p><button className="secondary" onClick={()=>setModal('account')}>Tạo cây để nhận quà hồi đáp</button></p>}
      {!guestTree && returns>0 && <p>Quà đáp lễ đang chờ bạn. <button className="secondary" onClick={()=>setModal('account')}>Mở cây của tôi</button></p>}
      {revocable>0 && <p><button className="secondary" disabled={withdrawing} onClick={()=>void revokeContacts()}>Rút đồng ý liên hệ</button></p>}
      {contactRevoked && <p role="status">Đã rút đồng ý liên hệ.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" onClick={() => setModal(null)}>Về cây điều ước</button>
    </Dialog>}
    {modal === 'reply' && <Dialog title="Gửi quà hồi đáp" close={()=>{setError('');setModal('reveal')}}>
      <form onSubmit={async event=>{
        event.preventDefault()
        const form=new FormData(event.currentTarget)
        if(Array.from(String(form.get('wish') ?? '').trim()).length>500){setError('Lời chúc hồi đáp tối đa 500 ký tự.');return}
        setError('');setBusy(true)
        try{
          const response=await fetch('/api/trees/'+slug+'/gifts/'+replyId+'/reply',{
            method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({wish:form.get('wish'),style:Number(form.get('style'))})
          })
          if(!response.ok)throw new Error()
          setReplyId('');setReplySent(true);setModal('reveal')
        }catch{setError('Chưa gửi được quà hồi đáp. Quà này có thể đã được hồi đáp.')}
        finally{setBusy(false)}
      }}>
        <label>Lời chúc hồi đáp<textarea name="wish" maxLength={1000} required rows={4}/></label>
        <label>Kiểu hộp<select name="style">{giftStyles.map((label,index)=><option key={label} value={index}>{label}</option>)}</select></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>Gửi quà hồi đáp</button>
      </form>
    </Dialog>}
    {modal === 'reveal'  && <Dialog title={error ? 'Chưa mở được quà' : 'Điều kỳ diệu trong hộp quà'} close={()=>{revealVersion.current++;if(revealFromInbox)void openInbox();else setModal(null)}}>
      {error ? <p role="alert">{error}</p> : <>
        {(model || !openedWish) && <GiftErrorBoundary>{model ? <Suspense fallback={giftImage}><GiftModel fallback={giftImage}/></Suspense> : giftImage}</GiftErrorBoundary>}
        <GreetingCard wish={openedWish || seasons[tree.theme].wish} sender={openedSender}
          media={openedMedia} theme={tree.theme} sample={!openedWish}/>
        {replyId && <button className="secondary" onClick={()=>setModal('reply')}>Gửi quà hồi đáp</button>}
        {replySent && <p role="status">Đã gửi quà hồi đáp.</p>}
        {reportGift && <WishReport key={reportGift} slug={slug} id={reportGift}/>}
        {voucher && <div className="voucher" data-winner={voucher.mode==='draw'} role="status">
          <span className="voucher-category">{voucher.mode==='draw' ? 'Bạn đã trúng quà' : 'Voucher quà tặng'}</span>
          <strong>{voucher.label}</strong>
          <p>{voucher.redeemed ? 'Voucher đã đổi' : 'Mã đổi: '+voucher.code}</p>
        </div>}
        <div className="dialog-actions">
          <button className="secondary" onClick={()=>void downloadKeepsake(tree.title,'',tree.theme==='tet').catch(()=>setError('Chưa lưu được ảnh.'))}>Lưu ảnh kỷ niệm</button>
          {openedWish && <button className="secondary" onClick={()=>void downloadKeepsake(tree.title,openedWish,tree.theme==='tet').catch(()=>setError('Chưa lưu được ảnh.'))}>Lưu ảnh kèm lời chúc</button>}
        </div>
        <div className="dialog-actions">
          <button className="secondary" onClick={playReveal}>Xem lại hiệu ứng</button>
          <button className="secondary" aria-pressed={model} onClick={()=>setModel(!model)}>{model?'Đóng hộp quà 3D':'Xem hộp quà 3D'}</button>
        </div>
      </>}
    </Dialog>}
  </div>
}

const Wonderland = lazy(() => import('./wonderland/experience'))
const showWonderland = ["/wonderland", "/wonderland/"].includes(location.pathname) ||
  (import.meta.env.VITE_WONDERLAND_REVIEW === '1' && location.pathname === '/')
const adminPage=location.pathname.replace(/\/$/,'')
createRoot(document.getElementById('root')!).render(
  adminPage==='/admin' ? <AdminOverview/> :
  adminPage==='/admin/users' ? <AdminUsers/> :
  adminPage==='/admin/privacy' ? <AdminPrivacy/> :
  adminPage==='/admin/moderation' ? <AdminModeration/> :
  adminPage==='/admin/campaigns' ? <CampaignAdmin/> :
  showWonderland ? <Suspense fallback={null}><Wonderland/></Suspense> : <App/>
)
