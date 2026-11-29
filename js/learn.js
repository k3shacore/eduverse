(function(){
const $=id=>document.getElementById(id);
let lessons=[],me=null,view=null;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dirOf=id=>EDU_DIRECTIONS.find(d=>d.id===id);
const fin=s=>s==='done'||s==='skipped';
function prog(){return (me&&me.progress)||{}}
function filters(){
  const v=$('fd').value,g=$('fg').value;
  $('fd').innerHTML='<option value="">'+I18N.t('f.all')+'</option>'+EDU_DIRECTIONS.map(x=>`<option value="${x.id}">${x.name[I18N.lang]}</option>`).join('');
  $('fd').value=v;
  $('fg').innerHTML='<option value="">'+I18N.t('f.all')+'</option>'+[3,4,5,6,7,8,9,10,11].map(n=>`<option value="${n}">${n}</option>`).join('');
  $('fg').value=g;
}
function list(){
  const d=$('fd').value,g=+$('fg').value||0,p=prog(),dirs=EDU_DIRECTIONS.filter(x=>!d||x.id===d);
  let h=me?'':`<p class="note">${I18N.t('lp.login')} <a href="register.html">${I18N.t('tab.reg')}</a></p>`;
  dirs.forEach(dr=>{
    const all=lessons.filter(l=>l.dir===dr.id&&(!g||l.grade==null||l.grade===g));
    const done=all.filter(l=>fin(p[l.id])).length;
    h+=`<h2 class="dirh" style="--c:${dr.color}">${dr.name[I18N.lang]} <span>${done}/${all.length} ${I18N.t('lp.count')}</span></h2>`;
    const groups={};all.forEach(l=>{(groups[l.grade||0]=groups[l.grade||0]||[]).push(l)});
    Object.keys(groups).sort((a,b)=>a-b).forEach(k=>{
      const ls=groups[k];
      if(+k)h+=`<h3 class="gh">${k} ${I18N.t('lp.cls')}</h3>`;
      ls.forEach((l,i)=>{
        const st=p[l.id],open=i===0||fin(p[ls[i-1].id]);
        const label=st==='done'?I18N.t('lp.done'):st==='skipped'?I18N.t('lp.skipped'):open?I18N.t('lp.open'):I18N.t('lp.locked');
        h+=`<div class="node${!open&&!st?' locked':''}" style="--c:${dr.color}"><div class="nn">${st==='done'||st==='skipped'?'✓':i+1}</div>
        <div class="nb"><h3>${esc(l.title)}</h3><p>${esc(l.topic)} · <span class="st">${label}</span></p></div><div class="nacts">
        ${open||st?`<button class="btn btn--small" data-a="study" data-id="${l.id}" type="button">${st?I18N.t('lp.redo'):I18N.t('lp.start')}</button>`:''}
        ${st==='done'?'':`<button class="btn btn--small" data-a="skip" data-id="${l.id}" type="button">${I18N.t('lp.skip')}</button>`}</div></div>`;
      });
    });
  });
  $('list').innerHTML=h;
  $('list').querySelectorAll('button').forEach(b=>b.onclick=()=>begin(b.dataset.id,b.dataset.a));
}
function show(on){$('list').hidden=on;document.querySelector('.filters').hidden=on;$('topic').hidden=!on;if(on)$('topic').scrollIntoView({block:'start'})}
function back(){view=null;show(false);list()}
function begin(id,mode){
  if(!Api.token()){location.href='register.html';return}
  view={id,mode,ans:[]};show(true);
  mode==='study'?theory():quiz();
}
function theory(){
  const l=lessons.find(x=>x.id===view.id);
  $('topic').innerHTML=`<button class="btn btn--small" id="back" type="button">${I18N.t('lp.back')}</button>
  <h2>${esc(l.title)}</h2><p class="note">${esc(l.topic)} · ${I18N.t('learn.rus')}</p>
  <h3>${I18N.t('lp.theory')}</h3><p>${esc(l.theory)}</p><button class="btn btn--primary" id="go" type="button">${I18N.t('lp.toquiz')}</button>`;
  $('back').onclick=back;$('go').onclick=quiz;$('go').focus();
}
function quiz(){
  const l=lessons.find(x=>x.id===view.id);view.ans=l.qs.map(()=>-1);
  $('topic').innerHTML=`<button class="btn btn--small" id="back" type="button">${I18N.t('lp.back')}</button>
  <h2>${esc(l.title)}: ${I18N.t('lp.practice')}</h2>${view.mode==='skip'?`<p class="note">${I18N.t('lp.hint')}</p>`:''}
  ${l.qs.map((q,i)=>`<p class="q">${i+1}. ${esc(q.q)}</p><div class="duel__opts" data-q="${i}">${q.o.map((o,k)=>`<button class="opt" type="button" aria-pressed="false" data-k="${k}">${esc(o)}</button>`).join('')}</div>`).join('')}
  <p class="err" id="qerr" role="alert"></p><button class="btn btn--primary" id="chk" type="button">${I18N.t('lp.check')}</button>`;
  $('back').onclick=back;
  $('topic').querySelectorAll('.duel__opts').forEach(g=>g.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{
    view.ans[+g.dataset.q]=+b.dataset.k;
    g.querySelectorAll('.opt').forEach(x=>{x.classList.toggle('sel',x===b);x.setAttribute('aria-pressed',x===b)});
  }));
  $('chk').onclick=submit;
}
async function submit(){
  if(view.ans.some(a=>a<0)){$('qerr').textContent=I18N.t('lp.pick');return}
  $('chk').disabled=true;
  const r=await Api.call('/api/lesson',{method:'POST',body:{lesson_id:view.id,answers:view.ans,mode:view.mode}});
  if(r.status===401){Api.clear();location.href='register.html';return}
  if(!r.ok){$('chk').disabled=false;$('qerr').textContent=r.status===0?I18N.t('err.net'):((r.data&&r.data.error)||'');return}
  const d=r.data;await refresh();
  const l=lessons.find(x=>x.id===view.id);
  $('topic').innerHTML=`<h2>${d.passed?I18N.t('lp.pass'):I18N.t('lp.fail')}</h2>
  <p><strong>${I18N.t('lp.score').replace('{a}',d.score).replace('{b}',d.total)}</strong>${d.gained?' · '+I18N.t('lp.xp').replace('{n}',d.gained):''}</p>
  <ol class="rs">${l.qs.map((q,i)=>`<li class="${d.correct[i]?'okr':'badr'}">${esc(q.q)} — ${d.correct[i]?I18N.t('cab.ok'):I18N.t('cab.bad')}</li>`).join('')}</ol>
  <div class="nacts">${d.passed?'':`<button class="btn" id="again" type="button">${I18N.t('lp.again')}</button>`}<button class="btn btn--primary" id="back" type="button">${I18N.t('lp.back')}</button></div>`;
  $('back').onclick=back;if($('again'))$('again').onclick=()=>begin(view.id,view.mode);$('back').focus();
}
async function refresh(){if(Api.token()){const r=await Api.call('/api/me');if(r.ok)me=r.data;else if(r.status===401)Api.clear()}}
document.addEventListener('langchange',()=>{filters();if(!view)list()});
$('fd').addEventListener('change',list);$('fg').addEventListener('change',list);
(async()=>{
  I18N.apply();filters();
  const r=await Api.call('/api/lessons');
  if(!r.ok){$('list').innerHTML=`<p class="err">${I18N.t('err.net')}</p>`;return}
  lessons=r.data;await refresh();if(me&&me.profile&&me.profile.grade)$('fg').value=String(me.profile.grade);list();
})();
})();
