import { useLayoutEffect, useMemo, useRef } from 'react'
import { InstancedMesh, MeshStandardMaterial, Object3D, type BufferGeometry, type Vector3 } from 'three'
import { skins, type SceneParcel } from './contract'

type BranchProps = {
  anchors: Vector3[]
  parcels: SceneParcel[]
  onOpen: (parcel: SceneParcel) => void
  giftScale: number
}

function GiftInstances({ anchors, parcels, onOpen, giftScale, geometry, material }: BranchProps & {
  geometry: BufferGeometry
  material: MeshStandardMaterial
}) {
  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const instances = mesh.current!
    const transform = new Object3D()
    parcels.forEach((parcel, index) => {
      const anchor = anchors[parcel.slot]
      const [width, height, depth] = skins[parcel.skin].shape
      transform.position.copy(anchor)
      transform.rotation.y = Math.atan2(anchor.x, anchor.z)
      transform.scale.set(width * giftScale, height * giftScale, depth * giftScale)
      transform.updateMatrix()
      instances.setMatrixAt(index, transform.matrix)
    })
    instances.instanceMatrix.needsUpdate = true
    instances.computeBoundingSphere()
  }, [anchors, parcels, giftScale])
  return <instancedMesh ref={mesh} args={[geometry, material, parcels.length]} onClick={event => {
    if (event.instanceId === undefined) return
    event.stopPropagation()
    onOpen(parcels[event.instanceId])
  }}/>
}

export function BranchGifts({ anchors, parcels, onOpen, giftScale, parts }: BranchProps & {
  parts: { geometry: BufferGeometry; material: MeshStandardMaterial; tint: boolean }[]
}) {
  const batches = useMemo(() => skins.map((_, skin) => parcels.filter(parcel => parcel.skin === skin && anchors[parcel.slot])), [anchors, parcels])
  const materials = useMemo(() => skins.map(look => parts.map(part => {
    const material = part.material.clone()
    material.color.set(part.tint ? look.color : look.ribbon)
    material.roughness = part.tint ? look.roughness : .29
    if (part.tint) material.metalness = look.metalness
    return material
  })), [parts])
  useLayoutEffect(() => () => {
    materials.flat().forEach(material => material.dispose())
  }, [materials])
  return <group>{batches.map((batch, skin) => batch.length > 0 && parts.map((part, index) =>
    <GiftInstances key={skin + ':' + index + ':' + batch.length} anchors={anchors} parcels={batch}
      geometry={part.geometry} material={materials[skin][index]} onOpen={onOpen} giftScale={giftScale}/>
  ))}</group>
}
