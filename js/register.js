(function(){
const $=id=>document.getElementById(id);let mode='reg',busy=false;
function fill(){
  const L=I18N.lang,g=$('grade'),d=$('dir'),g0=g.value,d0=d.value;
  g.innerHTML='<option value="">'+I18N.t('reg.choose')+'</option>'+[3,4,5,6,7,8,9,10,11].map(n=>`<option value="${n}">${n}</option>`).join('');
  d.innerHTML='<option value="">'+I18N.t('reg.choose')+'</option>'+EDU_DIRECTIONS.map(x=>`<option value="${x.id}">${x.name[L]} — ${x.desc[L]}</option>`).join('');
  g.value=g0;d.value=d0;
  $('submit').textContent=I18N.t(mode==='reg'?'reg.submit':'login.submit');
}
function clear(){document.querySelectorAll('.field').forEach(f=>{f.classList.remove('bad');const e=f.querySelector('.err');if(e)e.textContent=''});$('formerr').textContent=''}
function err(f,k){const el=document.querySelector(`[data-f="${f}"]`);el.classList.add('bad');el.querySelector('.err').textContent=I18N.t(k)}
function setMode(m){
  mode=m;$('regonly').hidden=m!=='reg';
  $('t-reg').classList.toggle('on',m==='reg');$('t-login').classList.toggle('on',m==='login');
  $('t-reg').setAttribute('aria-selected',m==='reg');$('t-login').setAttribute('aria-selected',m==='login');
  $('pass').autocomplete=m==='reg'?'new-password':'current-password';
  $('name').closest('.field').hidden=m!=='reg';
  fill();clear();
}
$('t-reg').onclick=()=>setMode('reg');$('t-login').onclick=()=>setMode('login');
$('form').addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;clear();let ok=true;
  const name=$('name').value.trim(),email=$('email').value.trim(),pass=$('pass').value;
  if(mode==='reg'&&name.length<2){err('name','err.name');ok=false}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){err('email','err.email');ok=false}
  if(pass.length<6){err('pass','err.pass');ok=false}
  if(mode==='reg'){if(!$('grade').value){err('grade','err.grade');ok=false}if(!$('dir').value){err('dir','err.dir');ok=false}}
  if(!ok){const b=document.querySelector('.field.bad input,.field.bad select');if(b)b.focus();return}
  busy=true;$('submit').disabled=true;
  const body=mode==='reg'?{name,email,password:pass,grade:+$('grade').value,direction:$('dir').value,lang:$('ulang').value,publicRating:$('pub').checked}:{email,password:pass};
  const r=await Api.call(mode==='reg'?'/api/register':'/api/login',{method:'POST',body});
  busy=false;$('submit').disabled=false;
  if(!r.ok){
    if(r.status===0)$('formerr').textContent=I18N.t('err.net');
    else if(r.status===409)err('email','err.exists');
    else if(r.status===401)err('pass','err.cred');
    else $('formerr').textContent=(r.data&&r.data.error)||I18N.t('err.net');
    return;
  }
  Api.setToken(r.data.token);
  if(mode==='reg')I18N.set($('ulang').value);
  location.href='cabinet.html';
});
document.addEventListener('langchange',fill);
$('ulang').value=I18N.lang;
I18N.apply();setMode('reg');
})();
