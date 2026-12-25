'use strict';
const $=s=>document.querySelector(s),D=Dungeon;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const names=['A','B','C','D'];
const paths={
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3v.2',
 audio:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',off:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8',
 mute:'M9 6V5a3 3 0 0 1 6 0v7M9 10v2a3 3 0 0 0 4 3M5 11a7 7 0 0 0 12 6M19 11v2M12 18v4m-4 0h8M2 2l20 20',
 room:'M12 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8M4 21a8 7 0 1 1 16 0M18 4q5 4 0 7m1 3q4 1 4 6M6 4q-5 4 0 7M5 14q-4 1-4 6',
 exit:'M10 3H3v18h7M8 12h14l-5-5m0 10 5-5',
 zoom:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
 book:'M5 3h14v18H5q-2-2 0-4h14M4 4v14M8 8h7m-7 4h5',
 trade:'M3 7h17l-4-4M21 17H4l4 4',
 chat:'M3 4h18v13H9l-6 4zM7 10h.2m4.8 0h.2m4.8 0h.2',
 x:'M5 5l14 14M5 19 19 5',eye:'M2 12Q12-3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 star:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
 pick:'M4 21 18 7M8 3q10 0 13 13M15 4l5 5',
 rotate:'M3 11a9 9 0 1 1 3 8M3 4v7h7',
 trash:'M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
 flag:'M5 21V3l14 3-14 6'
};
const icon=s=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[s]+'"/></svg>';
const art=(i,f=false,cls='')=>'<i class="'+(f?'face':'art')+' '+cls+'" style="--x:'+i%4+';--y:'+Math.floor(i/4)+'"></i>';
const btn=(a,s,c='',v='',disabled=false)=>'<button data-a="'+a+'" data-v="'+esc(v)+'" class="'+c+'" '+(disabled?'disabled':'')+'>'+s+'</button>';
const put=(s,h)=>{let e=$(s);if(e._last!==h){e._last=h;e.innerHTML=h}};
const money=n=>'<span class="money"><i class="coin"></i>'+n+'</span>';
let lastChange='';
function sparkle(){
 const node=$('.cell[data-v="'+g.last+'"]');if(!node||g.last<0||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const {x,y,width,height}=node.getBoundingClientRect();
 for(let i=0;i<13;i++){
  let f=document.createElement('i');document.body.appendChild(f);
  f.style.cssText='width:5px;height:5px;position:fixed;pointer-events:none;z-index:3;left:'+(x+width/2)+'px;top:'+(y+height/2)+'px;background:'+(g.board[g.last]?['#fff3a6','#fabb47'][i%2]:['#fa7838','#e6514b'][i%2]);
  const dx=Math.cos(i*2.4)*(18+Math.random()*33),dy=Math.sin(i*2.4)*(12+Math.random()*24)-12;
  f.animate([{transform:'translate(0,0)'},{transform:'translate('+dx+'px,'+dy+'px)',opacity:1,offset:.63},{transform:'translate('+dx*1.2+'px,'+(dy+19)+'px)',opacity:0}],{duration:560}).finished.then(()=>f.remove())
 }
}
let g,id,mode,code,me,actor,deadline,sel=-1,r=0,first=null,skill=false,sound=true,ctx,dialog='',tToast,chatN=0,mic=false,requesting=false,busy=false,network='',focusId,infoMsg='',practName='小矿工';
const get=i=>g.players.find(p=>p.id===i),myturn=()=>me&&!me.wait&&(g.phase==='turn'&&actor===me||g.phase==='event'&&g.event===1&&!me.ready);
const clear=()=>{sel=-1;skill=false;r=0;first=null};
const choice=()=>skill?['身份能力',0,roles[me.role][3],['box','road','other','pair'][me.role]]:cards[me?.hand?.[sel]];
function toast(s){clearTimeout(tToast);$('#toast').textContent=s;$('#toast').hidden=false;tToast=setTimeout(()=>$('#toast').hidden=true,3300)}
function play(seq=[460,620]){
 if(!sound||!ctx)return;
 seq.forEach((hz,i)=>{const o=ctx.createOscillator(),a=ctx.createGain(),t=ctx.currentTime+i*.09;o.type='triangle';o.frequency.value=hz;a.gain.setValueAtTime(.075,t);a.gain.exponentialRampToValueAtTime(.0001,t+.22);o.connect(a);a.connect(ctx.destination);o.start(t);o.stop(t+.24)})
}
function modal(title,h,key='detail',sticky=false){
 dialog=key;const el=$('#dialog');el.innerHTML='<h2>'+title+(sticky?'':btn('close',icon('x'),'flat'))+'</h2>'+h;
 $('#mask').hidden=false;el.scrollTop=0;refreshMic()
}
function close(){dialog='';$('#mask').hidden=true}
function zoomOut(){ $('#field').classList.remove('big');$('#field>button')?.remove()}
function move(op,extra={}){
 let m={type:'move',rev:g.revision,op,i:sel,r,...extra};
 close();clear();zoomOut();render();Room.send(m)
}
function road(mask,mini=false){
 const ds=['M24 24V-2','M24 24H50','M24 24V50','M24 24H-2'].filter((_,i)=>mask&(1<<i)).join(' ');
 return '<svg viewBox="0 0 48 48" preserveAspectRatio="none" shape-rendering="crispEdges">'+(mini?'':'<path fill="#493655" stroke="#6e5374" d="M1 1h46v46H1z"/><path fill="#34273e" d="M2 3h7v5H2zm31 33h10v9H33zM3 39h8v4H3zm34-35h7v5h-7z"/>')+
 (mini?[[8,'#ffdf80']]:[[25,'#161223'],[21,'#865841'],[18,'#ebbe74'],[14,'#c58d52'],[10,'#efc682']]).map(([w,c])=>'<path d="'+ds+'" stroke="'+c+'" fill="none" stroke-linejoin="round" stroke-width="'+w+'"/>').join('')+
 (mini?'':'<path d="'+ds+'" stroke="#ab754b" stroke-width="14" stroke-dasharray="1 10" fill="none" opacity=".64"/><path d="M16 16h16v16H16z" fill="#e4af69"/><path d="M18 18h8v3h-8zm9 8h3v3h-3z" fill="#ffdb94"/>')+'</svg>'
}
const terrain=[
 '<path fill="#443851" stroke="#0e0d20" stroke-width="2" d="M4 40 6 26 15 22 20 9 31 11 36 23 41 25 44 38z"/><path fill="#8a7393" d="M14 22 20 9 31 11 24 15 21 24 10 29 5 38 6 26zM26 30 33 23 41 25 35 28 32 34z"/><path fill="#2b213a" d="m16 39 7-12 7-2-5 14zm11-19 5-5 2 7z"/>',
 '<path d="M12 43V18a12 12 0 1 1 24 0v25z" fill="#82728e" stroke="#342743" stroke-width="4"/><path stroke="#423452" stroke-width="4" d="M24 14v18m-7-12h14"/>',
 '<path fill="none" d="M14 0 24 13 14 25 30 33 27 48" stroke="#0a0616" stroke-width="14"/><path fill="none" d="M11 0 21 13 11 25 27 33 24 48" stroke="#ed714a" stroke-width="3"/>',
 '<path d="M0 0 48 48M0 48 48 0M24 0v48M0 24h48M10 10 24 6 38 10 42 24 38 38 24 42 10 38 6 24zM17 17 24 15 31 17 33 24 31 31 24 33 17 31 15 24z" fill="none" stroke="#aaa0cd" stroke-width="1.6"/>'
];
function board(){
 const c=choice(),k=c?.[3],R=D.reach(g);let h='',count=0;
 for(let i=0;i<70;i++){
  const b=g.board[i],j=g.box.indexOf(i),terrainId=g.rocks.includes(i)?g.stage%2:g.gaps.includes(i)?2:g.web.includes(i)?3:-1;
  let cls='cell ',v='',desc='空地';
  if(i===30){v=art(14)+'<label>入口</label>';desc='入口'}
  else if(j>=0){cls+='box'+(g.open[j]!=null?' open':'');v=art(g.open[j]!=null?13:12)+'<label>'+names[j]+'</label>';desc=names[j]+' 号宝箱'}
  else if(b){
    cls+='road';v=g.fog.includes(i)?'？':road(b.m)+(b.to!=null?'<label>门</label>':'');desc='矿道'
  }else if(terrainId>=0){v='<svg viewBox="0 0 48 48">'+terrain[terrainId]+'</svg>';desc=['碎岩','墓碑','裂谷','蛛网'][terrainId]}
  else cls+='blank';
  const ok=typeof k==='number'?(first!==null?i!==first&&D.empty(g,i,'gate'):D.fits(g,i,me.hand[sel],r,R)):k==='road'?b&&i!==30:['box','pair'].includes(k)?j>=0&&g.open[j]===null&&i!==first:false;
  if(ok){cls+=' available';count++}
  if(i===first)cls+=' allowed';
  h+='<button class="'+cls+'" data-a="cell" data-v="'+i+'" aria-label="'+desc+' '+i+'" title="'+desc+'">'+v+'</button>'
 }
 put('#board',h);return count
}
function seat(p){
 return btn('seat',art(p.face+4,true)+'<div>'+esc(p.name)+(p.id===id?' <em>我</em>':'')+money(p.gold??p.stack)+'</div><small>'+(!p.online?'离线':p.wait?'候场':p.mic?icon('mic'):p.broken?'断镐':p.jailed?'禁术':p.shield?'护盾':p.ally?'同伙':g.phase==='event'&&p.ready?'已选':actor===p&&g.phase==='turn'?'<em>行动中</em>':p.bot?'电脑':p.id===g.hostId?'房主':'在线')+'</small>','seat'+(actor===p&&g.phase==='turn'?' active':''),p.id)
}
function refreshMic(){
 document.querySelectorAll('[data-a=mic]').forEach(el=>{el.hidden=mode==='practice'||!me;el.innerHTML=icon(mic?'mic':'mute')+'<span>'+(requesting?'授权中':mic?'闭麦':'开麦')+'</span>';el.title=mic?'闭麦':'开麦';el.classList.toggle('on',mic)})
}
function tick(){
 const el=$('#clock');if(!el)return;
 el.textContent=deadline?Math.max(0,Math.ceil((deadline-Date.now())/1000))+'s':mode==='practice'?'练习模式':'';
 const t=$('#countdown');if(t)t.textContent=el.textContent;
}
function render(){
 const practice=mode==='practice',role=roles[me?.role],turn=myturn(),acting=g.phase==='turn',event=g.phase==='event',level=levels[g.stage];
 document.documentElement.style.setProperty('--tone',[0,-34,84,-90,30][g.stage]+'deg');
 put('[data-a=room]',icon('room')+(practice?'好友联机':esc(code)));
 put('[data-a=audio]',icon(sound?'audio':'off'));put('[data-a=help]',icon('help'));put('[data-a=exit]',icon('exit'));$('[data-a=exit]').hidden=practice;
 put('#level','<span>第 '+(g.stage+1)+' / 5 局</span>'+level[0]+'<small>'+icon('flag')+' '+(practice?'单人练习':'好友房')+'</small>');
 put('#round','<span class="mobile">'+(g.stage+1)+'/5 '+level[0]+'</span>第 '+(g.round||1)+' 轮');
 put('#torch',art(8)+'<span class="meter"><i style="width:'+Math.max(0,(g.flame||0)/g.max*100)+'%"></i></span>'+(g.flame||0)+' / '+(g.max||0));
 put('[data-a=zoom]',icon('zoom'));
 put('#seats','<div class="heading">'+icon('room')+'探险队<small>'+g.players.length+' / 10</small></div><div class="list" style="--n:'+g.players.length+'">'+g.players.map(seat).join('')+'</div><div class="btns">'+btn('rank',icon('flag')+'赛况','wide')+'</div>');
 const incoming=g.trades.find(x=>x.to===id);
 put('#role','<div class="heading">'+icon('eye')+'我的身份<small>仅自己可见</small></div>'+(role?'<div class="idcard">'+art(me.role,true)+'<div><b>'+role[0]+'</b><small>'+role[1]+'</small></div></div>'+btn('identity',icon('star')+role[2]+' · '+(me.used?'已用':'1/1'),'wide lilac'):btn('room',me?'下局入场':'观战中','wide')));
 put('#logs','<div class="heading">'+icon('book')+'行动记录<button data-a="logs" class="flat right">'+icon('zoom')+'</button></div><div class="list">'+g.logs.map(s=>'<div>'+esc(s)+'</div>').join('')+'</div>');
 const count=board(),c=choice(),k=c?.[3],msg=role?(turn?(c?(first!==null?'再选择第二个位置':typeof k==='number'?(count?'点击发光格铺路，或旋转方向':'当前朝向无法铺路，请旋转或换牌'):c[2]):event?'黑暗降临 · 选牌秘密行动':'选择一张手牌，向宝箱铺路'):acting?(actor.name+' 正在行动'):event?events[g.event][0]:'本局结束'):'点击好友房查看座位';
 put('#banner',icon('pick')+esc(msg));
 put('#tools',btn('identity',role?art(me.role,true)+role[0]:'房间','mobile')+btn(incoming?'receive':'trade',icon('trade')+(incoming?'新交易':'交易'),incoming?'gold':'')+btn('say',icon('chat')+'喊话')+btn('notes',icon('book')+'笔记')+btn('logs','记录','mobile'));
 put('#hand',(me?.hand||[]).map((v,i)=>{
   const [n,p,h,f]=cards[v],roadCard=typeof f==='number',clr=roadCard?'#62b3ce':toolsRed(v)?'#d56565':'#ac7bde';
   return '<button data-a="card" data-v="'+i+'" style="--edge:'+clr+'" class="card'+(sel===i?' chosen':'')+'" title="'+h+'">'+art(p)+(roadCard?road(D.rot(f,sel===i?r:0),true):'')+'<b>'+n+'</b><small>'+h+'</small></button>'
 }).join(''));
 let act='<div class="status">'+(turn?'你的回合':acting?'等待行动':event?'地牢事件':'赛况')+'<small id="clock"></small></div>';
 if(event&&(!turn||g.event!==1))act+=btn('event',me?.ready?'查看进度':'参与事件','gold');
 else if(!acting&&!event)act+=btn(g.phase==='lobby'?'room':'result',g.phase==='lobby'?'等待开局':'查看结算','gold');
 else if(turn)act+=(c?(typeof k==='number'?btn('rotate',icon('rotate')+'旋转','gold'):btn('use',skill?'使用能力':'使用卡牌','gold')):'')+btn(sel>=0?'discard':c?'cancel':'discardMode',icon('trash')+(skill?'取消':event?'跳过':'弃牌'));
 else act+=btn('rank','查看赛况');
 put('#actions',act);tick();refreshMic();
}
function toolsRed(c){return ['bomb','turn','break','dark','steal','swap','fake','rob','jail'].includes(c)}

function show(next,who,kind,room,until){
 const changed=next.revision!==g?.revision||mode!==kind||id!==who||next.series!==g?.series;
 const prev=me?.notes?.[0],incoming=g?.trades.find(x=>x.to===id);
 g=next;id=who;mode=kind;code=room;deadline=until;actor=D.actor(g);me=get(id);
 if(changed||busy){clear();close();zoomOut();busy=false}
 if(mode!=='practice')Voice.sync(g,id);
 render();
 const tag=g.last+'-'+g.board[g.last]?.m+'-'+g.board[g.last]?.n;if(tag!==lastChange)sparkle();lastChange=tag;
 if(changed){
  if(['result','final'].includes(g.phase)){result();play([390,520,660,780,1040])}
  else if(g.phase==='event'){play([220,277,330]);eventPanel()}
  else if(g.phase==='turn'){
   if(me?.role!==undefined&&g.round===1&&g.turn===g.stage%D.active(g).length&&mode!=='practice')toast('你的身份 · '+roles[me.role][0]+'，'+roles[me.role][1]);
   if(actor===me)play([523,784]);
   if(g.evText&&g.turn===g.stage%D.active(g).length)toast(g.evText);
   if(me?.notes?.[0]&&me.notes[0]!==prev)toast(me.notes[0])
  }
 }else if(me?.notes?.[0]&&me.notes[0]!==prev)toast(me.notes[0]);
 if((g.phase==='lobby'&&(!dialog||dialog==='room'))||dialog==='room')roomPanel();
 if(dialog==='event'&&me?.ready)eventPanel();
 if(dialog==='receive'&&!g.trades.some(x=>x.to===id))close();
 if(!incoming&&g.trades.some(x=>x.to===id)){play();receive()}
 if(g.chat[0]&&g.chat[0].n!==chatN){chatN=g.chat[0].n;toast(g.chat[0].name+' · '+lines[g.chat[0].i])}
 $('.seat.active')?.parentNode?.scrollTo({top:Math.max(0,$('.seat.active').offsetTop-$('#seats').offsetTop-70)});
}
function login(prefill=''){
 let s='';try{s=localStorage.getItem('zad-name')||''}catch{}
 modal('好友联机','<p>4～10 人 · 人数不足可用电脑补位</p><input id="nick" maxlength="10" placeholder="你的昵称" value="'+esc(s)+'"><div class="btns"><input id="key" maxlength="6" placeholder="六位房间号" value="'+esc(prefill)+'">'+btn('join','加入','lilac')+btn('watch','观战')+'</div>'+btn('create',icon('room')+'创建好友房','wide gold')+'<p>同桌可以自愿开麦。离线保座 30 秒，关闭页面会退出。请只把邀请链接发给信任的朋友。</p>','login')
}
function roomPanel(){
 if(mode==='practice')return login();
 const host=mode==='host',ready=g.players.filter(p=>p.online&&!p.bot).length;
 const body='<div class="btns"><strong>'+esc(code)+'</strong>'+btn('copy','复制邀请','gold')+btn('mic','开麦')+'</div><p>'+esc(host?'你是房主 · '+(Room.successor()?'接任人 '+Room.successor():'等待备用房主'):Room.network()||network)+' · 观战 '+g.viewers.length+' 人</p>'+g.players.map(seat).join('')+
 (!me?btn('sit','申请入座','wide lilac'):'')+
 (g.phase==='lobby'||g.phase==='final'?host?'<div class="btns">开局人数<select id="size">'+Array.from({length:11-Math.max(4,ready)},(_,i)=>'<option>'+ (i+Math.max(4,ready))+'</option>').join('')+'</select>'+btn('start','开始五局赛','gold')+'</div><p>不足所选人数由电脑补位。想让朋友一起玩，请先等他们进房。</p>':'<p>等待房主开始比赛…</p>':'')+
 btn('exit','退出房间','wide');
 const old=$('#size')?.value;modal('好友房',body,'room',g.phase==='lobby');
 if(old&&$('#size')&&+old>=ready)$('#size').value=old
}
function help(){
 modal('地牢手册','<p>五局累计金币最高者夺冠。每局重抽身份，各带 100 金入场。身份胜利和个人排名分开计算。</p><h3>如何探索</h3><p>从左侧入口沿亮色矿道铺向 A～D。选择道路牌，可旋转后点亮格。路口朝向相邻宝箱就自动开启。每回合出一张或弃一张并补牌，消耗 1 火光。好友房限时 20 秒，超时自动换牌。放大键查看地图。</p><p>吊桥跨裂谷，暗道穿碎岩和墓碑，传送门第一格接路、第二格任选普通空地。断路后重新接通即可。非道路牌点击后再指定目标或使用。</p><h3>身份与分赃</h3>'+roles.map(a=>'<p><em>'+a[0]+'</em> · '+a[1]+'。'+a[2]+'可'+a[3]+'。</p>').join('')+'<p>身份能力每局一次，不占出牌。每铺一格得 20 金。开真宝库者先拿 300，探险者凭基础份额和铺路次数分 700。火光耗尽则内鬼分 1000。盗贼、守墓人达标再奖 300。所有已得金币带入总榜。</p><h3>别太相信队友</h3><p>诅咒扣 4 火光，怪物扣 3，空箱补 50 金。侦查只存个人笔记，宝箱可能换位。点队员可公开怀疑一次。自己回合可交易，双方确认才交换，结束回合自动撤单。</p><h3>每两轮一次事件</h3>'+events.map(e=>'<p><em>'+e[0]+'</em> · '+e[1]+'</p>').join('')+btn('guide','查看五张地图','wide'))
}
function identity(){
 if(!roles[me?.role])return roomPanel();
 const [name,goal,power,desc]=roles[me.role];
 modal('我的身份',art(me.role,true,'hero')+'<h3>'+name+' · '+goal+'</h3><p>'+power+' · '+desc+'。每局一次，不占出牌。</p><p>本局 '+me.gold+' 金 · 已铺 '+me.build+' 格 · 被怀疑 '+me.doubt+' 次</p>'+g.players.filter(p=>p.ally).map(p=>'<p>内鬼同伙 · '+esc(p.name)+'</p>').join('')+btn('skill',me.used?'能力已使用':power,'wide lilac','',me.used||!myturn()||g.phase!=='turn')+btn('notes','侦查笔记','wide'))
}
function rank(){
 modal('五局赛况',levels.map((l,i)=>'<p><em>'+(i+1)+' · '+l[0]+'</em> '+(i===g.stage?'进行中':'')+'<br>'+l[1]+'</p>').join('')+'<h3>已结算总分</h3>'+g.players.slice().sort((a,b)=>b.stack-a.stack).map(p=>'<div class="row">'+art(p.face+4,true)+esc(p.name)+'<div class="right">'+money(p.stack)+'</div></div>').join('')+g.history.map((x,i)=>btn('history',levels[x.stage][0]+' · 结算','wide',i)).join(''))
}
function result(i=0){
 $('#toast').hidden=true;
 const x=g.history[i];if(!x)return;
 const final=g.phase==='final'&&i===0;
 modal(final?'冠军 · '+esc(x.ranking[0].name):levels[x.stage][0]+' · 结算','<h3>'+(x.side?'火光熄灭 · 内鬼获胜':esc(x.finder)+' 打通宝库 · 探险者获胜')+'</h3><p>'+x.secret.map((v,k)=>names[k]+' '+chests[v]).join('　')+'</p><p>身份与称号 · 右侧为累计金币</p>'+x.ranking.map((p,j)=>'<div class="row">'+(j+1)+'. '+art(p.role,true)+'<div>'+esc(p.name)+' · '+roles[p.role][0]+(p.won?' <em>胜</em>':'')+'<br><small>'+p.titles.join(' / ')+'</small></div><div class="right">+'+p.gold+money(p.stack)+'</div></div>').join('')+
 (i===0?(final?btn(mode==='practice'?'restart':'room','再来五局','wide gold'):mode==='guest'?'<p>等待下一局自动开始</p>':btn('next','进入下一局','wide gold')):'')+btn('rank','总赛况','wide'),'result')
}
function eventPanel(){
 if(g.phase!=='event')return;
 const e=g.event;
 const opts=(v,n)=>btn('answer',n,'',v);
 let h='<em id="countdown"></em><p>'+events[e][1]+'</p><p>已决定 '+D.active(g).filter(p=>p.ready).length+' / '+D.active(g).length+' 人</p>';
 if(me&&!me.wait&&!me.ready){
  if(e===1)h+=btn('close','选择暗牌','wide gold')+btn('skip','跳过','wide');
  if(e===2||e===4)h+=(e===4?art(cards[g.prize][1])+' '+cards[g.prize][0]:'全桌目标 '+D.active(g).length*30)+'<p>你有 '+me.gold+' 金</p><div class="btns"><input type="number" id="pay" value="'+Math.min(me.gold,30)+'" min="0" max="'+me.gold+'">'+btn('pay','提交','gold')+opts(0,'放弃')+'</div>';
  if(e===3)h+='<div class="btns">'+opts(0,'一起分享')+opts(1,'全部独吞')+'</div>';
  if(e===5)h+='<div class="btns">'+(me.gold>=40?g.open.map((v,k)=>v===null?opts(k,names[k]+' 箱'):'').join(''):'金币不足')+opts(-1,'不押')+'</div>'
 }else h+='<p>等待其他人选择…</p>';
 modal(events[e][0],h,'event');tick()
}
function tradePanel(t){
 if(!myturn()||g.phase!=='turn')return toast('轮到你时可发起交易');
 const all=D.active(g).filter(p=>p!==me&&p.online);
 const q=all.find(p=>p.id===t)||all[0];if(!q)return toast('没有在线队友');
 focusId=q.id;
 modal('私下交易','<p>交易对象</p><select id="partner" class="wide">'+all.map(p=>'<option value="'+p.id+'" '+(q===p?'selected':'')+'>'+esc(p.name)+' · '+p.gold+' 金</option>').join('')+'</select><p>我给出</p><select class="wide" id="give"><option value="-1">不出牌</option>'+me.hand.map((v,i)=>'<option value="'+i+'">'+cards[v][0]+'</option>').join('')+'</select><p>我想换</p><select id="want" class="wide"><option value="-1">不换牌</option>'+Array.from({length:q.count},(_,i)=>'<option value="'+i+'">对方第 '+(i+1)+' 张牌（暗换）</option>').join('')+names.map((v,k)=>'<option value="'+(100+k)+'">'+v+' 箱侦查记录</option>').join('')+'</select><p>金币差额 · 正数给对方，负数向对方收取</p><input type="number" id="delta" min="-'+q.gold+'" max="'+me.gold+'" value="0"><p>双方各出一样东西。购买情报需对方最近查过该箱。回合结束自动撤单。</p>'+btn('offer','发出交易','wide gold'),'trade');
 $('#partner').onchange=e=>tradePanel(e.target.value)
}
function receive(){
 const x=g.trades.find(t=>t.to===id);if(!x)return;
 modal('来自 '+esc(get(x.from).name)+' 的交易','<p>你给出 · '+(x.get?cards[x.get][0]:x.k>=0?names[x.k]+' 箱情报':'')+' '+Math.max(0,-x.n)+' 金</p><p>你获得 · '+(x.send?cards[x.send][0]:'')+' '+Math.max(0,x.n)+' 金</p><div class="btns">'+btn('accept','同意','gold',x.from)+btn('reject','拒绝','',x.from)+'</div>','receive')
}
function targets(){
 const k=choice()?.[3];
 if(k==='other'||k==='any')modal(choice()[0],'<p>'+choice()[2]+'</p>'+D.active(g).filter(p=>p!==me||k==='any').map(p=>btn('target',art(p.face+4,true)+esc(p.name)+money(p.gold),'wide',p.id)).join(''));
 else if(k==='choice')modal('补给三选一',me.stash.map((c,i)=>btn('targetN',art(cards[c][1])+cards[c][0],'wide',i)).join(''));
 else if(!k)move('play');
 else toast(choice()[2]+' · 点击高亮位置')
}
function cell(i){
 const k=choice()?.[3],j=g.box.indexOf(i),pair=k==='pair'||me?.hand?.[sel]==='gate';
 if(!myturn()||!choice()||!$('.cell[data-v="'+i+'"]').classList.contains('available')){
  if(j>=0)return toast(names[j]+' 箱 · '+(g.open[j]!==null?chests[g.open[j]]:'未开启，路口对准它即可开启'));
  if(g.rocks.includes(i))return toast('岩障 · 用暗道穿过');
  if(g.gaps.includes(i))return toast('裂谷 · 用吊桥跨过');
  if(g.web.includes(i))return toast('蛛网 · 消耗额外 2 火光');
  return toast(choice()?'目标无效，请选择发光格子':'先选择手牌或身份能力')
 }
 if(pair&&first===null){first=i;render();return}
 if(typeof k!=='number'&&!['pair','box','road'].includes(k))return;
 play(k==='road'?[120,80,50]:[330,495]);
 move(skill?'skill':'play',{t:first??i,u:first===null?undefined:i})
}

function action(a,v){
 const n=Number(v);
 switch(a){
 case 'card':
  if(!myturn())return modal(cards[me.hand[n]][0],art(cards[me.hand[n]][1],'hero')+'<p>'+cards[me.hand[n]][2]+'</p><p>轮到你时可使用。</p>');
  if(sel===n)clear();else{clear();sel=n;play([392]);if(me.broken&&typeof choice()[3]==='number'||me.jailed&&typeof choice()[3]!=='number')toast('本回合受限，换张牌或弃牌')}
  render();return;
 case 'rotate':r=(r+1)%4;render();return;
 case 'cell':cell(n);return;
 case 'cancel':clear();render();return;
 case 'use':targets();return;
 case 'target':move(skill?'skill':'play',{t:v});return;
 case 'targetN':move('play',{t:n});return;
 case 'skill':close();clear();skill=true;render();targets();return;
 case 'discardMode':if(g.phase==='event')return move('answer',{discard:true});
  return modal('弃一张并补牌',me.hand.map((c,i)=>btn('drop',art(cards[c][1])+cards[c][0],'wide',i)).join(''));
 case 'discard':case 'drop':move('discard',{i:a==='drop'?n:sel,discard:true});return;
 case 'trade':return tradePanel(v);
 case 'offer':{
  let j=+$('#want').value;return move('trade',{t:focusId,i:+$('#give').value,j:j>=100?-1:j,n:+$('#delta').value,k:j>=100?j-100:-1})
 }
 case 'report':case 'accept':case 'reject':case 'doubt':return move(a,{t:v});
 case 'receive':return receive();
 case 'say':if(!me)return toast('观战席不能喊话');return modal('快捷喊话','<div class="btns">'+lines.map((l,i)=>btn('line',l,'',i)).join('')+'</div>'+g.chat.map(x=>'<p>'+esc(x.name)+' · '+lines[x.i]+'</p>').join(''));
 case 'line':close();Room.send({type:'say',i:n});return;
 case 'help':return help();
 case 'rank':case 'guide':return rank();
 case 'identity':return identity();
 case 'notes':return modal('私人笔记','<p>侦查会保存在这里。守墓人能调换箱子，旧记录可能过时。</p>'+(me?.seen&&me.reported!==me.seen&&g.phase==='turn'?btn('report','匿名公布 · '+esc(me.seen.split('（')[0]),'wide'):'')+(me?.notes||[]).map(s=>'<h3>'+esc(s)+'</h3>').join('')+btn('rank','查看赛况','wide'));
 case 'logs':return modal('行动记录',g.logs.map(s=>'<p>'+esc(s)+'</p>').join('')+btn('rank','五局赛况','wide'));
 case 'seat':{
  const p=get(v);if(!p)return;
  if(p===me&&g.phase!=='lobby')return identity();
  modal(esc(p.name),art(p.face+4,true,'hero')+'<p>累计 '+p.stack+' 金 · 本局 '+(p.gold||0)+' 金</p><p>手牌 '+p.count+' 张 · 铺路 '+(p.build||0)+' 格</p>'+
   (p!==me&&me&&g.phase==='turn'&&!p.wait&&!me.wait?btn('trade','发起交易','wide',v,!myturn())+btn('doubt','公开怀疑','wide',v,me.voted):'')+
   (p!==me&&mode==='host'&&!p.bot?btn('kick','移出房间','wide',v):'')+btn('rank','赛况','wide'));return
 }
 case 'kick':close();Room.send({type:'remove',id:v});return;
 case 'event':return eventPanel();
 case 'answer':case 'pay':return move('answer',{t:a==='pay'?+$('#pay').value:n});
 case 'skip':return move('answer',{discard:true});
 case 'history':return result(n);
 case 'result':return result();
 case 'next':Room.send({type:'next',rev:g.revision});return;
 case 'restart':Room.practice(practName);return;
 case 'zoom':$('#field').classList.add('big');$('#field').insertAdjacentHTML('beforeend',btn('zoomOut','收起地图'));return;
 case 'zoomOut':return zoomOut();
 case 'audio':sound=!sound;Voice.setSound(sound);render();toast(sound?'声音已开启':'游戏和语音已静音');return;
 case 'mic':Voice.toggle();return;
 case 'room':return roomPanel();
 case 'join':case 'create':case 'watch':{
  const name=Room.clean($('#nick').value),k=$('#key').value.trim().toUpperCase();
  if(!name)return toast('请先填写昵称');
  if(a!=='create'&&!/^[A-HJ-NP-Z2-9]{6}$/.test(k))return toast('请输入有效的六位房间号');
  try{localStorage.setItem('zad-name',name)}catch{}
  if(a==='watch')Room.watch(name,k);else Room.connect(name,a==='create'?'':k);return
 }
 case 'copy':{
   const link=location.protocol==='file:'?code:location.href.split('#')[0]+'#room='+code;
   if(navigator.clipboard)navigator.clipboard.writeText(link).then(()=>toast('已复制邀请')).catch(()=>prompt('邀请好友',link));else prompt('邀请好友',link);return
 }
 case 'sit':Room.send({type:'sit'});return;
 case 'start':Room.send({type:'start',count:+$('#size').value});return;
 case 'exit':return modal('退出房间','<p>退出后由电脑接替，若你是房主会将房间转交给在线好友。没有其他在线玩家时房间关闭。</p>'+btn('leave','确定退出','wide gold'));
 case 'leave':Room.leave();location.hash='';Room.practice(practName);return;
 case 'cancelJoin':location.hash='';Room.practice(practName);return;
 case 'close':close();if(g.phase==='lobby')roomPanel();return;
 }
}
document.addEventListener('click',e=>{
 try{ctx??=new AudioContext();if(ctx.state==='suspended')ctx.resume()}catch{}
 const b=e.target.closest('button');if(b&&!b.disabled)action(b.dataset.a,b.dataset.v);
 else if(e.target===$('#mask')&&$('#dialog [data-a="close"]'))action('close')
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(dialog&&$('#dialog [data-a="close"]'))action('close');else if(!dialog){clear();zoomOut();render()}}});
Voice.init((has,on,req)=>{mic=on;requesting=req;refreshMic()},toast,true);
Room.init({show,note:toast,voiceCapable:Voice.capable,signal:m=>Voice.signal(m),voiceStop:()=>Voice.stop(),
 busy(s){busy=true;modal('连接地牢','<p>'+esc(s)+'</p>'+btn('cancelJoin','返回练习','wide'),'busy',true)},
 ready(s){network=s||''},
 fail(s,k){busy=true;modal('联机提示','<p>'+esc(s)+'</p>'+btn('cancelJoin','返回练习','wide gold'),'fail',true)},
 network:s=>network=s});
Room.practice(practName);
setInterval(tick,240);
if(/^#room=[A-Z2-9]{6}$/i.test(location.hash))login(location.hash.slice(6));
