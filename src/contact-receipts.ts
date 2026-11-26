type Receipt={id:string;guestKey:string}

export function contactReceipts(slug:string):Receipt[] {
  try{
    const data=JSON.parse(localStorage.getItem('wishtree-consent:'+slug) ?? '[]')
    return Array.isArray(data)?data:[]
  }catch{return []}
}

export function keepContactReceipt(slug:string,receipt:Receipt){
  const items=contactReceipts(slug)
  if(items.some(item=>item.id===receipt.id))return
  try{localStorage.setItem('wishtree-consent:'+slug,JSON.stringify([...items,receipt]))}catch{}
}

export async function withdrawContacts(slug:string) {
  const canceled=new Set<string>()
  for(const item of contactReceipts(slug)){
    try{
      const response=await fetch('/api/campaigns/'+slug+'/contacts/revoke',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item)
      })
      if(response.ok)canceled.add(item.id)
    }catch{}
  }
  const remaining=contactReceipts(slug).filter(item=>!canceled.has(item.id))
  try{localStorage.setItem('wishtree-consent:'+slug,JSON.stringify(remaining))}catch{}
  return remaining.length
}
