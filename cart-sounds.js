/* Short, original percussive effects synthesized on demand. */
let cartAudioContext;
function cartSoundEnabled(){
  try{return localStorage.getItem('provision-cart-sounds')!=='off';}catch{return true;}
}
function toggleCartSounds(){
  try{localStorage.setItem('provision-cart-sounds',cartSoundEnabled()?'off':'on');}catch{return;}
  render();
}
function playCartSound(kind){
  if(!cartSoundEnabled())return;
  try{
    const AudioContext=window.AudioContext||window.webkitAudioContext;
    if(!AudioContext)return;
    cartAudioContext??=new AudioContext();
    const context=cartAudioContext;
    const play=()=>{
      if(!cartSoundEnabled())return;
      const start=context.currentTime;
      function tone(frequency,endFrequency,offset,duration,volume,type='sine'){
        const oscillator=context.createOscillator(),gain=context.createGain();
        oscillator.type=type;
        oscillator.frequency.setValueAtTime(frequency,start+offset);
        oscillator.frequency.exponentialRampToValueAtTime(endFrequency,start+offset+duration);
        gain.gain.setValueAtTime(.001,start+offset);
        gain.gain.exponentialRampToValueAtTime(volume,start+offset+.008);
        gain.gain.exponentialRampToValueAtTime(.001,start+offset+duration);
        oscillator.connect(gain);gain.connect(context.destination);
        oscillator.start(start+offset);oscillator.stop(start+offset+duration+.01);
      }
      if(kind==='add'){
        // A soft, quick pop on pickup.
        tone(440,175,0,.13,.075);
        tone(820,330,.007,.075,.025,'triangle');
      }else{
        // A small thud and metallic rattle as the cart is hit.
        tone(145,65,0,.17,.095);
        tone(1250,680,.018,.12,.035,'triangle');
        tone(890,510,.095,.13,.026,'triangle');
        tone(1750,920,.18,.11,.018,'sine');
      }
    };
    if(context.state==='suspended')context.resume().then(play).catch(()=>{});
    else play();
  }catch{}
}
