'use strict';
// Optional, independent paths when WebRTC or the signaling service is unavailable.
const Relay=(()=>{
  const servers=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt'];
  const utf8=new TextEncoder(), decode=new TextDecoder();
  const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const curve={name:'ECDH',namedCurve:'P-256'};
  const aes={name:'AES-GCM',length:256};
  let loading;
  function library(){
    if(!loading)loading=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='mqtt.min.js';
      s.onload=()=>resolve(window.mqtt);s.onerror=()=>{loading=null;reject(Error('relay client unavailable'))};
      document.head.append(s);
    });
    return loading;
  }
  async function lobby(code){
    const raw=await crypto.subtle.importKey('raw',utf8.encode(code),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:utf8.encode('zuan-dungeon/v1'),iterations:180000},raw,384);
    // Neither the public topic nor the rendezvous messages contain the room code.
    const name='za-dungeon1/'+hex(new Uint8Array(bits,0,16));
    const key=await crypto.subtle.importKey('raw',bits.slice(16),aes,false,['encrypt','decrypt']);
    return {name,key};
  }
  async function pair(){
    const k=await crypto.subtle.generateKey(curve,false,['deriveKey']);
    const pub=await crypto.subtle.exportKey('raw',k.publicKey);
    return {pub:Array.from(new Uint8Array(pub)),privateKey:k.privateKey};
  }
  async function secret(local,remote){
    const pub=await crypto.subtle.importKey('raw',new Uint8Array(remote),curve,false,[]);
    return crypto.subtle.deriveKey({name:'ECDH',public:pub},local.privateKey,aes,false,['encrypt','decrypt']);
  }
  async function seal(key,aad,value){
    const iv=random(12);
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(aad)},key,utf8.encode(JSON.stringify(value)));
    const out=new Uint8Array(12+encrypted.byteLength);
    out.set(iv);out.set(new Uint8Array(encrypted),12);return out;
  }
  async function unseal(key,aad,data){
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12),additionalData:utf8.encode(aad)},key,data.subarray(12));
    return JSON.parse(decode.decode(plain));
  }
  // Each peer has its own key, inbox, and ordered stream. Only encrypted frames
  // are published. Retained packets and already processed sequence numbers are ignored.
  function link(sid,host,key,publish,remove){
    const handlers=new Map(),out=host?'d':'u',incoming=host?'u':'d';
    let tx=0,rx=0,queue=Promise.resolve(),prepared=null;
    // pagehide cannot wait for Web Crypto. Stage the next encrypted frame locally.
    function prepare(value){
      const item=prepared={value,n:tx+1};
      seal(key,out+sid,{n:item.n,value}).then(bytes=>{item.bytes=bytes}).catch(()=>{});
    }
    function push(value){
      const data={n:++tx,value};
      queue=queue.then(async()=>publish(out+sid,await seal(key,out+sid,data))).catch(()=>channel.close(false));
      if(prepared&&value&&value.type!=='state'&&value.type!=='leave'&&value.type!=='succession'&&value.type!=='moving')prepare(prepared.value);
      else prepared=null;
    }
    const channel={
      open:true,relay:true,
      prepare,
      flushPrepared(value){
        if(prepared?.value===value&&prepared.n===tx+1&&prepared.bytes){
          tx++;publish(out+sid,prepared.bytes);
        }else push(value);
      },
      on(event,f){handlers.set(event,f)},
      send(value){if(channel.open)push(value)},
      async read(payload){
        const data=await unseal(key,incoming+sid,payload);
        if(!channel.open||!Number.isSafeInteger(data.n)||data.n<=rx)return;
        if(data.n!==rx+1||data.value===null)return channel.close(false);
        rx=data.n;handlers.get('data')?.(data.value);
      },
      close(tell=true){
        if(!channel.open)return;
        if(tell)push(null);
        channel.open=false;remove();handlers.get('close')?.();
      }
    };
    return channel;
  }
  function start(code,host,ready,connected,rejoining=false){
    let ended=false;
    const clients=[];
    function end(except){
      for(const item of [...clients])if(item.selected!==except||!except)item.dispose();
      if(!except)ended=true;
    }
    async function run(keep){
      const [mqtt,{key,name}]=await Promise.all([library(),lobby(code)]);
      if(ended||keep&&!keep.open)return;
      if(keep)end(keep);
      for(const server of servers){
        if(keep&&clients.some(item=>item.selected===keep&&item.server===server))continue;
        const c=mqtt.connect(server,{clean:true,keepalive:20,connectTimeout:14000,reconnectPeriod:host?4500:0,
          resubscribe:false,timerVariant:'native',queueQoSZero:false,clientId:'rv'+hex(random(9))});
        let closed=false,helloTimer,local;
        const sid=hex(random(16)),routes=new Map();
        const base=name+'/',inbox=host?'h/':'g/',target=host?'g/':'h/';
        const topic=base+inbox+(host?'+':sid);
        const send=(tag,payload)=>{
          if(!c.connected||closed)return;
          const dest=tag.slice(1);
          // One subscription per browser on each broker.
          const frame=new Uint8Array(1+payload.length);frame[0]=tag.charCodeAt(0);frame.set(payload,1);
          c.publish(base+target+dest,frame,{qos:1,retain:false});
        };
        const clear=()=>{
          clearInterval(helloTimer);
          for(const route of routes.values())route.close(false);
          routes.clear();
        };
        const item={server,dispose(){
          if(closed)return;closed=true;clear();c.end(true);
          const i=clients.indexOf(item);if(i>=0)clients.splice(i,1);
        }};
        clients.push(item);
        c.on('close',clear);
        c.on('error',()=>{});
        c.on('connect',()=>c.subscribe(topic,{qos:1},async(err,grants)=>{
          if(err||closed||!grants?.length||grants[0].qos>1)return;
          if(host){ready();return}
          try{
            local=await pair();
            const hello=await seal(key,'hello'+sid,local.pub);
            if(closed)return;
            send('q'+sid,hello);
            helloTimer=setInterval(()=>send('q'+sid,hello),rejoining?950:2200);
          }catch{item.dispose()}
        }));
        async function receive(t,buf){
          const id=t.slice((base+inbox).length);
          if(!/^[a-f0-9]{32}$/.test(id)||(!host&&id!==sid)||closed||!c.connected)return;
          const kind=String.fromCharCode(buf[0]),payload=buf.subarray(1);
          const route=routes.get(id);
          if(kind===(host?'u':'d'))return route?.read(payload);
          if(host&&kind==='q'){
            if(route){send('r'+id,route.reply);return}
            if(routes.size>=18)return;
            const guestKey=await unseal(key,'hello'+id,payload);
            const own=await pair(),session=await secret(own,guestKey);
            const reply=await seal(key,'reply'+id,own.pub);
            if(closed||!c.connected)return;
            const ch=link(id,true,session,send,()=>routes.delete(id));
            ch.reply=reply;routes.set(id,ch);connected(ch);send('r'+id,reply);
          }else if(!host&&kind==='r'&&local&&!route){
            const pub=await unseal(key,'reply'+id,payload);
            const session=await secret(local,pub);
            if(closed||!c.connected)return;
            clearInterval(helloTimer);
            const ch=link(id,false,session,send,()=>routes.delete(id));
            item.selected=ch;routes.set(id,ch);connected(ch);
          }
        }
        let pending=Promise.resolve();
        c.on('message',(t,buf,packet)=>{
          if(packet.retain||buf.length>65536||buf.length<30)return;
          pending=pending.then(()=>receive(t,buf)).catch(()=>{});
        });
      }
    }
    if(window.crypto?.subtle&&window.WebSocket)run().catch(()=>{});
    return {stop:end,refill:keep=>run(keep).catch(()=>{})};
  }
  // Independent of a player's game transport. Only the host and its designated
  // standby use this ephemeral topic. No cards, names or seat credentials here.
  function watch(secretCode,receive){
    let closed=false;
    const clients=[];
    async function run(){
      const [mqtt,{key,name}]=await Promise.all([library(),lobby(secretCode)]);
      if(closed)return;
      const topic=name+'/host';
      for(const server of servers){
        const c=mqtt.connect(server,{clean:true,keepalive:12,connectTimeout:9000,reconnectPeriod:3000,
          resubscribe:false,timerVariant:'native',queueQoSZero:false,clientId:'rw'+hex(random(9))});
        clients.push(c);
        c.on('error',()=>{});
        c.on('connect',()=>{if(!closed)c.subscribe(topic,{qos:0})});
        c.on('message',async(t,bytes,packet)=>{
          if(closed||t!==topic||packet.retain||bytes.length>512)return;
          try{
            const beat=await unseal(key,topic,bytes);
            if(!closed)receive(beat);
          }catch{}
        });
      }
      return async value=>{
        const bytes=await seal(key,topic,value);
        for(const c of clients)if(!closed&&c.connected)c.publish(topic,bytes,{qos:0,retain:false});
      };
    }
    const send=run().catch(()=>null);
    return {
      pulse:value=>send.then(fn=>{if(fn&&!closed)return fn(value)}).catch(()=>{}),
      stop(){closed=true;for(const c of clients)c.end(true)}
    };
  }
  return {start,watch};
})();
