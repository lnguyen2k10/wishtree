import QRCode from 'qrcode'

export function createQrPdf(url:string):Blob {
  const matrix=QRCode.create(url,{errorCorrectionLevel:'M'}).modules
  const pageSize=360
  const cell=Math.floor(pageSize/(matrix.size+8))
  const margin=Math.floor((pageSize-matrix.size*cell)/2)
  const marks:string[]=[]
  for(let row=0;row<matrix.size;row++){
    for(let column=0;column<matrix.size;column++){
      if(matrix.get(row,column)){
        marks.push([margin+column*cell,pageSize-margin-(row+1)*cell,cell,cell].join(' ')+' re')
      }
    }
  }
  const contents=['0 g',...marks,'f',''].join('\n')
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 360] /Contents 4 0 R >>',
    '<< /Length '+contents.length+' >>\nstream\n'+contents+'endstream',
  ]
  let pdf='%PDF-1.4\n'
  const offsets=objects.map((object,index)=>{
    const offset=pdf.length
    pdf+=(index+1)+' 0 obj\n'+object+'\nendobj\n'
    return offset
  })
  const xref=pdf.length
  pdf+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'
  pdf+=offsets.map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')
  pdf+='trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'
  return new Blob([pdf],{type:'application/pdf'})
}
