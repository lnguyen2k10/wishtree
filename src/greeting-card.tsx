import { useEffect,useRef,useState } from 'react'
import { Music2,Pause,Sparkles } from 'lucide-react'
import { startTreeMusic } from './tree-music'
import type { Theme } from './tree-settings'

export const cardArt={
  gold:{label:'Hộp quà ánh vàng',src:'/media/reveal.webp'},
  forest:{label:'Rừng Giáng sinh',src:'/media/forest.webp'},
  tet:{label:'Sắc xuân',src:'/media/tet.webp'},
} as const
export const cardMusic={gentle:'Êm dịu',celebration:'Rộn ràng'} as const
export type CardArt=keyof typeof cardArt
export type CardMusic=keyof typeof cardMusic
export type CardMedia={art?:CardArt|null;music?:CardMusic|null;source?:string|null}

export function GreetingCard({wish,sender,media,theme,sample}:{
  wish:string;sender:string;media:CardMedia;theme:Theme;sample:boolean
}){
  const [listening,setListening]=useState(false)
  const stop=useRef<(()=>void)|undefined>(undefined)
  useEffect(()=>()=>stop.current?.(),[])
  const art=media.art ? cardArt[media.art] : null
  function toggleMusic(){
    if(listening){stop.current?.();stop.current=undefined;setListening(false);return}
    if(!media.music)return
    try{stop.current=startTreeMusic(theme,media.music);setListening(true)}catch{}
  }
  return <article className="greeting-card" aria-label="Thiệp lời chúc">
    {art && <img className="greeting-art" src={art.src} alt={art.label}/>}
    <div className="greeting-paper">
      <Sparkles size={21} aria-hidden="true"/>
      <div className="greeting-meta">
        {sender && <p>Từ {sender}</p>}
        {media.source && <p><span>Nguồn ·</span> {media.source}</p>}
      </div>
      <blockquote className="wish">{wish}</blockquote>
      {sample && <p className="greeting-sample">Lời chúc xem thử</p>}
      {media.music && <button type="button" className="greeting-music" aria-pressed={listening} onClick={toggleMusic}>
        {listening?<Pause size={16}/>:<Music2 size={16}/>}
        {listening?'Dừng nhạc kèm thiệp':'Nghe nhạc kèm thiệp'} · {cardMusic[media.music]}
      </button>}
    </div>
  </article>
}
