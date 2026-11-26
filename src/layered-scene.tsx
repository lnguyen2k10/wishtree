import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Backdrop, Garland, Theme } from './tree-settings'
import type { SceneGift } from './scene-slots'
import { backdrops, seasons } from './scene-catalog'

type Point=[number,number]
type LayerProps={
  theme:Theme; backdrop:Backdrop; garland:Garland; gifts:SceneGift[]; landing:number|null
  phase:number; style:number; visibleTree:boolean; hideBackdrop?:boolean; onReady:(count:number)=>void
}

export const LayeredScene=memo(function LayeredScene({theme,backdrop,garland,gifts,landing,phase,style,visibleTree,hideBackdrop=false,onReady}:LayerProps){
  const season=seasons[theme]
  const [points,setPoints]=useState<{theme:Theme;values:Point[]}|null>(null)
  const dots=points?.theme===theme ? points.values : []
  const refs=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const request=new AbortController()
    fetch(season.anchors,{signal:request.signal}).then(async response=>{
      if(!response.ok)return
      const values=await response.json() as Point[]
      if(request.signal.aborted)return
      setPoints({theme,values})
      onReady(values.length)
    }).catch(()=>{})
    return ()=>request.abort()
  },[season,theme,onReady])

  useEffect(()=>{
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const root=refs.current
    let frame=0
    const move=(event:PointerEvent)=>{
      if(event.pointerType==='touch')return
      const x=(event.clientX/window.innerWidth-.5)*2
      const y=(event.clientY/window.innerHeight-.5)*2
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(()=>{
        root?.style.setProperty('--parallax-x',String(x))
        root?.style.setProperty('--parallax-y',String(y))
      })
    }
    window.addEventListener('pointermove',move,{passive:true})
    return ()=>{window.removeEventListener('pointermove',move);cancelAnimationFrame(frame)}
  },[])

  const lights=useMemo(()=>dots.slice(0,280).filter((_,index)=>index%3===0),[dots])
  const target=landing===null?undefined:dots[landing]
  const background=backdrop==='outdoor'?season.outdoor:backdrops[backdrop].thumbnail
  return <div className="layered-world" ref={refs} data-renderer={visibleTree?'layers':'webgl'} data-garland={garland}>
    {!hideBackdrop && <div className="world-back" key={background ?? 'studio'} style={background ? {'--plate':`url(${background})`} as CSSProperties:undefined}/>}
    <div className="world-haze"/>
    <div className="world-floor"/>
    {visibleTree && <div className="world-tree" data-season={theme}>
      <img className="tree-cutout" src={season.tree} alt="" draggable={false}/>
      {theme==='christmas' && <span className="tree-star">✦</span>}
      {garland!=='off' && <div className="tree-lights">{lights.map(([x,y],index)=>
        <i key={index} style={{left:`${x}%`,top:`${y}%`,'--delay':`${index%13*-.31}s`,
          '--bulb':garland==='rainbow'?['#ef6593','#fabd59','#69c5f1','#73ebbd'][index%4]:'#ffd580'} as CSSProperties}/>
      )}</div>}
      <div className="tree-parcels">{gifts.filter(gift=>gift.s!==landing && dots[gift.s]).map(gift=>{
        const [x,y]=dots[gift.s]
        return <img key={gift.s} data-slot={gift.s} data-wrap={gift.v} src="/media/layer-gift.webp" alt="" draggable={false}
          style={{left:`${x}%`,top:`${y}%`,width:gifts.length>220?'3%':gifts.length>80?'4.4%':'6.8%'}}/>
      })}</div>
      {target && <img className="tree-flight" key={landing} src="/media/layer-gift.webp" alt="" data-wrap={style}
        style={{left:`${target[0]}%`,top:`${target[1]}%`}}/>}
    </div>}
    {visibleTree && phase>=4 && <div key="unbox" className="world-unbox" data-opening={phase>=5}>
      <div className="unbox-light"/>
      <div className="unbox-lid" data-wrap={style}/>
      <div className="unbox-body" data-wrap={style}/>
      {phase>=5 && Array.from({length:27},(_,i)=><i key={i} style={{
        '--angle':`${i*137.5}deg`,'--reach':`${65+(i*19)%145}px`,'--delay':`${i%6*.08}s`,
      } as CSSProperties}/>)}
    </div>}
  </div>
})
