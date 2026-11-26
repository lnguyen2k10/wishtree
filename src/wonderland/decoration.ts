import type { Decoration } from '../tree-settings'
import { backdrops, garlands, seasons, tracks } from '../scene-catalog'

import { treeSizes, type TreeSize } from '../tree-media'
export { prepareBackground, treeSizes } from '../tree-media'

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
