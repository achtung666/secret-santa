'use strict';
const endpoint='https://santa-rooms-artem.tranquilhinny7.chatgpt.site/api/santa';
const $=id=>document.getElementById(id);
let room='',admin='',member='',pairs=[],current=null,busy=false;
const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const fragment=new URLSearchParams(location.hash.slice(1));
const get=k=>{try{return localStorage.getItem(k)||'';}catch{return '';}};
const set=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
const base=()=>location.origin+location.pathname;
const url=(kind,key)=>base()+'#'+new URLSearchParams({r:room,...(key?{[kind]:key}:{})});
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
function notice(s,ok=false){$('notice').textContent=s;$('notice').classList.toggle('ok',ok);}
function route(){
  const f=new URLSearchParams(location.hash.slice(1));
  room=hex(f.get('r'),32)?f.get('r'):'';
  admin=room&&hex(f.get('a'),48)?f.get('a'):'';
  member=room?(hex(f.get('p'),48)?f.get('p'):get('santa-member:'+room)):'';
  pairs=[];current=null;
}
async function api(act,args={}){
  const res=await fetch(endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({act,room,key:admin||member,...args})});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'Не удалось выполнить действие.');
  return data;
}
async function task(fn,button){
  if(busy)return;busy=true;if(button)button.disabled=true;
  notice('');
  try{await fn();}catch(e){notice(e instanceof TypeError?'Не удалось связаться с сервером. Попробуй обновить страницу.':e.message);}
  finally{busy=false;if(button)button.disabled=false;}
}
async function copy(s){
  try{await navigator.clipboard.writeText(s);notice('Ссылка скопирована.',true);}
  catch{prompt('Скопируй ссылку:',s);}
}
const fmtDate=s=>new Date(s+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
function makeLine(el,label,buttonText,onClick){
  const li=document.createElement('li'),text=document.createElement('span'),b=document.createElement('button');
  text.textContent=label;b.type='button';b.className='plain';b.textContent=buttonText;b.onclick=onClick;li.append(text,b);el.append(li);
}
function options(){
  const ids=new Set(current.people.map(x=>x.id)), byId=new Map(current.people.map(x=>[x.id,x.name]));
  pairs=pairs.filter(p=>p.every(id=>ids.has(id)));
  for(const id of ['first','second']){
    const el=$(id),old=el.value;el.replaceChildren(new Option('Выбери имя',''),...current.people.map(p=>new Option(p.name,p.id)));
    if(ids.has(old))el.value=old;
  }
  $('pairs').replaceChildren();pairs.forEach((p,i)=>makeLine($('pairs'),p.map(x=>byId.get(x)).join(' и '),'Убрать',()=>{pairs.splice(i,1);options();}));
}
async function render(){
  $('start').hidden=!!room;$('inside').hidden=true;if(!room)return;
  current=await api(admin?'admin':'status');
  $('inside').hidden=false;$('owner').hidden=!admin;$('guest').hidden=!!admin;
  $('roomTitle').textContent=current.title;$('roleLabel').textContent=admin?'ОРГАНИЗАТОР':'УЧАСТНИК';
  $('info').textContent=['Участников: '+current.count,current.budget?'Бюджет: до '+current.budget.toLocaleString('ru-RU')+' ₽':null,current.date?'Обмен: '+fmtDate(current.date):null,current.drawn?'Жеребьёвка прошла':null].filter(Boolean).join(' · ');
  if(admin){
    $('invite').value=url();$('adminLink').value=url('a',admin);$('joinSelf').href=url();
    $('drawControls').hidden=current.drawn;$('people').replaceChildren();
    for(const p of current.people){
      if(current.drawn){const li=document.createElement('li');li.textContent=p.name;$('people').append(li);}
      else makeLine($('people'),p.name,'Убрать',()=>task(async()=>{if(confirm('Убрать участника '+p.name+'?')){await api('remove',{id:p.id});await render();}}));
    }
    options();
  }else{
    if(current.me&&member)set('santa-member:'+room,member);
    $('join').hidden=!!current.me||current.drawn;$('member').hidden=!current.me;
    $('waiting').textContent=current.me?'Ты в списке: '+current.me+(current.drawn?'.':'. Загляни сюда после жеребьёвки.'):'';
    $('present').hidden=!current.recipient;$('recipient').textContent=current.recipient||'';
    if(current.drawn&&!current.me)notice('Регистрация закрыта. Если ты уже записывался, открой свою личную ссылку.');
  }
}
$('create').onsubmit=e=>{e.preventDefault();task(async()=>{
  const data=await api('create',{title:$('title').value,budget:$('budget').value,date:$('date').value});
  room=data.room;const target=url('a',data.key);history.replaceState(null,'',target);route();await render();notice('Комната готова. В чат отправь общую ссылку, не личную.',true);
},e.submitter);};
$('join').onsubmit=e=>{e.preventDefault();task(async()=>{
  if(!member)member=token();
  set('santa-member:'+room,member);
  await api('join',{name:$('name').value,key:member});
  history.replaceState(null,'',url('p',member));await render();notice('Записано! Сохрани свою личную ссылку.',true);
},e.submitter);};
$('copyInvite').onclick=()=>copy(url());
$('copyAdmin').onclick=()=>copy(url('a',admin));
$('copyMember').onclick=()=>copy(url('p',member));
$('refreshOwner').onclick=$('refreshGuest').onclick=e=>task(render,e.currentTarget);
$('addPair').onclick=()=>{
  const a=$('first').value,b=$('second').value;
  if(!a||!b||a===b)return notice('Выбери двух разных участников.');
  if(pairs.some(p=>p.includes(a)&&p.includes(b)))return notice('Такое исключение уже есть.');
  if(pairs.length>=60)return notice('Не больше 60 исключений.');
  pairs.push([a,b]);options();notice('');
};
$('draw').onclick=e=>task(async()=>{
  if(!confirm('Закрыть запись и провести жеребьёвку? После этого нельзя добавить участников или повторить жеребьёвку.'))return;
  await api('draw',{pairs});await render();notice('Готово! Участники могут открыть свои результаты.',true);
},e.currentTarget);
$('delete').onclick=e=>task(async()=>{
  if(!confirm('Удалить комнату и все результаты? Их нельзя будет восстановить.'))return;
  await api('delete');history.replaceState(null,'',base());route();await render();notice('Комната удалена.',true);
},e.currentTarget);
addEventListener('hashchange',()=>{route();task(render);});
route();task(render);
