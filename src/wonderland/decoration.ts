import type { Decoration } from '../tree-settings'
import { backdrops, garlands, seasons, tracks } from '../scene-catalog'

export const treeSizes={small:{label:'Nhỏ',scale:.78},medium:{label:'Vừa',scale:1},large:{label:'Lớn',scale:1.08}} as const
export type TreeSize=keyof typeof treeSizes
export type ReviewDecoration = Decoration & { title: string; size:TreeSize; photo?:string }
const photoLimit=1_200_000
const key = 'wishtree-wonderland-decoration'
const initial: ReviewDecoration = {
  title: 'Wonderland', theme: 'christmas', backdrop: 'outdoor', garland: 'gold', music: 'gentle', size:'medium',
}

export function readDecoration(): ReviewDecoration {
  const url = new URL(location.href)
  let value: Record<string, unknown> = {}
  if (url.searchParams.has('design')) {
    value = Object.fromEntries(url.searchParams.entries())
  } else {
    try { value = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {} } catch {}
  }
  const { title, theme, backdrop, garland, music, size, photo } = value
  return {
    size:typeof size==='string' && Object.hasOwn(treeSizes,size)?size as TreeSize:initial.size,
    photo:!url.searchParams.has('design') && typeof photo==='string' && photo.length<=photoLimit && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo)?photo:undefined,
    title: typeof title === 'string' && title.trim() ? title.trim().slice(0,60) : initial.title,
    theme: typeof theme === 'string' && Object.hasOwn(seasons,theme) ? theme as Decoration['theme'] : initial.theme,
    backdrop: typeof backdrop === 'string' && Object.hasOwn(backdrops,backdrop) ? backdrop as Decoration['backdrop'] : initial.backdrop,
    garland: typeof garland === 'string' && Object.hasOwn(garlands,garland) ? garland as Decoration['garland'] : initial.garland,
    music: typeof music === 'string' && Object.hasOwn(tracks,music) ? music as Decoration['music'] : initial.music,
  }
}

export function saveDecoration(decor: ReviewDecoration) {
  localStorage.setItem(key,JSON.stringify(decor))
  const url = new URL(location.href)
  if(url.searchParams.has('design')){
    for(const key of ['design','title','theme','backdrop','garland','music','size'])url.searchParams.delete(key)
    history.replaceState(null,'',url)
  }
}

export function designLink(decor: ReviewDecoration) {
  const url = new URL(location.href)
  const {photo,...shared}=decor
  for (const [name,value] of Object.entries({design:'1',...shared})) url.searchParams.set(name,value)
  return url.href
}


export async function prepareBackground(file:File):Promise<string>{
  if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>12*1024*1024){
    throw new Error('Chọn ảnh JPG, PNG hoặc WebP tối đa 12 MB.')
  }
  const image=await createImageBitmap(file).catch(()=>{throw new Error('Không đọc được ảnh đã chọn.')})
  try{
    const ratio=Math.min(1,1600/Math.max(image.width,image.height))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(image.width*ratio))
    canvas.height=Math.max(1,Math.round(image.height*ratio))
    const context=canvas.getContext('2d')
    if(!context)throw new Error('Thiết bị chưa xử lý được ảnh nền.')
    context.fillStyle='#132334'
    context.fillRect(0,0,canvas.width,canvas.height)
    context.drawImage(image,0,0,canvas.width,canvas.height)
    const result=canvas.toDataURL('image/jpeg',.78)
    if(result.length>photoLimit)throw new Error('Ảnh có quá nhiều chi tiết. Hãy thử ảnh nhỏ hơn.')
    return result
  }finally{image.close()}
}
