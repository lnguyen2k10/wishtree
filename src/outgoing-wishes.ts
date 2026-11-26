type OutgoingWish={slug:string;id:string;guestKey:string}
const storage='wishtree-outgoing'

function outgoing():OutgoingWish[]{
  try{
    const saved=JSON.parse(localStorage.getItem(storage) ?? '[]')
    return Array.isArray(saved)?saved:[]
  }catch{return []}
}

export function rememberSent(wish:OutgoingWish){
  const saved=outgoing()
  if(saved.some(item=>item.id===wish.id))return
  try{localStorage.setItem(storage,JSON.stringify([...saved,wish]))}catch{}
}

export async function linkOutgoingWishes(){
  const processed=new Set<string>()
  for(const wish of outgoing()){
    try{
      const response=await fetch('/api/trees/'+wish.slug+'/gifts/'+wish.id+'/link-sender',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({guestKey:wish.guestKey})
      })
      if(response.ok || response.status===404)processed.add(wish.id)
    }catch{}
  }
  try{localStorage.setItem(storage,JSON.stringify(outgoing().filter(wish=>!processed.has(wish.id))))}catch{}
}
