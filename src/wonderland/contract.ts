export const skins = [
  {name:'Ruby',detail:'Nhung đỏ · ruy băng champagne',color:'#8c1532',ribbon:'#e9bb67',roughness:.62,metalness:.08,shape:[1,1,1]},
  {name:'Royal Gold',detail:'Kim loại vàng · satin ngà',color:'#c98926',ribbon:'#fff0b5',roughness:.28,metalness:.65,shape:[1.03,.94,1]},
  {name:'Emerald',detail:'Nhung lục · satin vàng',color:'#164e39',ribbon:'#e6c573',roughness:.56,metalness:.08,shape:[.89,1.15,.89]},
  {name:'Midnight',detail:'Giấy xanh đêm · ánh bạc',color:'#172950',ribbon:'#bed3e5',roughness:.39,metalness:.17,shape:[1.08,.88,1]},
  {name:'Pearl',detail:'Giấy ngọc trai · vàng nhạt',color:'#e8ded0',ribbon:'#dbc78f',roughness:.34,metalness:.23,shape:[1.06,.83,.93]},
  {name:'Rose',detail:'Satin hồng · vàng hồng',color:'#ac526b',ribbon:'#f1ad8c',roughness:.44,metalness:.20,shape:[.93,1.05,1]},
] as const

export type SceneParcel={id:string;slot:number;skin:number}
export type Parcel=SceneParcel & {sender:string;wish:string;opened:boolean}
export type Motion={kind:'intro'|'send'|'ceremony'|'open';at:number;length:number;parcel?:SceneParcel}
export const durations={intro:2.5,send:2.5,ceremony:16,open:6}
const key='wishtree-wonderland-review-v2'
export type Ledger={parcels:Parcel[];ceremonySeen:boolean}
export function loadLedger():Ledger {
  try{
    const value=JSON.parse(localStorage.getItem(key) ?? 'null')
    if(value && Array.isArray(value.parcels) && typeof value.ceremonySeen==='boolean'){
      const parcels=value.parcels.filter((p:Parcel)=>typeof p.id==='string' && Number.isInteger(p.slot) &&
        p.slot>=0 && p.slot<1000 && !!skins[p.skin] && typeof p.wish==='string' && typeof p.sender==='string' &&
        typeof p.opened==='boolean')
      return {parcels,ceremonySeen:value.ceremonySeen}
    }
  }catch{}
  return {parcels:[],ceremonySeen:false}
}
export function writeLedger(value:Ledger){localStorage.setItem(key,JSON.stringify(value))}
