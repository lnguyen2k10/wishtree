export type PreviewGift={id:string;style:number;slot:number;wish:string;sender:string}

const key=(slug:string)=>'wishtree-preview-gifts-v2:'+slug

export function previewGifts(slug:string):PreviewGift[]{
  try {
    const value=JSON.parse(localStorage.getItem(key(slug)) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {return []}
}

export function savePreviewGift(slug:string,gift:PreviewGift){
  try {localStorage.setItem(key(slug),JSON.stringify([...previewGifts(slug),gift]))}catch{}
}
