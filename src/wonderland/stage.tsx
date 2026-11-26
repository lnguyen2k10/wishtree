import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AdditiveBlending, Box3, BufferGeometry, CanvasTexture, Color, DoubleSide, Shape, Float32BufferAttribute, Group, LineSegments, MathUtils, Mesh, MeshStandardMaterial, PMREMGenerator, Points, PointLight, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { BranchGifts } from './branch-gifts'
import type { Garland } from '../tree-settings'
import { branchAnchors, compactGift } from '../scene-slots'
import { skins, type Motion, type SceneParcel } from './contract'

const {smoothstep,lerp}=MathUtils
const up=new Vector3(0,1,0)
const partName=(name:string)=>name.replace(/[\s_.-]/g,'').toLowerCase()

function Gift({skin,opening=0}:{skin:number;opening?:number}){
  const source=useLoader(GLTFLoader,'/media/gift.glb')
  const model=useMemo(()=>{
    const item=source.scene.clone(true)
    const look=skins[skin] ?? skins[0]
    const cache=new Map<MeshStandardMaterial,MeshStandardMaterial>()
    item.scale.set(look.shape[0],look.shape[1],look.shape[2])
    item.traverse(node=>{
      if(!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial))return
      const original=node.material
      let material=cache.get(original)
      if(!material){
        material=original.clone()
        if(/velvet/i.test(original.name)){
          material.color.set(look.color);material.roughness=look.roughness;material.metalness=look.metalness
        }else if(/gold/i.test(original.name)){
          material.color.set(look.ribbon);material.roughness=.29
        }
        cache.set(original,material)
      }
      node.material=material
    })
    return {item,materials:[...cache.values()]}
  },[source,skin])
  useEffect(()=>()=>model.materials.forEach(material=>material.dispose()),[model])
  const parts=useMemo(()=>{
    const lid=model.item.getObjectByName('GiftLid')
    return {lid,height:lid?.position.y ?? 0,wrap:model.item.children.flatMap(node=>node===lid ? node.children : [node])
      .filter(node=>/satinbowloop|trailingbowribbon|bowknot|vertical.*ribbon/.test(partName(node.name)))
      .map(node=>({node,position:node.position.clone(),rotation:node.rotation.clone()}))}
  },[model])
  useFrame(()=>{
    const dt=opening ? (performance.now()-opening)/1000 : 0
    const loosen=smoothstep(dt,1.15,2.45)
    const lift=smoothstep(dt,2.5,3.65)
    parts.wrap.forEach(({node,position,rotation},index)=>{
      node.position.copy(position)
      node.position.x+=(index%2 ? 1 : -1)*loosen*.84
      node.position.y+=loosen*.35
      node.rotation.z=rotation.z+(index%2 ? 1 : -1)*loosen*.69
      node.scale.setScalar(1-loosen*.64)
    })
    if(parts.lid){
      parts.lid.position.y=parts.height+lift*1.18
      parts.lid.position.x=-lift*.44
      parts.lid.rotation.z=lift*.33
      parts.lid.rotation.x=-lift*.26
    }
  })
  return <primitive object={model.item}/>
}

function Envelope({ started }: { started: number }) {
  const envelope = useRef<Group>(null)
  const flap = useMemo(() => new Shape().moveTo(-.53,.33).lineTo(0,-.05).lineTo(.53,.33).closePath(), [])
  useFrame(() => {
    const progress = smoothstep((performance.now() - started) / 1000, 3.65, 5.55)
    const item = envelope.current!
    item.visible = progress > 0
    item.position.set(0, .72 + 1.48 * progress, .26 + .78 * progress)
    item.rotation.set(-.32 * (1-progress), -.34*progress, .24 * (1-progress))
    item.scale.setScalar(.16 + .84 * progress)
  })
  return <group ref={envelope} visible={false}>
    <mesh><boxGeometry args={[1.06,.66,.034]}/><meshStandardMaterial color="#ffe0a1" roughness={.57}/></mesh>
    <mesh position={[0,0,.02]}><shapeGeometry args={[flap]}/><meshStandardMaterial color="#efba65" side={DoubleSide}/></mesh>
    <mesh position={[0,-.045,.033]} rotation-x={Math.PI/2}><cylinderGeometry args={[.085,.085,.025,24]}/>
      <meshStandardMaterial color="#a50b31" roughness={.52}/>
    </mesh>
    <mesh position={[0,-.045,.051]}><circleGeometry args={[.063,24]}/><meshStandardMaterial color="#ac2340"/></mesh>
  </group>
}

function Atmosphere({motion,low,still,actor}:{motion:Motion|null;low:boolean;still:boolean;actor:React.RefObject<Group|null>}){
  const snow=useRef<Points>(null)
  const sparks=useRef<Points>(null)
  const streaks=useRef<LineSegments>(null)
  const count=low?150:270
  const data=useMemo(()=>Array.from({length:count},(_,i)=>[
    ((i*1.137)%1-.5)*14,(i*.1731)%1*7,((i*.227)%1-.5)*5
  ]),[count])
  const snowGeo=useMemo(()=>new BufferGeometry().setAttribute('position',new Float32BufferAttribute(data.flat(),3)),[data])
  const sparkGeo=useMemo(()=>new BufferGeometry().setAttribute('position',new Float32BufferAttribute(new Float32Array(count*3),3)),[count])
  const streakGeo=useMemo(()=>new BufferGeometry().setAttribute('position',new Float32BufferAttribute(new Float32Array(count*6),3)),[count])
  useEffect(()=>()=>{snowGeo.dispose();sparkGeo.dispose();streakGeo.dispose()},[snowGeo,sparkGeo,streakGeo])
  useFrame(({clock})=>{
    const elapsed=clock.elapsedTime
    const dt=motion?(performance.now()-motion.at)/1000:0
    const cloud=snow.current
    if(cloud && !still){
      const position=cloud.geometry.getAttribute('position')
      data.forEach(([x,y,z],i)=>position.setXYZ(i,x+Math.sin(elapsed*.75+i)*.2,(y-elapsed*.34%7+7)%7,z))
      position.needsUpdate=true
    }
    const effect=sparks.current!
    const ceremony=motion?.kind==='ceremony'
    const opening=motion?.kind==='open' && dt>=2.5 && dt<5.5
    const sending=motion?.kind==='send' && dt>=.6 && dt<2.45 && actor.current
    const lines=streaks.current!
    effect.visible=!still && ((ceremony && dt>=3 && dt<15) || opening || !!sending)
    lines.visible=effect.visible && !!((ceremony && dt>=9 && dt<14.5) || opening)
    if(!effect.visible)return
    const position=effect.geometry.getAttribute('position')
    const trail=lines.geometry.getAttribute('position')
    for(let i=0;i<count;i++){
      if(sending){
        const {x,y,z}=sending.position
        const phase=i/count*Math.PI*2
        const radius=dt>1.8 ? .15+(dt-1.8)*.5 : .04+(i%19)*.012
        position.setXYZ(i,x+Math.cos(phase)*radius,y+Math.sin(phase)*radius-(i%7)*.025,z+(i%9)*.05)
      }else if(ceremony && dt<9){
        const h=(i/count+dt*.38)%1
        const turn=h*22+dt*1.6
        const r=(1-h)*1.35+.14
        position.setXYZ(i,Math.cos(turn)*r,.3+h*4.68,Math.sin(turn)*r)
      }else{
        const batch=ceremony?i%3:0
        const progress=ceremony?((dt-9+batch*.43)%1.75):Math.min(2,(dt-2.5))
        const theta=i*2.399963
        const radius=(.35+(i*7%19)/12)*progress
        const cx=ceremony?(low?[-1.04,.99,.12]:[-2.4,2.2,.36])[batch]:0
        const cy=ceremony?[4.42,4.7,5.2][batch]:2.6
        const x=cx+Math.cos(theta)*radius
        const y=cy+Math.sin(theta)*radius-progress*progress*.2
        const z=ceremony?-1.4+Math.sin(i)*.38:4.35+Math.sin(i)*.65*progress
        position.setXYZ(i,x,y,z)
        trail.setXYZ(i*2,x,y,z)
        trail.setXYZ(i*2+1,lerp(x,cx,.17),lerp(y,cy,.17),z-.05)
      }
    }
    position.needsUpdate=true
    if(lines.visible)trail.needsUpdate=true
  })
  return <>
    <points ref={snow} geometry={snowGeo} frustumCulled={false}><pointsMaterial color="#d9ebff" transparent opacity={.65} size={.023} depthWrite={false}/></points>
    <points ref={sparks} geometry={sparkGeo} visible={false} frustumCulled={false}><pointsMaterial color="#ffca57" transparent opacity={.95} size={.075} toneMapped={false} blending={AdditiveBlending} depthWrite={false}/></points>
    <lineSegments ref={streaks} geometry={streakGeo} visible={false} frustumCulled={false}>
      <lineBasicMaterial color="#ffb644" toneMapped={false} transparent opacity={.55} blending={AdditiveBlending} depthWrite={false}/>
    </lineSegments>
  </>
}

function TreeLights({anchors,rainbow}:{anchors:Vector3[];rainbow:boolean}){
  const map=useMemo(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=64
    const context=canvas.getContext('2d')!
    const glow=context.createRadialGradient(32,32,0,32,32,32)
    glow.addColorStop(0,'#fff')
    glow.addColorStop(.14,'#fff0bc')
    glow.addColorStop(.29,'#ffbf5f88')
    glow.addColorStop(1,'#ffad3800')
    context.fillStyle=glow
    context.fillRect(0,0,64,64)
    return new CanvasTexture(canvas)
  },[])
  const geometry=useMemo(()=>{
    const strands=anchors.slice(0,620).filter((_,index)=>index%3===0)
    const colors=['#ffa346','#ff648f','#65e2ff','#b3ff89'].map(value=>new Color(value))
    return new BufferGeometry()
      .setAttribute('position',new Float32BufferAttribute(strands.flatMap(p=>[p.x,p.y,p.z]),3))
      .setAttribute('color',new Float32BufferAttribute(strands.flatMap((_,index)=>colors[index%colors.length].toArray()),3))
  },[anchors])
  useEffect(()=>()=>{geometry.dispose();map.dispose()},[geometry,map])
  return <points geometry={geometry}>
    <pointsMaterial map={map} size={.105} color={rainbow?'#ffffff':'#ffe2ae'} vertexColors={rainbow} transparent depthWrite={false} blending={AdditiveBlending}/>
  </points>
}

type Props={motion:Motion|null;selection:number|null;parcels:SceneParcel[];ready:(count:number)=>void;
  onParcel?:(parcel:SceneParcel)=>void;paused:boolean;still:boolean;onUnavailable:()=>void;garland?:Garland; treeScale?:number}

function Scene({motion,selection,parcels,ready,onParcel,paused,still,onUnavailable,garland='gold',treeScale=1}:Props){
  const {gl,scene,viewport,size}=useThree()
  useEffect(()=>{
    const canvas=gl.domElement
    canvas.addEventListener('webglcontextlost',onUnavailable)
    return ()=>canvas.removeEventListener('webglcontextlost',onUnavailable)
  },[gl,onUnavailable])
  const loader=useMemo(()=>new KTX2Loader().setTranscoderPath('/media/basis/').setWorkerLimit(1).detectSupport(gl),[gl])
  const spruce=useLoader(GLTFLoader,'/media/fir.glb',loaderInstance=>loaderInstance.setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(loader))
  const low=size.width<750
  const giftScale=.092/Math.sqrt(Math.max(1,parcels.length/110))
  const model=useMemo(()=>{
    const root=spruce.scene.clone(true)
    const b=new Box3().setFromObject(root)
    const center=b.getCenter(new Vector3())
    const scale=5/b.getSize(new Vector3()).y
    const materials=new Set<MeshStandardMaterial>()
    root.scale.set(scale*1.15,scale,scale*1.15)
    root.position.set(-center.x*scale*1.15,-b.min.y*scale,-center.z*scale*1.15)
    root.traverse(node=>{
      if(!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial))return
      if(/needle|bulb|straw/.test(node.material.name)){
        const m=node.material.clone()
        if(/needle/.test(m.name)){m.emissive.set('#526931');m.emissiveMap=m.map;m.emissiveIntensity=.85}
        else{m.emissive=new Color('#ffba48');m.emissiveIntensity=/bulb/.test(m.name)?2.9:1.9}
        node.material=m;materials.add(m)
      }
    })
    return {root,materials}
  },[spruce])
  const giftSource=useLoader(GLTFLoader,'/media/gift.glb')
  const branchParts=useMemo(()=>compactGift(giftSource.scene).flatMap(part=>{
    if(part.material instanceof MeshStandardMaterial)return [{...part,material:part.material}]
    part.geometry.dispose()
    part.material.dispose()
    return []
  }),[giftSource])
  useEffect(()=>()=>branchParts.forEach(({geometry,material})=>{geometry.dispose();material.dispose()}),[branchParts])
  const attached=useMemo(()=>parcels.filter(item=>item.id!==motion?.parcel?.id),[parcels,motion?.parcel?.id])
  const anchors=useMemo(()=>branchAnchors(model.root).map(point=>{
    // Needle cards have transparent margins. Seat the parcel inside the foliage.
    point.x*=.84
    point.z*=.84
    return point
  }),[model])
  const readyEffect=useRef(false)
  useEffect(()=>()=>{
    for(const material of model.materials)material.dispose()
  },[model])
  useEffect(()=>{
    const pmrem=new PMREMGenerator(gl)
    const studio=new RoomEnvironment()
    const map=pmrem.fromScene(studio,.05)
    scene.environment=map.texture
    scene.environmentIntensity=.80
    studio.dispose();pmrem.dispose()
    return ()=>{scene.environment=null;map.dispose()}
  },[gl,scene])
  useEffect(()=>{
    for(const material of model.materials){
      if(!/bulb/.test(material.name))continue
      material.emissiveIntensity=garland==='off'?0:2.9
      material.emissive.set(garland==='rainbow'?'#fc6ab2':'#ffba48')
    }
  },[garland,model])
  const actor=useRef<Group>(null)
  const trunk=useRef<Group>(null)
  const keyLight=useRef<PointLight>(null)
  const starLight=useRef<PointLight>(null)
  const target=useMemo(()=>new Vector3(0,2.55,0),[])
  useFrame(({clock,camera})=>{
    if(!readyEffect.current){readyEffect.current=true;ready(anchors.length)}
    const t=motion?Math.max(0,(performance.now()-motion.at)/1000):0
    const kind=motion?.kind
    const gift=motion?.parcel
    const intro=kind==='intro' && !still?1-smoothstep(t,0,2.5):0
    const ceremony=kind==='ceremony'
    const celebration=ceremony?smoothstep(t,0,3)*(1-smoothstep(t,13.5,16)):0
    const darken=ceremony?smoothstep(t,0,2.5)*(1-smoothstep(t,5.75,7.25)):0
    const starFlare=ceremony?smoothstep(t,5.7,6.4)*(1-smoothstep(t,8.4,9.25)):0
    const open=kind==='open'
    const z=low?10.5:9.7
    camera.position.set(still?0:Math.sin(clock.elapsedTime*.22)*.16+celebration*.45,2.58,z+intro*1.15+celebration*.65)
    camera.lookAt(target)
    if(trunk.current)trunk.current.rotation.y=still ? 0 : Math.sin(clock.elapsedTime*.37)*.049
    if(starLight.current)starLight.current.intensity=starFlare*34
    if(keyLight.current){
      const flare=open ? smoothstep(t,1.6,2.6)*(1-smoothstep(t,3.2,5.4)) : 0
      keyLight.current.position.set(.3,flare ? 2.45 : 2.6,flare ? 5 : 2.9)
      keyLight.current.intensity=20-darken*16+starFlare*32+flare*42
    }
    const moving=actor.current
    if(!moving)return
    const branch=gift ? anchors[gift.slot]?.clone().multiplyScalar(treeScale).applyAxisAngle(up,trunk.current?.rotation.y ?? 0) : undefined
    if(kind==='send' && branch){
      const p=smoothstep(t,.60,1.8)
      moving.position.set(lerp(-.23,branch.x,p),lerp(2.05,branch.y,p)+Math.sin(p*Math.PI)*1.03,lerp(4.2,branch.z,p))
      moving.scale.setScalar(lerp(.51,giftScale*treeScale,p)*(t>1.8?1+Math.sin((t-1.8)*15)*.08:1))
      moving.rotation.y=.38+p*3.2
    }else if(open){
      const p=smoothstep(t,0,1.2)
      moving.position.set(lerp(branch?.x ?? 0,0,p),lerp(branch?.y ?? 2.5,1.85,p),lerp(branch?.z ?? .8,4.55,p))
      moving.scale.setScalar(lerp(giftScale*treeScale,low?.61:.87,p))
      moving.rotation.y=lerp(.8,.34,p)
    }else{
      moving.position.set(low?.85:0,low?1.43:1.68,4.35)
      moving.scale.setScalar(low?.31:.67)
      moving.rotation.y=still?.42:clock.elapsedTime*.45
    }
  })
  const activeSkin=motion?.parcel?.skin ?? selection
  return <group position={[viewport.width*(low?0:.025),0,0]}>
    <group ref={trunk} scale={treeScale}>
      <primitive object={model.root}/>
      {garland!=='off' && <TreeLights anchors={anchors} rainbow={garland==='rainbow'}/>}
      <BranchGifts anchors={anchors} parcels={attached} parts={branchParts} giftScale={giftScale}
        onOpen={parcel=>{if(!paused && !motion)onParcel?.(parcel)}}/>
    </group>
    {[[-.95,.36,.42],[-.37,1.07,.32],[.57,.76,.46],[1.02,.12,.28]].map(([x,z,scale],index)=>
      <group key={x} position={[x,.025,z]} rotation-y={index*.32-.35} scale={scale}><Gift skin={index===1?1:0}/></group>)}
    {activeSkin!==null && activeSkin!==undefined && <group ref={actor}>
      <Gift skin={activeSkin} opening={motion?.kind==='open'?motion.at:0}/>
      {motion?.kind==='open' && <Envelope started={motion.at}/>}
    </group>}
    <pointLight ref={starLight} position={[0,4.9*treeScale,.6]} color="#ffd28d" intensity={0} distance={5}/>
    <pointLight ref={keyLight} position={[.3,2.6,2.9]} color="#ffbb67" distance={10}/>
    <Atmosphere motion={motion} low={low} still={still} actor={actor}/>
  </group>
}

export default function WonderlandStage(props:Props){
  const [visible,setVisible]=useState(()=>!document.hidden)
  useEffect(()=>{
    const update=()=>setVisible(!document.hidden)
    document.addEventListener('visibilitychange',update)
    return ()=>document.removeEventListener('visibilitychange',update)
  },[])
  return <Canvas frameloop={visible && !props.still && (!props.paused || props.selection!==null)?'always':'demand'} aria-hidden="true" camera={{position:[0,2.58,10.5],fov:35}}
    dpr={[1,1.25]} gl={{alpha:true,antialias:false,powerPreference:'default'}}>
    <hemisphereLight color="#d2e5ff" groundColor="#553027" intensity={1.4}/>
    <directionalLight position={[3,6,4]} color="#ffe1a3" intensity={2.15}/>
    <directionalLight position={[-3,4,-3]} color="#7cbfff" intensity={2.0}/>
    <Scene {...props}/>
  </Canvas>
}
