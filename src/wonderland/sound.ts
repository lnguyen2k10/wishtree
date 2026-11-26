import type { Motion } from './contract'

export function playCues(audio:AudioContext,kind:Motion['kind'],volume:number,offset=0){
  const cue=audio.createGain()
  cue.gain.value=volume
  cue.connect(audio.destination)
  const cues=kind==='ceremony' ? [[0,176],[1,196],[2,262],[3,349],[5,523],[6,659],[9,880],[9.18,659],[10.4,1046],[11,523],[13,880],[15,659]]
    :kind==='open' ? [[0,262],[1.2,387],[2.5,784],[2.58,1046],[2.72,1318],[4,659],[4.16,880]]
    :[[0,394],[.6,523],[1.05,659],[1.8,1046]]
  for(const [time,frequency] of cues){
    if(time<offset)continue
    const at=audio.currentTime+time-offset+.025
    const osc=audio.createOscillator()
    const gain=audio.createGain()
    osc.type='sine'
    osc.frequency.value=frequency
    gain.gain.setValueAtTime(.0001,at)
    gain.gain.exponentialRampToValueAtTime(.16,at+.035)
    gain.gain.exponentialRampToValueAtTime(.0001,at+.66)
    osc.connect(gain).connect(cue)
    osc.start(at);osc.stop(at+.68)
  }
  return cue
}
