/* Sincronização criptografada pelo Google Drive da própria Sarah (pasta oculta do app).
   Os dados são cifrados no aparelho (AES-GCM 256, chave derivada da senha com PBKDF2) antes de subir. */
const SYNC = (()=>{
  const CLIENT_ID = window.SYNC_CLIENT_ID || '';
  const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
  const FILE = 'sarah-cirilo-psi.enc';
  let token = null, tokenExp = 0, tc = null, fileId = null, timer = null;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
  const ub64 = s => Uint8Array.from(atob(s), c=>c.charCodeAt(0));

  async function key(pass, salt){
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:250000, hash:'SHA-256'}, base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
  }
  async function seal(obj, pass){
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({name:'AES-GCM', iv}, await key(pass, salt), enc.encode(JSON.stringify(obj)));
    return JSON.stringify({v:1, salt:b64(salt), iv:b64(iv), ct:b64(ct)});
  }
  async function open(txt, pass){
    const p = JSON.parse(txt);
    const pt = await crypto.subtle.decrypt({name:'AES-GCM', iv:ub64(p.iv)}, await key(pass, ub64(p.salt)), ub64(p.ct));
    return JSON.parse(dec.decode(pt));
  }
  function loadGis(){ return new Promise((res,rej)=>{ if(window.google?.accounts?.oauth2) return res(); const s=document.createElement('script'); s.src='https://accounts.google.com/gsi/client'; s.onload=res; s.onerror=()=>rej(new Error('Sem internet')); document.head.appendChild(s); }); }
  async function getToken(interactive){
    if(token && Date.now() < tokenExp-60000) return token;
    if(!CLIENT_ID) throw new Error('Sincronização ainda não configurada');
    await loadGis();
    return new Promise((res,rej)=>{
      tc = google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID, scope:SCOPE, login_hint:localStorage.getItem('scp_sync_email')||undefined,
        callback:r=>{ if(r.error) return rej(new Error(r.error)); token=r.access_token; tokenExp=Date.now()+r.expires_in*1000; res(token); }});
      tc.requestAccessToken({prompt: interactive ? 'consent' : ''});
    });
  }
  async function api(url, opt={}){
    const t = await getToken(false);
    const r = await fetch(url, Object.assign({}, opt, {headers:Object.assign({Authorization:'Bearer '+t}, opt.headers||{})}));
    if(!r.ok) throw new Error('Drive '+r.status);
    return r;
  }
  async function findFile(){
    if(fileId) return fileId;
    const r = await api('https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,modifiedTime)&q='+encodeURIComponent("name='"+FILE+"'"));
    const j = await r.json(); fileId = j.files?.[0]?.id || null; return fileId;
  }
  async function download(){ const id = await findFile(); if(!id) return null; const r = await api('https://www.googleapis.com/drive/v3/files/'+id+'?alt=media'); return r.text(); }
  async function upload(txt){
    const id = await findFile();
    const meta = id ? {} : {name:FILE, parents:['appDataFolder']};
    const bd = 'scp'+Math.random().toString(36).slice(2);
    const body = '--'+bd+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+bd+'\r\nContent-Type: application/octet-stream\r\n\r\n'+txt+'\r\n--'+bd+'--';
    const url = id ? 'https://www.googleapis.com/upload/drive/v3/files/'+id+'?uploadType=multipart' : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
    const r = await api(url, {method: id?'PATCH':'POST', headers:{'Content-Type':'multipart/related; boundary='+bd}, body});
    const j = await r.json(); fileId = j.id || fileId;
  }
  const pass = () => sessionStorage.getItem('scp_sync_pass');

  /* Junta dados: registros com id ficam com a versão mais recente (campo upd). */
  function merge(a, b){
    const out = Object.assign({}, a, b);
    for(const k of Object.keys(out)){
      if(Array.isArray(a?.[k]) && Array.isArray(b?.[k])){
        const m = new Map();
        for(const x of [...a[k], ...b[k]]){ const id = x && x.id; if(!id){ continue; } const o = m.get(id); if(!o || (x.upd||0) >= (o.upd||0)) m.set(id, x); }
        const noId = [...a[k], ...b[k]].filter(x=>!(x && x.id));
        out[k] = [...m.values(), ...(noId.length ? [...new Set(noId.map(JSON.stringify))].map(s=>JSON.parse(s)) : [])].filter(x=>!x.del);
        out[k+'_del'] = undefined;
      } else if(a?.[k] && b?.[k] && typeof a[k]==='object' && !Array.isArray(a[k])){
        out[k] = ((b._ts||0) >= (a._ts||0)) ? Object.assign({}, a[k], b[k]) : Object.assign({}, b[k], a[k]);
      }
    }
    out._ts = Math.max(a?._ts||0, b?._ts||0);
    return out;
  }
  async function syncNow(local){
    const p = pass(); if(!p) throw new Error('Digite a senha da sincronização');
    const remoteTxt = await download();
    let merged = local;
    if(remoteTxt){ const remote = await open(remoteTxt, p); merged = merge(remote, local); }
    await upload(await seal(merged, p));
    localStorage.setItem('scp_sync_last', new Date().toISOString());
    return merged;
  }
  async function connect(email, password){
    localStorage.setItem('scp_sync_email', email||''); sessionStorage.setItem('scp_sync_pass', password);
    await getToken(true);
    const remoteTxt = await download();
    if(remoteTxt){ try{ await open(remoteTxt, password); }catch(e){ sessionStorage.removeItem('scp_sync_pass'); throw new Error('Senha da sincronização incorreta'); } }
    localStorage.setItem('scp_sync_on','1');
  }
  /* Esqueceu a senha: apaga a cópia trancada no Drive e recomeça com senha nova, a partir dos dados deste aparelho. */
  async function reset(email, password, local){
    localStorage.setItem('scp_sync_email', email||'');
    await getToken(true);
    const id = await findFile();
    if(id){ await api('https://www.googleapis.com/drive/v3/files/'+id, {method:'DELETE'}); fileId=null; }
    sessionStorage.setItem('scp_sync_pass', password);
    await upload(await seal(local, password));
    localStorage.setItem('scp_sync_on','1'); localStorage.setItem('scp_sync_last', new Date().toISOString());
  }
  /* Prova de que é a conta Google da Sarah: o arquivo do app só existe na pasta oculta do Drive dela. */
  async function proveOwner(){ await getToken(true); fileId=null; return !!(await findFile()); }
  function disconnect(){ localStorage.removeItem('scp_sync_on'); sessionStorage.removeItem('scp_sync_pass'); token=null; fileId=null; if(token && window.google) google.accounts.oauth2.revoke(token); }
  function schedule(fn){ clearTimeout(timer); timer = setTimeout(fn, 4000); }
  return {connect, reset, proveOwner, disconnect, syncNow, schedule, on:()=>localStorage.getItem('scp_sync_on')==='1', hasPass:()=>!!pass(), setPass:p=>sessionStorage.setItem('scp_sync_pass',p), last:()=>localStorage.getItem('scp_sync_last'), configured:()=>!!CLIENT_ID};
})();
