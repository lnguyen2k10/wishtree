export const treeSizes={small:{label:'Nhỏ',scale:.78},medium:{label:'Vừa',scale:1},large:{label:'Lớn',scale:1.08}} as const
export type TreeSize=keyof typeof treeSizes
const photoLimit=1_200_000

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
