import { Canvas, useFrame, useLoader } from '@react-three/fiber'
import { Suspense, useMemo, useRef } from 'react'
import { Group, MathUtils } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

function Model({reducedMotion}:{reducedMotion:boolean}) {
  const source = useLoader(GLTFLoader,'/media/gift.glb')
  const gift = useMemo(()=>source.scene.clone(true),[source])
  const group = useRef<Group>(null)
  const lid = gift.getObjectByName('GiftLid')
  const start = useRef<number | null>(null)
  const lidHeight = useMemo(()=>lid?.position.y ?? 0,[lid])
  useFrame((frame,delta)=>{
    if (reducedMotion || !lid || !group.current) return
    start.current ??= frame.clock.elapsedTime
    const progress = MathUtils.smoothstep(frame.clock.elapsedTime-start.current,.2,1.35)
    lid.position.y = lidHeight + progress*.78
    lid.rotation.z = progress*.11
    lid.rotation.x = progress*-.13
    group.current.rotation.y = MathUtils.damp(group.current.rotation.y,frame.pointer.x*.45,4,delta)
  })
  if (reducedMotion && lid) lid.position.y=lidHeight+.78
  return <group ref={group} position={[0,-.75,0]}>
    <primitive object={gift}/>
    <pointLight position={[0,.9,0]} distance={3} intensity={3} color="#ffc767"/>
  </group>
}

export default function GiftModel({fallback}:{fallback:React.ReactNode}) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  return <div className="gift-3d" aria-label="Mô hình 3D hộp quà">
    <Suspense fallback={fallback}>
      <Canvas camera={{position:[2.45,2.05,4.2],fov:36}} dpr={[1,1.5]}
        gl={{antialias:true,powerPreference:'low-power'}} fallback={fallback}
        frameloop={reducedMotion?'demand':'always'} aria-label="Hộp quà 3D">
        <ambientLight intensity={.85} color="#e5c6a2"/>
        <directionalLight position={[-2,4,1]} color="#ffdfa3" intensity={2.5}/>
        <directionalLight position={[2,1,-3]} color="#fa9c4d" intensity={1.7}/>
        <Model reducedMotion={reducedMotion}/>
      </Canvas>
    </Suspense>
  </div>
}
