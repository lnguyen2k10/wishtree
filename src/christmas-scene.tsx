import { skins } from './wonderland/contract'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, Box3, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, Material, MathUtils, Mesh, MeshStandardMaterial, Points, PointsMaterial, Vector3 } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { AttachedGifts, branchAnchors, type SceneGift } from './scene-slots'
import type { Garland, Theme } from './tree-settings'

type SceneProps = {
  treeScale?:number
  phase:number;sent:number;style:number;ready:(count:number)=>void;paused:boolean
  theme:Theme;garland:Garland;gifts:SceneGift[];landing:number|null
}
const height = 5

function createGiftPile(source: Group) {
  const byMaterial = new Map<Material,BufferGeometry[]>()
  for (const [x,z,scale,yaw] of [
    [-.89,.74,.5,.19],[.78,.64,.43,-.27],[-.28,1.34,.32,-.2],[.36,1.05,.38,.33]
  ]) {
    const box=source.clone(true)
    box.position.set(x,.02,z)
    box.scale.setScalar(scale)
    box.rotation.y=yaw
    box.updateMatrixWorld(true)
    box.traverse(node=>{
      if (!(node instanceof Mesh) || Array.isArray(node.material)) return
      const geometry=node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone()
      for (const attribute of Object.keys(geometry.attributes)) {
        if (attribute!=='position' && attribute!=='normal') geometry.deleteAttribute(attribute)
      }
      geometry.applyMatrix4(node.matrixWorld)
      const pieces=byMaterial.get(node.material) ?? []
      pieces.push(geometry)
      byMaterial.set(node.material,pieces)
    })
  }
  const pile=new Group()
  for (const [material,pieces] of byMaterial) {
    const merged=mergeGeometries(pieces)
    if (merged) pile.add(new Mesh(merged,material))
    pieces.forEach(piece=>piece.dispose())
  }
  return pile
}
function addBulbGlow(tree:Group,garland:Garland) {
  if(garland==='off')return
  tree.updateMatrixWorld(true)
  const positions:number[]=[]
  const sample=new Vector3()
  const colors:number[]=[]
  tree.traverse(node=>{
    if (!(node instanceof Mesh) || Array.isArray(node.material) || node.material.name!=='bulb') return
    const points=node.geometry.getAttribute('position')
    for(let index=0;index<points.count;index+=24) {
      sample.fromBufferAttribute(points,index).applyMatrix4(node.matrixWorld)
      positions.push(sample.x,sample.y,sample.z)
      const tint=new Color().setHSL((index*.017)%1,.9,.62)
      colors.push(tint.r,tint.g,tint.b)
    }
  })
  const gradient=document.createElement('canvas')
  gradient.width=gradient.height=32
  const paint=gradient.getContext('2d')
  if(!paint || !positions.length) return
  const halo=paint.createRadialGradient(16,16,0,16,16,16)
  halo.addColorStop(0,'rgba(255,220,132,0.85)')
  halo.addColorStop(.2,'rgba(255,177,54,0.36)')
  halo.addColorStop(1,'rgba(255,125,24,0)')
  paint.fillStyle=halo
  paint.fillRect(0,0,32,32)
  const geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(positions,3))
  if(garland==='rainbow')geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  const glow=new Points(geometry,new PointsMaterial({
    map:new CanvasTexture(gradient),size:.145,transparent:true,
    blending:AdditiveBlending,depthWrite:false,opacity:.66,vertexColors:garland==='rainbow'
  }))
  glow.name='Tree bulb glow'
  return glow
}

function BlossomLights({points,garland}:{points:Vector3[];garland:Garland}) {
  const geometry=useMemo(()=>{
    const coords:number[]=[],colors:number[]=[]
    const gold=new Color('#ffba46')
    points.slice(0,180).filter((_,index)=>index%3===0).forEach((point,index)=>{
      coords.push(point.x,point.y+.035,point.z)
      const color=garland==='rainbow' ? new Color().setHSL((index*.183)%1,1,.67) : gold
      colors.push(color.r,color.g,color.b)
    })
    return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(coords,3))
      .setAttribute('color',new Float32BufferAttribute(colors,3))
  },[points,garland])
  useEffect(()=>()=>geometry.dispose(),[geometry])
  if(garland==='off')return null
  return <points geometry={geometry}><pointsMaterial size={.038} vertexColors
    transparent opacity={.92} blending={AdditiveBlending} depthWrite={false}/></points>
}

function World({phase,sent,style,low,still,ready,theme,garland,gifts,landing,treeScale=1}: SceneProps & {low:boolean;still:boolean}) {
  const gl=useThree(state=>state.gl)
  const textureLoader=useMemo(()=>new KTX2Loader().setTranscoderPath('/media/basis/').setWorkerLimit(1).detectSupport(gl),[gl])
  const fir = useLoader(GLTFLoader,theme==='tet'?'/media/mai.glb':'/media/fir.glb',loader=>{
    loader.setMeshoptDecoder(MeshoptDecoder)
    loader.setKTX2Loader(textureLoader)
  })
  const gift = useLoader(GLTFLoader,'/media/gift.glb')
  const model = useMemo(()=>{
    const root=fir.scene.clone(true)
    const bounds=new Box3().setFromObject(root)
    const center=bounds.getCenter(new Vector3())
    const size=bounds.getSize(new Vector3())
    const scale=height/size.y
    root.traverse(node=>{
      if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return
      if (node.material.name==='tree_needles_0') {
        const material=node.material.clone()
        material.emissive.set('#9c8e49')
        material.emissiveMap=material.map
        material.emissiveIntensity=1.1
        node.material=material
      }
      if(node.material.name==='cherry_blossom_0'){
        const material=node.material.clone()
        material.color.set('#ffdc36')
        material.emissive.set('#b76521')
        material.emissiveMap=material.map
        material.emissiveIntensity=.35
        node.material=material
      }
      if(garland==='off' && ['bulb','light_wire'].includes(node.material.name))node.visible=false
      if (node.material.name==='bulb') {
        const material=node.material.clone()
        material.emissive.set('#ffbf59')
        material.emissiveIntensity=3.6
        node.material=material
      }
    })
    const glow=addBulbGlow(root,garland)
    if(glow) root.add(glow)
    const width=theme==='tet' ? scale*.70 : scale
    root.scale.set(width,scale,width)
    root.position.set(-center.x*width,-bounds.min.y*scale,-center.z*width)
    return root
  },[fir,garland,theme])
  const anchors=useMemo(()=>branchAnchors(model),[model])
  const box=useMemo(()=>{
    const root=gift.scene.clone(true)
    if (style === 0) return root
    const tint=new Map<MeshStandardMaterial,MeshStandardMaterial>()
    root.traverse(node=>{
      if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial) || node.material.name!=='Crimson velvet') return
      if (!tint.has(node.material)) {
        const material=node.material.clone()
        material.color.set(skins[style]?.color ?? skins[0].color)
        tint.set(node.material,material)
      }
      node.material=tint.get(node.material)!
    })
    return root
  },[gift,style])
  const pile=useMemo(()=>createGiftPile(gift.scene),[gift])
  useEffect(()=>()=>{pile.traverse(node=>{if(node instanceof Mesh)node.geometry.dispose()})},[pile])
  const lid=box.getObjectByName('GiftLid')
  const lidHeight=useMemo(()=>lid?.position.y ?? 0,[lid])
  const bow=useMemo(()=>lid?.children.filter(node=>/^(Satinbowloop|Trailingbowribbon|Bowknot)/i.test(node.name.replace(/[\s_.-]/g,''))) ?? [],[lid])
  const bowStart=useMemo(()=>bow.map(node=>node.position.clone()),[bow])
  const flying=useRef<Group>(null)
  const tree=useRef<Group>(null)
  const clock=useRef({phase:-1,sent:-1,at:0,launch:-Infinity})
  const {invalidate,viewport}=useThree()
  useEffect(()=>{ready(anchors.length)},[ready,anchors])
  useEffect(()=>{invalidate()},[phase,sent,invalidate])
  useFrame(({clock:timer},delta)=>{
    const t=timer.elapsedTime
    const state=clock.current
    if(state.phase!==phase){state.phase=phase;state.at=t}
    if(state.sent!==sent){state.sent=sent;if(sent)state.launch=t}
    const dt=t-state.at
    const sending=MathUtils.smoothstep(t-state.launch,0,1.35)
    const approaching=MathUtils.smoothstep(dt,0,2.75)
    const opening=MathUtils.smoothstep(dt,.38,2.4)
    const object=flying.current!
    const cinematic=phase>=4
    object.visible=cinematic || (!still && sent>0 && landing!==null)
    if(cinematic){
      const travel=phase===4 ? approaching : 1
      object.position.set(0,MathUtils.lerp(1.22,2.12,travel),MathUtils.lerp(.8,3,travel))
      object.scale.setScalar(MathUtils.lerp(.26,.78,travel))
      object.rotation.y=MathUtils.lerp(.48,-.24,travel)
    }else{
      const anchor=landing===null ? undefined : anchors[landing]
      const target=anchor?.clone().applyEuler(tree.current!.rotation)
      object.position.set(MathUtils.lerp(-1.35,target?.x ?? .73,sending),
        MathUtils.lerp(.15,target?.y ?? 2.15,sending)+Math.sin(sending*Math.PI)*.8,
        MathUtils.lerp(3,target?.z ?? .82,sending))
      object.scale.setScalar(MathUtils.lerp(.47,.076,sending))
      object.rotation.y=sending*Math.PI*1.4
    }
    const loosen=phase===5 ? MathUtils.smoothstep(dt,0,1.4) : 0
    bow.forEach((node,index)=>{
      node.position.copy(bowStart[index])
      node.position.x+=(index%2 ? -.18 : .18)*loosen
      node.rotation.z=loosen*(index%2 ? -.5 : .5)
    })
    if(lid){
      lid.position.y=lidHeight+(phase===5 ? opening*.90 : 0)
      lid.rotation.z=phase===5 ? opening*.26 : 0
    }
    if(!still){
      const scale=phase===3 ? 1.045 : 1
      tree.current!.scale.setScalar(MathUtils.damp(tree.current!.scale.x,scale,2,delta))
      tree.current!.rotation.y=Math.sin(t*.23)*.095
    }
  })
  return <group position={[viewport.width*(low?0:.036),-.02,0]} scale={treeScale}>
    <group ref={tree}>
      <primitive object={model}/>
      {theme==='tet' && <BlossomLights points={anchors} garland={garland}/>}
      <AttachedGifts source={gift.scene} gifts={gifts} anchors={anchors} landing={landing}/>
    </group>
    <primitive object={pile}/>
    <pointLight position={[-.4,2.2,2.1]} intensity={phase===3 ? 14 : 5} distance={5} color="#ffc276"/>
    <group ref={flying} visible={false} userData={{style}}>
      <primitive object={box}/>
      {phase===5 && <pointLight position={[0,.8,.4]} color="#ffb94d" intensity={1.5} distance={2}/>}
    </group>
  </group>
}

export default function ChristmasScene(props:SceneProps) {
  const low=matchMedia('(max-width: 750px), (pointer: coarse)').matches
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  return <Canvas
    camera={{position:[0,2.57,9.65],fov:36}}
    dpr={low ? [1,1.2] : [1,1.6]}
    frameloop={still || props.paused ? 'demand' : 'always'}
    onCreated={({camera})=>camera.lookAt(0,2.52,0)}
    gl={{alpha:true,antialias:!low,powerPreference:'low-power'}}
  >
    <hemisphereLight color="#dfecb9" groundColor="#13342b" intensity={2.25}/>
    <directionalLight position={[2,5,4]} color="#ffd59c" intensity={3.5}/>
    <directionalLight position={[-3,4,-4]} color="#a9e9dc" intensity={2}/>
    <World {...props} low={low} still={still}/>
  </Canvas>
}
