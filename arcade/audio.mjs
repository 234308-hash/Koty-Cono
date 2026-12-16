const lead = [72,0,76,79,0,76,74,0, 69,0,72,76,0,74,72,0, 67,0,71,74,0,71,69,0, 65,0,69,72,74,72,67,0];
const bass = [48,45,43,41];
const cues = { catch:[76,81], gold:[76,81,88], hit:[48,42], block:[62,76], power:[67,72,79], countdown:[69], start:[81,88], victory:[72,76,79,84,88], defeat:[65,62,57] };
export function makeAudio(preferences) {
  let context, music, bar=0;
  function unlock() {
    if (!globalThis.AudioContext) return;
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(()=>{});
  }
  function tone(note,start,length,volume,type) {
    if (!context || context.state !== 'running') return;
    const oscillator=context.createOscillator(),gain=context.createGain();
    oscillator.type=type;
    oscillator.frequency.value=440*2**((note-69)/12);
    gain.gain.setValueAtTime(.001,start);
    gain.gain.exponentialRampToValueAtTime(volume,start+.008);
    gain.gain.exponentialRampToValueAtTime(.001,start+length);
    oscillator.connect(gain);gain.connect(context.destination);oscillator.start(start);oscillator.stop(start+length+.01);
    oscillator.onended=()=>{ oscillator.disconnect();gain.disconnect(); };
  }
  function effect(name) {
    if (!preferences.sound || !context) return;
    cues[name]?.forEach((note,index)=>tone(note,context.currentTime+index*.078,.105,.065,'square'));
  }
  function stop() { clearInterval(music);music=undefined; }
  function play() {
    stop();
    if (!preferences.music || !context) return;
    bar=0;
    music=setInterval(()=>{
      const note=lead[bar%lead.length], time=context.currentTime+.01;
      if (note) tone(note,time,.13,.033,'triangle');
      if (bar%4===0) tone(bass[Math.floor(bar/8)%bass.length],time,.21,.027,'square');
      bar++;
    },146);
  }
  return { unlock,effect,play,stop };
}
