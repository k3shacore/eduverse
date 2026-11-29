(function(){
const K='eduverse-token';
window.Api={
  token(){try{return localStorage.getItem(K)||''}catch(e){return ''}},
  setToken(t){try{localStorage.setItem(K,t)}catch(e){}},
  clear(){try{localStorage.removeItem(K)}catch(e){}},
  async call(path,o){
    o=o||{};const h={'Content-Type':'application/json'};
    if(this.token())h.Authorization='Bearer '+this.token();
    try{
      const r=await fetch(path,{method:o.method||'GET',headers:h,body:o.body?JSON.stringify(o.body):undefined});
      let data=null;try{data=await r.json()}catch(e){}
      return {ok:r.ok,status:r.status,data};
    }catch(e){return {ok:false,status:0,data:null}}
  }
};
})();
