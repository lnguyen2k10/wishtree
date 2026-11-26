export async function downloadKeepsake(title:string,wish:string,tet:boolean) {
  const background=new Image()
  background.src=tet?'/media/tet.webp':'/media/reveal.webp'
  await background.decode()
  const canvas=document.createElement('canvas')
  canvas.width=900
  canvas.height=1125
  const ctx=canvas.getContext('2d')
  if(!ctx)throw new Error()
  const scale=Math.max(canvas.width/background.width,canvas.height/background.height)
  const width=background.width*scale
  const height=background.height*scale
  ctx.drawImage(background,(canvas.width-width)/2,(canvas.height-height)/2,width,height)
  const shade=ctx.createLinearGradient(0,500,0,1125)
  shade.addColorStop(0,'transparent')
  shade.addColorStop(.6,'#07110ded')
  shade.addColorStop(1,'#07110d')
  ctx.fillStyle=shade
  ctx.fillRect(0,0,900,1125)
  ctx.textAlign='center'
  ctx.fillStyle='#ffe3a1'
  ctx.font='54px Georgia'
  ctx.fillText(title,450,860,780)
  ctx.fillStyle='#fff3db'
  ctx.font='31px Georgia'
  if(wish){
    // Wrap by words. Long single tokens stay within the permitted width.
    const lines:string[]=[]
    let line=''
    for(const word of wish.split(/\s+/)){
      if(ctx.measureText(line+' '+word).width>760 && line){lines.push(line);line=word}
      else line=line?line+' '+word:word
    }
    if(line)lines.push(line)
    lines.slice(0,5).forEach((text,index)=>ctx.fillText(text,450,912+index*36,760))
  }
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',.9))
  if(!blob)throw new Error()
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url
  link.download='wishtree.jpg'
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),5000)
}
