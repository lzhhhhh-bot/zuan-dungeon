'use strict';
// Signaling uses the room channel. Microphone samples stay on dedicated audio-only
// WebRTC connections; no recorder, video capture, or MQTT media transport.
const Voice=(()=>{
  const capable=!!(window.isSecureContext&&window.RTCPeerConnection&&
    RTCPeerConnection.prototype.addTransceiver);
  const links=new Map();
  let roster=new Map(),self=null,track=null,requesting=false,generation=0,listen=true;
  let ui,notify,lastWarning=0;
  const active=p=>p&&p.online&&p.voice;
  const needed=p=>active(self)&&active(p)&&p.id!==self.id&&(self.mic||p.mic);
  const current=l=>links.get(l.id)===l;
  function warn(text){
    if(Date.now()-lastWarning>4000){lastWarning=Date.now();notify(text)}
  }
  function draw(){ui(!!self,!!track,requesting)}
  function play(l){
    if(!l.audio.srcObject||!listen||!roster.get(l.id)?.mic)return;
    l.audio.play().catch(err=>{
      if(current(l)&&err.name==='NotAllowedError')warn('轻点一下页面即可收听地牢语音');
    });
  }
  function output(l){
    l.audio.muted=!listen||!roster.get(l.id)?.mic;
    if(!l.audio.muted&&l.audio.paused)play(l);
  }
  function dispose(l){
    if(!current(l))return;
    links.delete(l.id);
    clearTimeout(l.watch);
    clearTimeout(l.flush);
    l.pc.close();l.audio.pause();l.audio.srcObject=null;l.audio.remove();
  }
  function emit(l,kind,data){
    if(!current(l))return;
    Room.send({type:'rtc',to:l.id,session:l.session,signal:JSON.stringify({key:l.key,kind,data})});
  }
  // Most candidates arrive together. Include those in the SDP instead of
  // flooding a relayed game connection with individual ICE messages.
  async function describe(l,description){
    await l.pc.setLocalDescription(description);
    if(l.pc.iceGatheringState!=='complete')await new Promise(resolve=>setTimeout(resolve,280));
    if(!current(l))return;
    l.sent=true;
    emit(l,description.type,l.pc.localDescription.sdp);
  }
  function candidate(l,c){
    if(!current(l)||!l.sent||!c)return;
    l.outbox.push(c.toJSON());
    if(!l.flush)l.flush=setTimeout(()=>{
      l.flush=null;
      emit(l,'ice',l.outbox.splice(0));
    },450);
  }
  function failed(l){
    if(!current(l))return;
    clearTimeout(l.watch);
    if(l.retried){
      warn('部分语音连接失败，可闭麦后重新开麦，探索不受影响');
      return;
    }
    if(self.id<l.id){
      const p=roster.get(l.id);
      dispose(l);
      if(needed(p))offer(p,true);
    }else{
      l.retried=true;
      emit(l,'retry');
    }
  }
  function enqueue(l,fn){
    l.queue=l.queue.then(async()=>{if(current(l))await fn()}).catch(()=>failed(l));
  }
  function attach(l){
    const next=self?.mic?track:null;
    if(l.sender&&l.sender.track!==next)return l.sender.replaceTrack(next);
  }
  function open(p,key,retried){
    const pc=new RTCPeerConnection({iceServers:window.peerjs?.util?.defaultConfig?.iceServers||[]});
    const audio=document.createElement('audio');
    audio.autoplay=true;audio.hidden=true;audio.setAttribute('playsinline','');
    document.body.appendChild(audio);
    const l={id:p.id,session:p.voice,key,pc,audio,retried,queue:Promise.resolve(),ice:[],outbox:[]};
    links.set(p.id,l);
    pc.onicecandidate=e=>candidate(l,e.candidate);
    pc.ontrack=e=>{
      if(!current(l)||e.track.kind!=='audio')return;
      audio.srcObject=new MediaStream([e.track]);output(l);
      e.track.onunmute=()=>{if(current(l))output(l)};
    };
    pc.onconnectionstatechange=()=>{
      if(!current(l))return;
      if(pc.connectionState==='connected')clearTimeout(l.watch);
      if(pc.connectionState==='failed')failed(l);
    };
    l.watch=setTimeout(()=>{if(pc.connectionState!=='connected')failed(l)},14000);
    return l;
  }
  // A stable ordering gives each pair exactly one offerer, even for simultaneous unmute.
  function offer(p,retried=false){
    const key=crypto.getRandomValues(new Uint32Array(2)).join('-');
    const l=open(p,key,retried);
    enqueue(l,async()=>{
      const transceiver=l.pc.addTransceiver('audio',{direction:'sendrecv'});
      l.sender=transceiver.sender;
      await attach(l);
      await describe(l,await l.pc.createOffer());
    });
  }
  async function remote(l,type,sdp){
    await l.pc.setRemoteDescription({type,sdp});
    for(const c of l.ice)await l.pc.addIceCandidate(c);
    l.ice=[];
  }
  function signal(packet){
    const p=roster.get(packet.from);
    if(!needed(p)||packet.session!==p.voice)return;
    try{
      const {kind,key,data}=JSON.parse(packet.signal);
      if(typeof key!=='string'||key.length>32)return;
      let l=links.get(p.id);
      if(kind==='offer'&&p.id<self.id&&typeof data==='string'){
        if(l?.key===key)return;
        if(l)dispose(l);
        l=open(p,key,false);
        enqueue(l,async()=>{
          await remote(l,'offer',data);
          const transceiver=l.pc.getTransceivers().find(t=>t.receiver.track.kind==='audio');
          transceiver.direction='sendrecv';l.sender=transceiver.sender;
          await attach(l);
          await describe(l,await l.pc.createAnswer());
        });
        return;
      }
      if(!l||key!==l.key)return;
      if(kind==='answer'&&self.id<p.id&&typeof data==='string'){
        enqueue(l,()=>remote(l,'answer',data));
      }else if(kind==='ice'&&Array.isArray(data)&&data.length<=64){
        enqueue(l,async()=>{
          for(const candidate of data){
            if(typeof candidate?.candidate!=='string')continue;
            if(l.pc.remoteDescription)await l.pc.addIceCandidate(candidate);
            else if(l.ice.length<64)l.ice.push(candidate);
          }
        });
      }else if(kind==='retry'&&self.id<p.id)failed(l);
    }catch{warn('语音暂时不可用，请重新开麦')}
  }
  function sync(game,id){
    self=game.players.find(p=>p.id===id);
    roster=new Map(game.players.map(p=>[p.id,p]));
    for(const l of links.values()){
      const p=roster.get(l.id);
      if(!needed(p)||p.voice!==l.session)dispose(l);
      else{
        output(l);
        if(l.sender&&l.sender.track!==(self.mic?track:null))enqueue(l,()=>attach(l));
      }
    }
    for(const p of roster.values()){
      if(needed(p)&&self.id<p.id&&!links.has(p.id)){
        try{offer(p)}catch{warn('当前浏览器无法连接语音')}
      }
    }
    draw();
  }
  function mute(announce){
    generation++;requesting=false;
    const old=track;track=null;
    if(old){
      old.onended=null;old.enabled=false;old.stop();
      for(const l of links.values())if(l.sender)enqueue(l,()=>attach(l));
    }
    if(announce&&self&&(old||self.mic))Room.send({type:'mic',on:false});
    draw();
  }
  function stop(){
    self=null;roster.clear();
    for(const l of links.values())dispose(l);
    mute(false);
  }
  async function toggle(){
    if(!self)return;
    if(track||requesting){mute(true);return}
    if(!capable||!navigator.mediaDevices?.getUserMedia)return notify('请用支持麦克风的浏览器打开 HTTPS 游戏链接');
    if(!self.voice)return notify('请房主和好友刷新到新版后重新开桌');
    const ticket=++generation;
    requesting=true;draw();
    try{
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false
      });
      if(ticket!==generation||!self||document.hidden){
        stream.getTracks().forEach(t=>t.stop());return;
      }
      track=stream.getAudioTracks()[0];
      if(!track||track.readyState==='ended')throw Error('no microphone');
      track.onended=()=>{mute(true);notify('麦克风已断开，已闭麦')};
      Room.send({type:'mic',on:true});
    }catch(err){
      if(ticket!==generation)return;
      mute(true);
      notify(err.name==='NotAllowedError'?'未获麦克风权限，请在浏览器的网站设置中允许':'无法使用麦克风，请检查设备和权限');
    }finally{
      if(ticket===generation){requesting=false;draw()}
    }
  }
  function init(render,note,sound){
    ui=render;notify=note;listen=sound;
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&(track||requesting))mute(true)});
    window.addEventListener('pagehide',()=>{if(track||requesting)mute(true)});
    document.addEventListener('click',()=>{for(const l of links.values())if(l.audio.paused)play(l)});
  }
  function setSound(on){listen=on;for(const l of links.values())output(l)}
  return {capable,init,sync,signal,stop,toggle,setSound};
})();
