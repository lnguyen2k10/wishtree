import { skins } from './wonderland/contract'
import type { Backdrop, Garland, Music, Theme } from './tree-settings'

export const seasons={
  christmas:{name:'Giáng sinh',tree:'/media/layer-pine.webp',anchors:'/media/pine-anchors.json',outdoor:'/media/forest-clearing.webp',wish:'Chúc bạn một mùa Giáng sinh ấm áp và bình an!'},
  tet:{name:'Tết Nguyên đán',tree:'/media/layer-mai.webp',anchors:'/media/mai-anchors.json',outdoor:'/media/tet-clearing.webp',wish:'Chúc bạn năm mới bình an, vạn sự như ý!'},
} satisfies Record<Theme,{name:string;tree:string;anchors:string;outdoor:string;wish:string}>

export const backdrops={
  outdoor:{name:'Ngoài trời',thumbnail:'/media/forest-clearing.webp'},
  lodge:{name:'Nhà gỗ',thumbnail:'/media/lodge.webp'},
  studio:{name:'Sân khấu',thumbnail:null},
} satisfies Record<Backdrop,{name:string;thumbnail:string|null}>

export const garlands={
  gold:{name:'Ánh vàng',color:'#ffce65'},
  rainbow:{name:'Nhiều màu',color:'#ff89b9'},
  off:{name:'Tắt đèn',color:'transparent'},
} satisfies Record<Garland,{name:string;color:string}>

export const tracks={gentle:'Êm dịu',celebration:'Rộn ràng',off:'Tắt nhạc'} satisfies Record<Music,string>

export const wraps=[
  {name:'Nhung đỏ',color:'#d56d82'},
  {name:'Vàng ánh kim',color:'#f0c47c'},
  {name:'Xanh thông',color:'#8fbd9e'},
  ...skins.slice(3),
]

export const sampleWishes=[
  'Chúc bạn một mùa Giáng sinh an lành và ấm áp!',
  'Mong những điều bạn đang ấp ủ sẽ sớm thành hiện thực.',
]
