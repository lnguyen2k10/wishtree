import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BufferGeometry, Color, Group, InstancedMesh, Material, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type SceneGift = {s:number;v:number}
const SLOT_COUNT = 1000
const palette=['#dc4253','#edaa44','#38856b','#354e84','#e8ded0','#ac526b'].map(value=>new Color(value))

export function branchAnchors(model:Group) {
  const bands=18, sectors=24
  const buckets=Array.from({length:bands*sectors},()=>new Map<string,Vector3>())
  const vertex=new Vector3()
  model.updateMatrixWorld(true)
  model.traverse(node=>{
    if(!(node instanceof Mesh) || Array.isArray(node.material) ||
       !/needles|branch|blossom|twig/.test(node.material.name))return
    const positions=node.geometry.getAttribute('position')
    for(let index=0;index<positions.count;index++){
      vertex.fromBufferAttribute(positions,index).applyMatrix4(node.matrixWorld)
      if(vertex.y<.85 || vertex.y>4.8 || Math.hypot(vertex.x,vertex.z)<.22)continue
      const sector=Math.floor((Math.atan2(vertex.x,vertex.z)+Math.PI)/(2*Math.PI)*sectors)%sectors
      const band=Math.min(bands-1,Math.floor((vertex.y-.85)/3.95*bands))
      const key=[vertex.x,vertex.y,vertex.z].map(value=>Math.round(value*22)).join(',')
      const bucket=buckets[band*sectors+sector]
      if(!bucket.has(key))bucket.set(key,vertex.clone())
    }
  })
  const groups=buckets.map(bucket=>[...bucket.values()].sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z)))
    .filter(bucket=>bucket.length)
    .sort((a,b)=>{
      const score=(point:Vector3)=>Math.abs(point.y-2.8)*.55+Math.abs(Math.atan2(point.x,point.z))
      return score(a[a.length-1])-score(b[b.length-1])
    })
  const points:Vector3[]=[]
  while(points.length<SLOT_COUNT && groups.some(group=>group.length)){
    for(const group of groups){
      const point=group.pop()
      if(point){
        const shift=new Vector3(point.x,0,point.z).normalize().multiplyScalar(.075)
        points.push(point.add(shift))
      }
      if(points.length===SLOT_COUNT)break
    }
  }
  return points
}

export function compactGift(source:Group) {
  const byMaterial=new Map<Material,BufferGeometry[]>()
  source.updateMatrixWorld(true)
  source.traverse(node=>{
    if(!(node instanceof Mesh) || Array.isArray(node.material) ||
       !/^(Base|Frontandback|Sidewalls|Lidcrown|Goldcrossribbon|Goldlongribbon|Verticalfrontribbon|Verticalsideribbon|Bowknot)/i
        .test(node.name.replace(/[\s_.-]/g,'')))return
    const part=node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone()
    for(const key of Object.keys(part.attributes)){
      if(key!=='position' && key!=='normal')part.deleteAttribute(key)
    }
    part.applyMatrix4(node.matrixWorld)
    const list=byMaterial.get(node.material) ?? []
    list.push(part)
    byMaterial.set(node.material,list)
  })
  return [...byMaterial].flatMap(([material,parts])=>{
    const geometry=mergeGeometries(parts)
    parts.forEach(part=>part.dispose())
    const tint=material.name==='Crimson velvet'
    const copy=material.clone()
    if(tint && copy instanceof MeshStandardMaterial)copy.color.set('#ffffff')
    return geometry?[{geometry,material:copy,tint}]:[]
  })
}

function Instances({geometry,material,tint,gifts,anchors}:{geometry:BufferGeometry;material:Material;
  tint:boolean;gifts:SceneGift[];anchors:Vector3[]}) {
  const instance=useRef<InstancedMesh>(null)
  useLayoutEffect(()=>{
    const mesh=instance.current!
    const transform=new Object3D()
    gifts.forEach((gift,index)=>{
      const anchor=anchors[gift.s]
      transform.position.copy(anchor)
      transform.rotation.set(0,Math.atan2(anchor.x,anchor.z),0)
      transform.scale.setScalar(gifts.length>400?.045:gifts.length>120?.055:.076)
      transform.updateMatrix()
      mesh.setMatrixAt(index,transform.matrix)
      if(tint)mesh.setColorAt(index,palette[gift.v] ?? palette[0])
    })
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    mesh.computeBoundingSphere()
  },[anchors,gifts,tint])
  return <instancedMesh ref={instance} args={[geometry,material,gifts.length]} dispose={null}/>
}

export function AttachedGifts({source,gifts,anchors,landing}:{source:Group;gifts:SceneGift[];
  anchors:Vector3[];landing:number|null}) {
  const parts=useMemo(()=>compactGift(source),[source])
  const visible=useMemo(()=>gifts.filter(gift=>gift.s!==landing && anchors[gift.s]),[gifts,landing,anchors])
  useEffect(()=>()=>parts.forEach(part=>{part.geometry.dispose();part.material.dispose()}),[parts])
  return visible.length ? <group>
    {parts.map(part=><Instances key={part.material.uuid+':'+visible.length} {...part} gifts={visible} anchors={anchors}/>)}
  </group> : null
}
