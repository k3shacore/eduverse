(function(){
const root=document.getElementById('cab');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let me=null,lessons=[],board=[];
function need(){root.innerHTML=`<p>${I18N.t('cab.need')}</p><a class="btn btn--primary" href="register.html">${I18N.t('tab.reg')}</a>`}
function render(){
  if(!me){need();return}
  const L=I18N.lang,p=me.profile,pr=me.progress||{},fin=s=>s==='done'||s==='skipped';
  const dir=EDU_DIRECTIONS.find(d=>d.id===p.direction);
  const pct=Math.max(0,Math.min(100,(p.xp-p.from)/(p.to-p.from)*100));
  const doneN=Object.values(pr).filter(s=>s==='done').length;
  const full=EDU_DIRECTIONS.some(d=>{const ls=lessons.filter(l=>l.dir===d.id&&(l.grade==null||l.grade===p.grade));return ls.length&&ls.every(l=>fin(pr[l.id]))});
  const ach=[];if(doneN>=1)ach.push('b1');if(doneN>=3)ach.push('b2');if(p.level>=1)ach.push('b3');if(full)ach.push('b4');
  const title=id=>{const l=lessons.find(x=>x.id===id);return l?l.title:id};
  root.className='cab';
  root.innerHTML=`<div class="cab-head"><div><h1>${I18N.t('cab.hello').replace('{n}',esc(p.name))}</h1>
  <p class="note">${I18N.t('cab.grade')}: ${p.grade} · ${I18N.t('cab.dir')}: ${dir?dir.name[L]:''}</p></div>
  <button class="btn btn--small" id="out" type="button">${I18N.t('cab.logout')}</button></div>
  <div class="stats"><div><b>${p.xp}</b><span>${I18N.t('cab.xp')}</span></div><div><b>${p.level}</b><span>${I18N.t('cab.level')}</span></div></div>
  <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${p.to-p.from}" aria-valuenow="${p.xp-p.from}"><i style="width:${pct}%"></i></div>
  <p class="note">${p.left} XP ${I18N.t('cab.next')}</p>
  <h2>${I18N.t('cab.path')}</h2><div class="chips">${EDU_DIRECTIONS.map(d=>{const ls=lessons.filter(l=>l.dir===d.id&&(l.grade==null||l.grade===p.grade));return `<a href="learn.html">${d.name[L]}: ${ls.filter(l=>fin(pr[l.id])).length}/${ls.length}</a>`}).join('')}</div>
  <h2>${I18N.t('cab.ach')}</h2>${ach.length?`<div class="badges">${ach.map(a=>`<span class="badge">${I18N.t(a)}</span>`).join('')}</div>`:`<p class="note">${I18N.t('cab.noach')}</p>`}
  <h2>${I18N.t('cab.hist')}</h2>${me.history.length?`<ul>${me.history.slice(0,8).map(h=>`<li>${esc(title(h.subject_id))} — ${I18N.t(h.correct?'cab.ok':'cab.bad')}, ${esc(String(h.created).slice(0,10))}</li>`).join('')}</ul>`:`<p class="note">${I18N.t('cab.nohist')}</p>`}
  <h2>${I18N.t('cab.board')}</h2>${board.length?`<ol>${board.slice(0,10).map(b=>`<li>${esc(b.name)} — ${b.xp} XP, ${I18N.t('cab.lvl')} ${b.level}</li>`).join('')}</ol>`:`<p class="note">${I18N.t('cab.noboard')}</p>`}
  <h2>${I18N.t('cab.comp')}</h2><ul><li>${I18N.t('cab.c1')}</li><li>${I18N.t('cab.c2')}</li></ul>`;
  document.getElementById('out').onclick=()=>{Api.clear();location.href='index.html'};
}
document.addEventListener('langchange',render);
(async()=>{
  I18N.apply();
  if(!Api.token()){need();return}
  const [a,b,c]=await Promise.all([Api.call('/api/me'),Api.call('/api/lessons'),Api.call('/api/leaderboard')]);
  if(a.status===401){Api.clear();need();return}
  if(!a.ok){root.innerHTML=`<p class="err">${I18N.t('err.net')}</p>`;return}
  me=a.data;lessons=b.ok?b.data:[];board=c.ok?c.data:[];render();
})();
})();
