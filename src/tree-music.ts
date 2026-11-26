import type { Theme, Music } from './tree-settings'

export function startTreeMusic(theme:Theme,music:Music) {
  if(music==='off')return ()=>{}
  const context=new AudioContext()
  void context.resume().catch(()=>{})
  const notes=theme==='tet'
    ? [392,440,523.25,587.33,659.25,587.33,523.25,440]
    : [261.63,329.63,392,523.25,440,392,329.63,293.66]
  const pace=music==='celebration' ? .33 : .62
  const play=()=>{
    const start=context.currentTime+.06
    notes.forEach((frequency,index)=>{
      const note=context.createOscillator()
      const gain=context.createGain()
      const at=start+index*pace
      note.type=index%2 ? 'sine' : 'triangle'
      note.frequency.value=frequency
      gain.gain.setValueAtTime(.0001,at)
      gain.gain.exponentialRampToValueAtTime(.025,at+.05)
      gain.gain.exponentialRampToValueAtTime(.0001,at+pace*.92)
      note.connect(gain).connect(context.destination)
      note.start(at)
      note.stop(at+pace)
    })
  }
  play()
  const interval=window.setInterval(play,notes.length*pace*1000+720)
  return ()=>{
    window.clearInterval(interval)
    void context.close().catch(()=>{})
  }
}
