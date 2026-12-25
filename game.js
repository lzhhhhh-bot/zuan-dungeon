'use strict';
const lines=['你挖你妈的呢？','够特。','2kb。','我真是好人。','你们信我最后一次。','发几条了？','这路是人铺的？','玩得最好，运气最差。','信我，宝库在 A！','往 B 挖！','C 绝对保真。','D 是真的！','谁有修理工具？','来做个交易？'];
const roles=[['探险者','打通黄金宝库','探路','私查一个宝箱'],['内鬼','拖到火把熄灭','塌方','本轮结束时秘密摧毁一格道路'],['盗贼','本局攒到 500 金','窃取','偷走一人最多 120 金'],['守墓人','让诅咒宝箱被打开','移魂','暗换两个未开宝箱']];
const levels=[['废弃矿坑','碎岩封路 · 地震频发'],['地下墓穴','墓碑挡路 · 亡灵苏醒'],['熔岩深渊','灼热裂谷 · 每轮额外消耗 1 火光'],['蜘蛛巢穴','蛛丝缠足 · 铺到蛛网损失 2 火光'],['远古神殿','残碑林立 · 贪婪神像频现']];
const chests=['黄金宝库','诅咒宝箱','空宝箱','怪物巢穴'];
const events=[['地震','随机两格已铺道路转向'],['黑暗降临','每人暗出一张牌，打乱顺序后匿名执行。无效目标退牌，之后正常行动。'],['哥布林来袭','凑够每人平均 30 金，否则失去 5 火光。成功才扣款。'],['贪婪神像','全部分享各得 100，唯一独吞者得 300。多人独吞则独吞者落空，分享者得 40。'],['魔女集市','暗标竞拍一张稀有牌，最高价得，同价抽签。'],['地下赌局','押 40 金猜黄金宝库，猜中结算得 160 金。'],['亡灵复苏','随机恢复两条被炸毁的道路'],['迷雾','一轮内遮住部分矿道，仍可尝试铺路。']];
const cards={
 line:['直通矿道',0,'铺设直路',5],bend:['转角矿道',0,'拐弯连接',3],fork:['三岔路口',0,'开辟两路',11],cross:['十字路口',0,'四面互通',15],dead:['死胡同',0,'封死前路',8],
 tunnel:['暗道',2,'穿越一格岩障',15],bridge:['吊桥',1,'跨越裂谷',15],gate:['传送门',2,'在两处空地相连，第一处须接路',15],
 bomb:['祖安爆破',4,'炸毁一格道路','road'],turn:['偷梁换柱',11,'道路顺转 90°','road'],break:['断你镐子',3,'封锁下次铺路','other'],dark:['摸黑前行',8,'消耗 3 火光'],steal:['顺手牵羊',5,'偷一张随机手牌','other'],swap:['乾坤大挪移',2,'互换全部手牌','other'],fake:['假藏宝图',10,'发布宝库传闻','box'],deflect:['祸水东引',5,'转嫁下次攻击','other'],rob:['黑吃黑',15,'抢本轮收入的一半','other'],jail:['一起坐牢',5,'双方下次只能铺路或弃牌','other'],
 peek:['侦查火把',8,'私查一个宝箱','box'],spy:['心灵窥探',9,'看两张随机手牌','other'],truth:['测谎药剂',6,'读取上次侦查','other'],fix:['修理工具',3,'修好损坏的矿镐','any'],guard:['魔法屏障',7,'抵挡一次攻击'],undo:['时光回溯',11,'撤销最近铺路'],draw:['补给箱',13,'三选一再补牌','choice'],light:['地下照明',8,'恢复 4 火光']};
const Dungeon=(()=>{
const rand=n=>Math.floor(Math.random()*n),pick=a=>a[rand(a.length)],shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){let j=rand(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const LIMIT=10,entrance=30,ABC='ABCD',rare=['gate','swap','undo','cross','draw','light','guard','tunnel'],roads=['line','bend','fork','cross','bridge','tunnel'],tools=Object.keys(cards).slice(8);
const configs=[[3,1,0,0],[3,1,1,0],[4,2,0,0],[4,2,1,0],[4,2,1,1],[5,2,1,1],[5,3,1,1],[5,3,1,1]];
const draw=()=>rand(100)<57?pick(['line','bend','fork','cross','line','fork','bend','dead','gate','bridge','tunnel']):pick(tools);
const fresh=()=>({players:[],history:[],logs:[],chat:[],seq:0,revision:0,phase:'lobby',stage:0,running:false,box:[],open:[],board:{},rocks:[],gaps:[],web:[],fog:[],trades:[],viewers:[]});
const active=g=>g.players.filter(p=>!p.wait),actor=g=>active(g)[g.turn],player=(g,id)=>g.players.find(p=>p.id===id);
function log(g,s){g.logs.unshift(s);g.logs.length=Math.min(20,g.logs.length)}
function seat(g,id,name,bot=false){
 if(g.players.length>=LIMIT||player(g,id))return false;
 const face=Array.from({length:10},(_,i)=>i).find(i=>!g.players.some(p=>p.face===i));
 g.players.push({id,name,face,bot,online:true,stack:0,wait:g.running,voice:'',mic:false});return true
}
function vacate(g,id,reason){
 const p=player(g,id);if(!p)return false;
 log(g,p.name+' · '+reason);
 if(g.running&&!p.wait){p.bot=true;p.online=true;p.mic=false;p.voice='';p.name=p.name.slice(0,6)+'·托管'}
 else g.players.splice(g.players.indexOf(p),1);
 return true
}
function start(g,solo,count){
 if(!['lobby','final'].includes(g.phase))return false;
 g.players=g.players.filter(p=>!p.bot);
 if(!solo&&g.players.filter(p=>p.online).length<1)return false;
 const n=Math.min(10,Math.max(4,g.players.length,Number.isInteger(count)?count:4));
 for(let i=g.players.length;i<n;i++)seat(g,'bot'+i,['阿狼','红莲','铁锤','老矿工','星野','绿皮','白胡子','火焰','煤球','银月'][i],true);
 g.players.forEach(p=>p.stack=0);g.history=[];g.solo=solo;g.stage=0;begin(g);return true
}
function begin(g){
 const n=g.players.length;
 const pool=shuffle(configs[n-4].flatMap((v,i)=>Array(v).fill(i)));
 if(g.solo&&!g.stage){let i=pool.indexOf(0);[pool[0],pool[i]]=[pool[i],pool[0]]}
 for(let [i,p] of g.players.entries()){
   Object.assign(p,{wait:false,role:pool[i],used:false,notes:[],reported:'',seen:'',hand:Array.from({length:5},draw),stash:shuffle(rare).slice(0,3),gold:100,gain:0,build:0,dead:0,boom:0,attacks:0,hits:0,doubt:0,voted:false,broken:0,jailed:0,shield:false,redirect:null,bets:[],won:false});
   if(!p.hand.some(c=>roads.includes(c)))p.hand[0]='fork';
   if(pool[i]===3)p.hand[1]='peek'
 }
 if(g.solo&&!g.stage)g.players[0].hand=['line','fork','peek','bomb','guard'];
 const max=Math.max(23,Math.min(38,n*5));
 Object.assign(g,{board:{30:{m:2},31:{m:10},32:{m:14},33:{m:11},23:{m:7},42:{m:11}},turn:g.stage%n,round:1,
 box:[6+rand(3),19+rand(2)*10,39+rand(2)*10,66+rand(3)],secret:shuffle([0,1,2,3]),open:[null,null,null,null],
 logs:[],trades:[],collapses:[],running:true,phase:'turn',flame:max,max,ruins:[],undo:null,web:[],fog:[],last:-1,
 queue:shuffle([0,1,2,3,4,5,6,7]),event:null,evText:'',answers:{},curse:false,revRoad:0});
 const cells=shuffle([14,15,16,17,24,25,26,27,35,36,37,38,44,45,46,47,48,53,54,55,56,57,58]);
 g.rocks=cells.splice(0,[3,5,2,3,6][g.stage]);g.gaps=cells.splice(0,g.stage===2?6:2);if(g.stage===3)g.web=cells.splice(0,7);
 g.revision++;log(g,'火把点燃，寻找真正的黄金宝库！')
}
const inside=i=>Number.isInteger(i)&&i>=0&&i<70;
const near=i=>[i-10,i%10===9?-1:i+1,i+10,i%10?i-1:-1];
const rot=(m,r)=>((m<<r)|(m>>(4-r)))&15;
function reach(g){
 const found=new Set([entrance]);
 for(let i of found){
   const b=g.board[i];if(!b)continue;
   near(i).forEach((v,j)=>{if((b.m&1<<j)&&(g.board[v]?.m&1<<((j+2)%4)))found.add(v)});
   if(b.to!=null&&g.board[b.to]?.to===i)found.add(b.to)
 }
 return found
}
function empty(g,i,c){
 return inside(i)&&!g.board[i]&&!g.box.includes(i)&&(!g.rocks.includes(i)||c==='tunnel')&&(!g.gaps.includes(i)||c==='bridge')
}
function fits(g,i,c,r=0,R=reach(g)){
 if(!empty(g,i,c)||typeof cards[c]?.[3]!=='number')return false;
 const m=rot(cards[c][3],r);
 return near(i).some((v,j)=>R.has(v)&&(m&1<<j)&&(g.board[v].m&1<<((j+2)%4)))
}
const note=(p,s)=>{p.notes.unshift(s);p.notes.length=Math.min(8,p.notes.length)};
function peek(g,p,i){
 const k=g.box.indexOf(i);if(k<0||g.open[k]!==null)return false;
 p.seen=ABC[k]+' 箱 · '+chests[g.secret[k]]+'（第 '+g.round+' 轮）';note(p,p.seen);return true
}
function demolish(g,i){
 const b=g.board[i];if(i===entrance||!b)return false;
 g.ruins.push([i,b]);delete g.board[i];g.last=i;return true
}
function give(p,n){p.gold+=n;p.gain+=n}
function take(p,q,n){n=Math.min(n,q.gold);give(p,n);q.gold-=n;q.gain=Math.max(0,q.gain-n)}
function finish(g,finder){
 const a=active(g),side=finder?0:1,team=a.filter(p=>p.role===side),pool=finder?700:1000;
 if(finder)give(finder,300);
 const weight=team.reduce((s,p)=>s+1+p.build,0);
 let left=pool;
 team.forEach((p,i)=>{let part=i===team.length-1?left:Math.floor(pool*(1+p.build)/weight);give(p,part);left-=part});
 for(const p of a){
   give(p,p.bets.filter(k=>g.secret[k]===0).length*160);
   p.won=p.role===side||(p.role===2&&p.gold>=500)||(p.role===3&&g.curse);
   if(p.role>=2&&p.won)give(p,300);
   p.stack+=p.gold;p.titles=[]
 }
 function award(k,t,eligible=()=>true){
   const best=a.filter(eligible).sort((p,q)=>q[k]-p[k])[0];if(best&&best[k]>0)best.titles.push(t)
 }
 award('build','祖安土木工程师');award('dead','豆腐渣工程');award('boom','矿难制造者');award('attacks','坏事做尽');award('hits','孤儿院院长');award('gold','资本家');award('boom','内鬼都看不下去',p=>!p.role);
 if(side===1)team.slice().sort((p,q)=>p.doubt-q.doubt)[0]?.titles.push('奥斯卡影帝');
 g.history.unshift({stage:g.stage,side,finder:finder?.name||'',secret:g.secret,ranking:a.map(({name,role,gold,stack,titles,won})=>({name,role,gold,stack,titles,won})).sort((p,q)=>q.stack-p.stack)});
 g.phase=g.stage===4?'final':'result';g.running=g.phase!=='final';g.trades=[];g.revision++;
}
function check(g,p){
 const R=reach(g);
 for(const [k,i] of g.box.entries()){
  if(g.open[k]!==null||!near(i).some((v,j)=>R.has(v)&&(g.board[v].m&1<<((j+2)%4))))continue;
  const x=g.open[k]=g.secret[k];log(g,p.name+' 开出 '+ABC[k]+' · '+chests[x]);
  if(x===0){finish(g,p);return true}
  if(x===1){g.curse=true;g.flame-=4}
  if(x===2)give(p,50);
  if(x===3)g.flame-=3
 }
 return false
}
function effect(g,p,m,hidden=false){
 let {i,t,u,r=0}=m;
 if(!Number.isInteger(i)||i<0||i>=p.hand.length||!Number.isInteger(r)||r<0||r>3)return false;
 const c=p.hand[i],[name,,,kind]=cards[c],road=typeof kind==='number';
 if((road&&p.broken)||(!road&&p.jailed))return false;
 let q=player(g,t),s=(hidden?'暗影':p.name)+' · '+name;
 if(road){
  if(!fits(g,t,c,r)||c==='gate'&&(!empty(g,u,c)||t===u))return false;
  let b={m:rot(kind,r),n:++g.revRoad};
  if(c==='gate'){b.to=u;g.board[u]={m:15,to:t,n:b.n}}
  g.board[t]=b;g.last=t;g.undo=[t,b.n];p.build++;give(p,20);
  if(g.web.includes(t)||c==='gate'&&g.web.includes(u))g.flame-=2;
  if(c==='dead')p.dead++
 }else{
  if(kind==='road'&&(!inside(t)||t===entrance||!g.board[t]))return false;
  if(['any','other'].includes(kind)&&(!q||q.wait||kind==='other'&&q===p))return false;
  if(kind==='box'&&(g.box.indexOf(t)<0||g.open[g.box.indexOf(t)]!==null))return false;
  if(['break','steal','swap','rob','jail','spy','truth'].includes(c)){
    p.attacks++;q.hits++;
    if(q.redirect){q=player(g,q.redirect)||q;player(g,t).redirect=null}
    if(q.shield||q===p){q.shield=false;p.hand.splice(i,1);p.hand.push(draw());log(g,s+' · 已抵挡');return true}
    s+=' → '+q.name
  }
  switch(c){
   case 'bomb':demolish(g,t);p.boom++;p.attacks++;break;
   case 'turn':g.board[t].m=rot(g.board[t].m,1);g.last=t;break;
   case 'break':q.broken=1;break;
   case 'dark':g.flame-=3;break;
   case 'steal':if(q.hand.length>1)p.hand.push(q.hand.splice(rand(q.hand.length),1)[0]);else return false;break;
   case 'swap':break;
   case 'fake':log(g,'匿名传闻 · '+ABC[g.box.indexOf(t)]+' 箱 · 黄金宝库');s='';break;
   case 'deflect':p.redirect=t;break;
   case 'rob':take(p,q,Math.ceil(q.gain/2));break;
   case 'jail':q.jailed=1;p.jailed=2;break;
   case 'peek':if(!peek(g,p,t))return false;break;
   case 'spy':note(p,q.name+' 持有 '+shuffle(q.hand).slice(0,2).map(x=>cards[x][0]).join('、'));break;
   case 'truth':note(p,q.name+' 上次侦查 · '+(q.seen||'暂无记录'));break;
   case 'fix':q.broken=0;break;
   case 'guard':p.shield=true;break;
   case 'undo':{
    if(!g.undo||g.board[g.undo[0]]?.n!==g.undo[1])return false;
    let v=g.undo[0],to=g.board[v].to;delete g.board[v];if(g.board[to]?.to===v)delete g.board[to];g.undo=null;p.boom++;break
   }
   case 'draw':if(!Number.isInteger(t)||!p.stash[t])return false;p.hand.push(p.stash[t]);p.stash=shuffle(rare).slice(0,3);break;
   case 'light':g.flame=Math.min(g.max,g.flame+4);break
  }
 }
 p.hand.splice(i,1);p.hand.push(draw());
 if(c==='swap')[p.hand,q.hand]=[q.hand,p.hand];
 if(s)log(g,s);return true
}

function ai(g,p){
 const R=reach(g),opts=[],sab=p.role===1,targets=g.box.filter((v,i)=>g.open[i]===null);
 const known=targets.filter(t=>p.seen.startsWith(ABC[g.box.indexOf(t)])&&p.seen.includes(chests[0]));
 const dist=(i,v)=>Math.abs(i%10-v%10)+Math.abs(Math.floor(i/10)-Math.floor(v/10));
 const goal=known[0]??targets.slice().sort((i,j)=>Math.min(...[...R].map(v=>dist(i,v)))-Math.min(...[...R].map(v=>dist(j,v))))[0];
 const legal=Object.keys(g.board).map(Number).filter(i=>i!==30);
 for(const [i,c] of p.hand.entries()){
   const k=cards[c][3],q=pick(active(g).filter(a=>a!==p));
   if(typeof k==='number'){
    if(p.broken||sab&&c!=='dead'&&rand(3))continue;
    for(let t=0;t<70;t++)for(let r=0;r<4;r++)if(fits(g,t,c,r,R)){
     const m=rot(k,r),ends=near(t).filter((v,j)=>inside(v)&&(m&1<<j)&&!R.has(v));
     const d=Math.min(12,...ends.map(v=>dist(v,goal)));
     let score=sab?d*.55+rand(4):10-d+Math.random()*2;
     if(c==='dead'&&!sab)score=-3;
     const u=c==='gate'?pick(near(goal).filter(v=>v!==t&&empty(g,v,c))):null;
     if(c==='gate'&&(sab||u==null||rand(9)))continue;
     opts.push({i,t,r,u,score})
    }
   }else if(!p.jailed){
     const t=k==='road'?(sab&&g.board[31]?31:pick(legal)):k==='box'?pick(targets):k==='choice'?0:k==='any'?p.id:q.id;
     let score=1+rand(4);
     if(['bomb','dark','undo','turn','jail'].includes(c))score=sab&&rand(3)?12:-5;
     if(c==='light')score=!sab&&g.flame<10?14:-2;
     if(c==='fix'&&p.broken)score=13;
     if(c==='peek'&&!p.seen)score=6;
     opts.push({i,t,score})
   }
 }
 return opts.sort((a,b)=>b.score-a.score).find(v=>v.score>=0)||{i:0,discard:true}
}
function event(g){
 if(!g.queue.length)g.queue=shuffle([0,1,2,3,4,5,6,7]);
 const favored=[0,6,2,7,3][g.stage],at=g.queue.indexOf(favored);
 const e=g.event=at>=0&&!rand(3)?g.queue.splice(at,1)[0]:g.queue.pop();
 g.evText=events[e][0];g.trades=[];g.answers={};log(g,'地牢事件 · '+g.evText);
 if(e===0){for(let i of shuffle(Object.keys(g.board).filter(i=>+i!==30)).slice(0,2))g.board[i].m=rot(g.board[i].m,1)}
 else if(e===6){
   let n=0;for(const [i,b] of shuffle(g.ruins))if(!g.board[i]){g.board[i]=b;if(++n===2)break}
   g.ruins=g.ruins.filter(([i])=>!g.board[i]);g.evText+=' · 恢复 '+n+' 格'
 }
 else if(e===7)g.fog=shuffle(Object.keys(g.board).map(Number).filter(i=>i!==30)).slice(0,5);
 else{
   g.phase='event';g.prize=pick(rare);
   for(const p of active(g))if(p.bot){
     g.answers[p.id]=e===1?(()=>{const m=ai(g,p);return {...m,card:p.hand[m.i]}})():{t:e===2?Math.min(p.gold,p.role===1?0:40):e===3?rand(2):e===4?Math.min(p.gold,10+rand(50)):p.gold>=40?pick([0,1,2,3].filter(k=>g.open[k]===null)):-1}
   }
 }
 if(g.phase==='turn'&&!check(g,actor(g))&&g.flame<=0)finish(g,null)
}
function complete(g){return active(g).every(p=>g.answers[p.id])}
function resolve(g){
 const a=shuffle(active(g)),e=g.event,v=p=>g.answers[p.id]?.t??0;
 if(e===1){
   for(const p of a){const m=g.answers[p.id];if(m&&!m.discard&&p.hand[m.i]===m.card&&effect(g,p,m,true)&&check(g,p))return}
   g.evText='暗牌已揭晓'
 }else if(e===2){
   const sum=a.reduce((n,p)=>n+v(p),0);
   if(sum>=30*a.length){for(const p of a)p.gold-=v(p);g.evText='交出 '+sum+' 金，哥布林退去'}
   else{g.flame-=5;g.evText='筹款不足，损失 5 火光'}
 }else if(e===3){
   const n=a.filter(p=>v(p)).length;for(const p of a)give(p,n===0?100:v(p)?(n===1?300:0):n===1?0:40);
   g.evText=n===0?'众人分享，各得 100 金':n===1?a.find(p=>v(p)).name+' 独吞 300 金':n+' 人抢夺，分享者各得 40 金'
 }else if(e===4){
   const p=a.sort((x,y)=>v(y)-v(x))[0];g.evText='无人出价';
   if(v(p)){p.gold-=v(p);p.hand.push(g.prize);g.evText=p.name+' 花 '+v(p)+' 金拍得'+cards[g.prize][0]}
 }else if(e===5){
   for(const p of a)if(g.answers[p.id]&&v(p)>=0){p.gold-=40;p.bets.push(v(p));note(p,'押注 '+ABC[v(p)]+' 箱，结算揭晓')}
   g.evText='赌注已封存，结算时揭晓'
 }
 log(g,g.evText);g.answers={};g.phase='turn';g.revision++;if(g.flame<=0)finish(g,null)
}
function endTurn(g,p){
 p.broken=Math.max(0,p.broken-1);p.jailed=Math.max(0,p.jailed-1);
 g.trades=[];g.flame--;g.revision++;if(check(g,p))return;
 const a=active(g);g.turn=(g.turn+1)%a.length;
 const wrap=g.turn===g.stage%a.length;
 if(wrap){
   for(const [q,i] of g.collapses)if(demolish(g,i)){player(g,q).boom++;log(g,'暗中塌方，一格矿道消失了')}
   g.collapses=[];
   g.round++;g.fog=[];g.evText='';g.event=null;
   for(const q of a)q.gain=0;
   if(g.stage===2)g.flame--
 }
 if(g.flame<=0)return finish(g,null);
 if(wrap&&g.round%2)event(g)
}
function timeout(g){
 if(g.phase==='result'){g.stage++;begin(g);return}
 if(g.phase==='event'){resolve(g);return}
 if(g.phase!=='turn')return;
 const p=actor(g),m=p.bot?ai(g,p):null;
 if(p.bot&&p.role===1&&!p.used&&g.flame<g.max*.65&&g.board[32]){p.used=true;g.collapses.push([p.id,32])}
 if(!m||m.discard||!effect(g,p,m)){p.hand.shift();p.hand.push(draw());log(g,p.name+(p.bot?' · 弃牌':' · 超时换牌'))}
 endTurn(g,p)
}
function trade(g,p,m){
 const q=player(g,m.t),a=m.i,b=m.j,n=m.n,k=m.k;
 // Cards are selected by hand position; contents stay private until both sides agree.
 if(!q||q===p||q.wait||!q.online||!Number.isInteger(a)||a< -1||a>=p.hand.length||!Number.isInteger(b)||b< -1||b>=q.hand.length||!Number.isInteger(n)||n>p.gold||n< -q.gold||!Number.isInteger(k)||k< -1||k>3)return false;
 if((a<0&&n<=0)||(b<0&&n>=0&&k<0)||(k>=0&&!q.seen.startsWith(ABC[k])))return false;
 if((a<0&&q.hand.length<=1&&b>=0)||(b<0&&p.hand.length<=1&&a>=0))return false;
 const offer={from:p.id,to:q.id,a,b,n,k,send:p.hand[a],get:q.hand[b],info:k<0?'':q.seen};
 g.trades=g.trades.filter(x=>x.from!==p.id);g.trades.push(offer);
 if(q.bot){if((a>=0&&n>=0)||(n>=40))return accept(g,q,p.id);g.trades.pop();note(p,q.name+' 拒绝了交易')}
 return true
}
function accept(g,q,id){
 const x=g.trades.find(y=>y.from===id&&y.to===q.id),p=player(g,id);
 if(!x||!p||p.gold<x.n||q.gold< -x.n||p.hand[x.a]!==x.send||q.hand[x.b]!==x.get)return false;
 p.gold-=x.n;q.gold+=x.n;
 if(x.a>=0)p.hand.splice(x.a,1);if(x.b>=0)q.hand.splice(x.b,1);
 if(x.send)q.hand.push(x.send);if(x.get)p.hand.push(x.get);
 if(x.info)note(p,q.name+' 的侦查 · '+x.info);
 g.trades=[];log(g,p.name+' 与 '+q.name+' 达成交易');return true
}
function move(g,p,m){
 if(!p||p.wait||p.bot)return false;
 if(g.phase==='event'){
  if(g.answers[p.id])return false;
  const {t,i,r,u}=m;
  if(g.event===1){
    if(!m.discard){
      const probe=structuredClone(g);
      if(!Number.isInteger(i)||!p.hand[i]||!effect(probe,player(probe,p.id),m,true))return false
    }
    g.answers[p.id]={i,r,t,u,discard:!!m.discard,card:p.hand[i]}
  }else{
    if(!Number.isInteger(t)||t< -1||t>Math.max(3,p.gold))return false;
    if(g.event===5?(t>=0&&(p.gold<40||t>3||g.open[t]!==null)):(t<0||(g.event===3?t>1:t>p.gold)))return false;
    g.answers[p.id]={t}
  }return true
 }
 if(g.phase!=='turn')return false;
 if(m.op==='report'){
   if(!p.seen||p.reported===p.seen)return false;
   p.reported=p.seen;log(g,'匿名传闻 · '+p.seen.split('（')[0]);return true
 }
 if(m.op==='doubt'){
   let q=player(g,m.t);if(!q||q===p||p.voted||q.wait)return false;
   p.voted=true;q.doubt++;log(g,p.name+' 怀疑 '+q.name+' 是内鬼');return true
 }
 if(m.op==='accept')return accept(g,p,m.t);
 if(m.op==='reject'){g.trades=g.trades.filter(x=>x.to!==p.id||x.from!==m.t);return true}
 if(actor(g)!==p)return false;
 if(m.op==='trade')return trade(g,p,m);
 if(m.op==='skill'){
   if(p.used)return false;
   let {t,u}=m;
   if(p.role===0&&!peek(g,p,t))return false;
   if(p.role===1){if(!inside(t)||t===30||!g.board[t])return false;g.collapses.push([p.id,t]);note(p,'塌方将在本轮结束时触发')}
   if(p.role===2){let q=player(g,t);if(!q||q===p||q.wait)return false;take(p,q,120);log(g,'有人丢了钱袋…')}
   if(p.role===3){let a=g.box.indexOf(t),b=g.box.indexOf(u);if(a<0||b<0||a===b||g.open[a]!==null||g.open[b]!==null)return false;
     [g.secret[a],g.secret[b]]=[g.secret[b],g.secret[a]];log(g,'机关转动，两个宝箱换了位置')}
   p.used=true;return true
 }
 if(m.op==='discard'){
  if(!Number.isInteger(m.i)||!p.hand[m.i])return false;
  p.hand.splice(m.i,1);p.hand.push(draw());log(g,p.name+' · 弃牌')
 }else if(m.op!=='play'||!effect(g,p,m))return false;
 endTurn(g,p);return true
}
function view(g,id){
 const {secret,collapses,answers,queue,ruins,undo,players,trades,...v}=g;
 v.players=players.map(p=>{
   const {role,used,notes,seen,reported,hand,stash,bets,voted,redirect,...info}=p;
   info.count=hand?.length||0;info.ready=!!answers?.[p.id];
   if(id===p.id)Object.assign(info,{role,used,notes,seen,reported,hand,stash,bets,voted,redirect});
   else if(role===1&&player(g,id)?.role===1)info.ally=true;
   if(['result','final'].includes(g.phase))info.role=role;
   return info
 });
 v.trades=trades.filter(x=>[x.to,x.from].includes(id)).map(({info,...o})=>o);
 if(g.fog.length){v.board={...g.board};for(let i of g.fog)if(v.board[i])v.board[i]={m:0}}
 return v
}
return {fresh,seat,vacate,log,rand,actor,active,start,move,timeout,complete,view,inside,reach,fits,empty,rot,LIMIT}
})();
