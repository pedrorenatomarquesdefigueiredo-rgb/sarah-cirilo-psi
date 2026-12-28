/* Sarah Cirilo Psi — gestão do consultório. Dados no aparelho (localStorage) e, se ativada, sincronização criptografada no Google Drive da própria Sarah. */
'use strict';
const KEY = 'scpsi_v1';
const MOEDAS = ['BRL','USD','EUR','GBP','JPY','CAD','AUD','CHF','CNY'];
const SIMB = {BRL:'R$',USD:'US$',EUR:'€',GBP:'£',JPY:'¥',CAD:'C$',AUD:'A$',CHF:'CHF',CNY:'元'};
const PTAX = ['USD','EUR','GBP','JPY','CAD','AUD','CHF','DKK','NOK','SEK'];
const PLATAFORMAS = ['Google Meet','Zoom','Teams','WhatsApp','Presencial','Outro'];
const FORMAS = ['Pix','Transferência','PayPal','Wise','Cartão','Dinheiro','Outro'];
const DESP_TIPOS = {
  'Zoom':'fixo','CRP (anuidade)':'fixo','Designer de posts':'fixo','Educação continuada':'fixo','Associações':'fixo',
  'Aluguel':'fixo','Internet':'fixo','Impulsionamento':'fixo','Água':'fixo','Luz':'fixo','Telefone':'fixo','Supervisão':'fixo',
  'Material de escritório':'variavel','Mimos':'variavel','Vestimentas':'variavel','Congressos':'variavel','Livros/cursos':'variavel','Outros':'variavel'
};
const DEF = {
  config:{nome:'Sarah Cirilo', crp:'CRP 06/111116', pinHash:'', logo:'', duracao:50, inicio:'08:00', fim:'18:00', almoco:'12:00-14:00', admBlocos:'07:00-08:00,18:00-19:00'},
  plano:{lucro:10000, custosManual:'', dias:5, sessoesDia:8, valor:40, moeda:'USD', semanas:4, hAtend:8, hAdm:2, hConteudo:0,
    cenarios:[{n:'Agenda inicial',c:40,v:40},{n:'Agenda realista',c:30,v:60},{n:'Agenda intermediária',c:20,v:60},{n:'Agenda ideal',c:10,v:80}]},
  pacientes:[], sessoes:[], despesas:[], rates:{}
};
let D = load();
let VIEW = 'painel', WEEK0 = mondayOf(new Date());

function load(){ try{ const d = JSON.parse(localStorage.getItem(KEY)); if(d) return Object.assign(structuredClone(DEF), d, {config:Object.assign({},DEF.config,d.config), plano:Object.assign({},DEF.plano,d.plano)}); }catch(e){} return structuredClone(DEF); }
const COLS=['pacientes','sessoes','despesas'];
let SNAP=null;
function snapOf(d){ const m={}; COLS.forEach(k=>(d[k]||[]).forEach(x=>m[k+':'+x.id]=JSON.stringify(Object.assign({},x,{upd:0})))); m._cfg=JSON.stringify([d.config,d.plano]); return m; }
function stamp(){ /* marca alterações e exclusões para a sincronização */
  const now=Date.now(); if(!SNAP) SNAP=snapOf(load()); D._del=D._del||{};
  COLS.forEach(k=>(D[k]||[]).forEach(x=>{ if(SNAP[k+':'+x.id]!==JSON.stringify(Object.assign({},x,{upd:0}))) x.upd=now; }));
  const cur=new Set(); COLS.forEach(k=>(D[k]||[]).forEach(x=>cur.add(k+':'+x.id)));
  Object.keys(SNAP).forEach(k=>{ if(k!=='_cfg' && !cur.has(k)) D._del[k]=now; });
  if(SNAP._cfg!==JSON.stringify([D.config,D.plano])) D._cfgTs=now;
  SNAP=snapOf(D); }
function save(skipSync){ try{ stamp(); localStorage.setItem(KEY, JSON.stringify(D)); }catch(e){ alert('Memória do aparelho cheia. Faça um backup e apague dados antigos.'); } if(!skipSync && typeof SYNC!=='undefined' && SYNC.on()) SYNC.schedule(runSync); }
function mergeData(a,b){ const out=Object.assign({},a,b); const del=Object.assign({},a._del||{},b._del||{});
  COLS.forEach(k=>{ const m=new Map(); [...(a[k]||[]),...(b[k]||[])].forEach(x=>{ const o=m.get(x.id); if(!o||(x.upd||0)>=(o.upd||0)) m.set(x.id,x); });
    out[k]=[...m.values()].filter(x=>!(del[k+':'+x.id] && del[k+':'+x.id]>=(x.upd||0))); });
  const newer=(b._cfgTs||0)>=(a._cfgTs||0)?b:a; out.config=newer.config; out.plano=newer.plano; out._cfgTs=Math.max(a._cfgTs||0,b._cfgTs||0);
  out.rates=Object.assign({},a.rates||{},b.rates||{}); out._del=del; return out; }
let SYNCING=false;
async function runSync(manual){ if(SYNCING) return; if(!SYNC.hasPass()){ if(manual) toast('Digite a senha da sincronização em Ajustes.'); return; }
  SYNCING=true; try{ stamp(); const m=await SYNC.syncNow(D); D=Object.assign(structuredClone(DEF),m); SNAP=snapOf(D); localStorage.setItem(KEY,JSON.stringify(D)); applyLogo(); if(manual||VIEW==='config') render(); if(manual) toast('Sincronizado.'); }
  catch(e){ if(manual) toast('Não sincronizou: '+e.message); } finally{ SYNCING=false; } }
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const esc = s => String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = parseFloat(String(v).replace(',','.')); return isNaN(n)?0:n; };
const brl = v => (v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const cur = (v,m) => (SIMB[m]||m)+' '+(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const iso = d => { const x=new Date(d); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); };
const today = () => iso(new Date());
const ym = d => String(d||'').slice(0,7);
const brDate = s => s ? s.split('-').reverse().join('/') : '';
function mondayOf(d){ const x=new Date(d); x.setHours(0,0,0,0); const k=(x.getDay()+6)%7; x.setDate(x.getDate()-k); return x; }
function addDays(d,n){ const x=new Date(d); x.setDate(x.getDate()+n); return x; }
const DIAS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
function toast(t){ const el=$('#toast'); el.textContent=t; el.classList.remove('hidden'); clearTimeout(toast.t); toast.t=setTimeout(()=>el.classList.add('hidden'),2500); }
function openModal(html){ $('#sheet').innerHTML=html; $('#modal').classList.remove('hidden'); }
function closeModal(){ $('#modal').classList.add('hidden'); }
$('#modal').addEventListener('click', e=>{ if(e.target.id==='modal') closeModal(); });
const pac = id => D.pacientes.find(p=>p.id===id) || {nome:'(paciente removido)', moeda:'BRL'};
const val = id => { const el=document.getElementById(id); if(!el) return ''; return el.type==='checkbox'? el.checked : el.value; };
const opts = (arr,sel) => arr.map(o=>`<option ${o===sel?'selected':''}>${esc(o)}</option>`).join('');

/* ---------- Câmbio (Banco Central PTAX, compra) ---------- */
function mdY(d){ const [y,m,dd]=d.split('-'); return `${m}-${dd}-${y}`; }
async function ptaxPeriodo(moeda, ini, fim){
  const u = `https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?@moeda='${moeda}'&@dataInicial='${mdY(ini)}'&@dataFinalCotacao='${mdY(fim)}'&$format=json`;
  const r = await fetch(u); const j = await r.json(); const v=(j.value||[]); if(!v.length) return null;
  const f = v.filter(x=>x.tipoBoletim==='Fechamento'); const last=(f.length?f:v)[ (f.length?f:v).length-1 ];
  return {taxa:last.cotacaoCompra, data:String(last.dataHoraCotacao).slice(0,10)};
}
async function rate(moeda, data){
  if(moeda==='BRL') return {taxa:1,data,fonte:'BRL'};
  data = data || today(); const k = moeda+'|'+data;
  if(D.rates[k]) return D.rates[k];
  let res=null;
  try{
    if(PTAX.includes(moeda)) { res = await ptaxPeriodo(moeda, iso(addDays(new Date(data+'T12:00'),-7)), data); if(res) res.fonte='Banco Central (PTAX compra)'; }
    else { const r = await fetch(`https://api.frankfurter.dev/v1/${data>today()?'latest':data}?from=${moeda}&to=BRL`); const j=await r.json(); if(j.rates&&j.rates.BRL) res={taxa:j.rates.BRL,data:j.date,fonte:'Frankfurter (BCE)'}; }
  }catch(e){ res=null; }
  if(res){ D.rates[k]=res; save(); }
  return res;
}
/* Carnê-Leão: rendimento do exterior convertido pela cotação de compra do dólar (BCB) do último dia útil da 1ª quinzena do mês anterior ao recebimento. */
async function rateCarne(moeda, dataPg){
  if(moeda==='BRL') return {taxa:1};
  const d=new Date(dataPg+'T12:00'); const p=new Date(d.getFullYear(), d.getMonth()-1, 1);
  const ini=iso(p), fim=iso(new Date(p.getFullYear(),p.getMonth(),15)); const k='CL|'+moeda+'|'+ini;
  if(D.rates[k]) return D.rates[k];
  let res=null;
  try{ if(PTAX.includes(moeda)) res=await ptaxPeriodo(moeda,ini,fim); else { const usd=await ptaxPeriodo('USD',ini,fim); const r=await fetch(`https://api.frankfurter.dev/v1/${usd.data}?from=${moeda}&to=USD`); const j=await r.json(); res={taxa:usd.taxa*j.rates.USD,data:usd.data}; } }catch(e){ res=null; }
  if(res){ D.rates[k]=res; save(); }
  return res;
}

/* ---------- PIN ---------- */
async function sha(t){ const b=await crypto.subtle.digest('SHA-256', new TextEncoder().encode('scpsi:'+t)); return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''); }
function lockIfNeeded(){ if(D.config.pinHash){ $('#lock').classList.remove('hidden'); $('#pinInput').focus(); } }
$('#pinBtn').onclick = async ()=>{ if(await sha($('#pinInput').value)===D.config.pinHash){ $('#lock').classList.add('hidden'); $('#pinInput').value=''; } else $('#pinMsg').textContent='PIN incorreto.'; };
$('#pinForgot').onclick = async ()=>{
  if(!SYNC.configured()) return $('#pinMsg').textContent='Sem sincronização configurada: peça ajuda para limpar os dados do site.';
  if(!confirm('Para tirar o PIN, entre com a conta Google da sincronização. Continuar?')) return;
  try{ if(await SYNC.proveOwner()){ D.config.pinHash=''; save(); $('#lock').classList.add('hidden'); toast('PIN removido. Crie um novo em Ajustes.'); } else $('#pinMsg').textContent='Essa conta Google não tem os dados do app.'; }catch(err){ $('#pinMsg').textContent='Não deu certo: '+err.message; }
};
$('#pinInput').addEventListener('keydown', e=>{ if(e.key==='Enter') $('#pinBtn').click(); });

function applyLogo(){ document.querySelectorAll('.logoImg').forEach(i=>i.src = D.config.logo || 'icon-192.png'); }

/* ---------- Navegação ---------- */
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>go(b.dataset.v));
function go(v){ VIEW=v; document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===v)); render(); window.scrollTo(0,0); }
function render(){ const f={painel,agenda,pacientes,financeiro,carne,plano,links,config}[VIEW]; $('#view').innerHTML=f(); bind(); }
function bind(){ document.querySelectorAll('[data-act]').forEach(el=>el.onclick=e=>{ e.preventDefault(); ACT[el.dataset.act](el.dataset.id, el); }); }

/* ---------- Cálculos ---------- */
function sessBRL(s){ return s.pago ? (s.valorBRL || (s.moeda==='BRL'?num(s.valor):0)) : 0; }
function despesasMes(m){
  const out=[];
  D.despesas.forEach(d=>{ if(d.recorrente){ if(ym(d.data)<=m) out.push(Object.assign({},d,{pagoMes:(d.pagosMeses||[]).includes(m), mes:m})); } else if(ym(d.data)===m) out.push(Object.assign({},d,{pagoMes:d.pago, mes:m})); });
  return out;
}
function custosFixosMensais(){ return D.despesas.filter(d=>d.recorrente && d.categoria==='fixo').reduce((a,d)=>a+num(d.valor),0); }
function metaMensal(){ const p=D.plano; const custos = p.custosManual!==''? num(p.custosManual) : custosFixosMensais(); return {custos, lucro:num(p.lucro), meta:custos+num(p.lucro)}; }

/* ---------- Telas ---------- */
function sessCard(s){
  const p=pac(s.pacienteId); const link=s.link||p.link||''; const st={agendada:'',realizada:'ok',falta:'no',cancelada:'no'}[s.status]||'';
  return `<div class="item"><div class="row between"><div><b>${esc(s.hora)}</b> · ${esc(p.nome)} <span class="tag ${st}">${esc(s.status)}</span> ${s.pago?'<span class="tag ok">pago</span>':'<span class="tag wa">a receber</span>'}</div>
  <div class="muted">${cur(num(s.valor),s.moeda)}${s.moeda!=='BRL'&&s.valorBRL?' · '+brl(s.valorBRL):''}</div></div>
  <div class="row" style="margin-top:6px">${link?`<a class="btn sm sage" href="${esc(link)}" target="_blank" rel="noopener">Entrar (${esc(s.plataforma||p.plataforma||'link')})</a>`:''}
  ${p.whats?`<a class="btn sm alt" href="https://wa.me/${esc(String(p.whats).replace(/\D/g,''))}" target="_blank" rel="noopener">WhatsApp</a>`:''}
  <a class="btn sm alt" href="${gcal(s)}" target="_blank" rel="noopener">Google Agenda</a>
  <button class="btn sm alt" data-act="ics" data-id="${s.id}">Lembrete .ics</button>
  <button class="btn sm" data-act="editSess" data-id="${s.id}">Notas e pagamento</button></div></div>`;
}
function painel(){
  const m=ym(today()); const hoje=D.sessoes.filter(s=>s.data===today()).sort((a,b)=>a.hora.localeCompare(b.hora));
  const sm=D.sessoes.filter(s=>ym(s.pago?(s.dataPg||s.data):s.data)===m);
  const rec=sm.filter(s=>s.pago).reduce((a,s)=>a+sessBRL(s),0);
  const aRec=D.sessoes.filter(s=>!s.pago && s.status==='realizada').length;
  const desp=despesasMes(m).reduce((a,d)=>a+num(d.valor),0);
  const {meta}=metaMensal(); const pct=meta?Math.min(100,Math.round((rec-desp>0?rec:rec)/meta*100)):0;
  const ativos=D.pacientes.filter(p=>p.status!=='alta').length;
  return `<h2>Olá, ${esc(D.config.nome.split(' ')[0])}</h2>
  <div class="grid"><div class="kpi"><span>Recebido no mês</span><b>${brl(rec)}</b></div><div class="kpi"><span>Despesas do mês</span><b>${brl(desp)}</b></div>
  <div class="kpi"><span>Lucro do mês</span><b>${brl(rec-desp)}</b></div><div class="kpi"><span>Pacientes ativos</span><b>${ativos}</b></div></div>
  <div class="card" style="margin-top:12px"><div class="row between"><b>Meta do mês</b><span class="muted">${brl(rec)} de ${brl(meta)}</span></div><div class="bar" style="margin-top:8px"><i style="width:${pct}%"></i></div>
  ${aRec?`<p class="muted">${aRec} sessão(ões) realizada(s) ainda a receber.</p>`:''}</div>
  <div class="card"><div class="row between"><h3 style="margin:0">Hoje</h3><button class="btn sm" data-act="newSess">+ Sessão</button></div>
  ${hoje.length?hoje.map(sessCard).join(''):'<p class="muted">Nenhuma sessão hoje.</p>'}</div>
  <div class="row"><button class="btn alt" data-act="newPac">+ Paciente</button><button class="btn alt" data-act="newDesp">+ Despesa</button><button class="btn alt" data-act="goCarne">Carnê-Leão do mês</button></div>`;
}
function agenda(){
  const dias=[0,1,2,3,4,5,6].map(i=>addDays(WEEK0,i));
  return `<div class="row between"><h2>Agenda</h2><button class="btn" data-act="newSess">+ Nova sessão</button></div>
  <div class="row"><button class="btn sm alt" data-act="wk" data-id="-7">‹ Semana anterior</button><button class="btn sm alt" data-act="wk" data-id="0">Esta semana</button><button class="btn sm alt" data-act="wk" data-id="7">Próxima ›</button></div>
  <p class="muted">Toque em "Google Agenda" para salvar a sessão no seu Google Agenda com o link da sala. O Google avisa conforme a notificação padrão da sua agenda; o arquivo .ics já vem com lembrete de 30 minutos.</p>
  ${dias.map(d=>{ const ds=iso(d); const ss=D.sessoes.filter(s=>s.data===ds).sort((a,b)=>a.hora.localeCompare(b.hora));
    if(!ss.length && (d.getDay()===0||d.getDay()===6)) return '';
    return `<div class="card"><h3 style="margin-top:0">${DIAS[d.getDay()]} ${brDate(ds)}</h3>${ss.length?ss.map(sessCard).join(''):'<p class="muted">Livre.</p>'}</div>`; }).join('')}`;
}
function pacientes(){
  const q=(pacientes.q||'').toLowerCase(); const list=D.pacientes.filter(p=>!q||p.nome.toLowerCase().includes(q)).sort((a,b)=>a.nome.localeCompare(b.nome));
  return `<div class="row between"><h2>Pacientes</h2><button class="btn" data-act="newPac">+ Novo paciente</button></div>
  <input id="pq" placeholder="Buscar paciente" value="${esc(pacientes.q||'')}" oninput="pacientes.q=this.value;render();this.focus&&setTimeout(()=>{const e=document.getElementById('pq');e.focus();e.setSelectionRange(e.value.length,e.value.length)},0)">
  <div class="card" style="margin-top:10px">${list.length?list.map(p=>`<div class="item row between"><div><b>${esc(p.nome)}</b> <span class="tag ${p.status==='alta'?'no':(p.status==='avulso'?'wa':'ok')}">${esc(p.status||'ativo')}</span><div class="muted">${esc(p.pais||'')} · ${cur(num(p.valor),p.moeda)} por sessão · ${esc(p.plataforma||'')}</div></div>
  <div class="row"><button class="btn sm alt" data-act="verPac" data-id="${p.id}">Ficha</button><button class="btn sm" data-act="editPac" data-id="${p.id}">Editar</button></div></div>`).join(''):'<p class="muted">Nenhum paciente ainda.</p>'}</div>`;
}
function financeiro(){
  const m=financeiro.m||ym(today());
  const pg=D.sessoes.filter(s=>s.pago && ym(s.dataPg||s.data)===m).sort((a,b)=>(a.dataPg||a.data).localeCompare(b.dataPg||b.data));
  const pend=D.sessoes.filter(s=>!s.pago && s.status==='realizada');
  const ds=despesasMes(m); const tr=pg.reduce((a,s)=>a+sessBRL(s),0), td=ds.reduce((a,d)=>a+num(d.valor),0);
  const porMoeda={}; pg.forEach(s=>porMoeda[s.moeda]=(porMoeda[s.moeda]||0)+num(s.valor));
  return `<div class="row between"><h2>Financeiro</h2><input type="month" id="fm" value="${m}" style="max-width:170px" onchange="financeiro.m=this.value;render()"></div>
  <div class="grid"><div class="kpi"><span>Recebido</span><b>${brl(tr)}</b></div><div class="kpi"><span>Despesas</span><b>${brl(td)}</b></div><div class="kpi"><span>Lucro</span><b>${brl(tr-td)}</b></div><div class="kpi"><span>A receber</span><b>${pend.length} sessão(ões)</b></div></div>
  <p class="muted">Por moeda: ${Object.keys(porMoeda).map(k=>cur(porMoeda[k],k)).join(' · ')||'—'}</p>
  <div class="card"><h3 style="margin-top:0">Pagamentos recebidos</h3>${pg.length?`<table><tr><th>Data</th><th>Paciente</th><th>Valor</th><th>Em R$</th><th>Forma</th></tr>${pg.map(s=>`<tr><td>${brDate(s.dataPg||s.data)}</td><td>${esc(pac(s.pacienteId).nome)}</td><td>${cur(num(s.valor),s.moeda)}</td><td>${brl(sessBRL(s))}</td><td>${esc(s.forma||'')}</td></tr>`).join('')}</table>`:'<p class="muted">Nada recebido neste mês.</p>'}</div>
  ${pend.length?`<div class="card"><h3 style="margin-top:0">A receber</h3>${pend.map(s=>`<div class="item row between"><span>${brDate(s.data)} · ${esc(pac(s.pacienteId).nome)} · ${cur(num(s.valor),s.moeda)}</span><button class="btn sm" data-act="editSess" data-id="${s.id}">Registrar pagamento</button></div>`).join('')}</div>`:''}
  <div class="card"><div class="row between"><h3 style="margin:0">Despesas (CRP, água, luz, aluguel...)</h3><button class="btn sm" data-act="newDesp">+ Despesa</button></div>
  ${ds.length?`<table><tr><th>Despesa</th><th>Tipo</th><th>Valor</th><th>Status</th><th></th></tr>${ds.map(d=>`<tr><td>${esc(d.desc||d.tipo)}${d.recorrente?' <span class="tag">mensal</span>':''}${d.dedutivel?' <span class="tag ok">livro-caixa</span>':''}</td><td>${d.categoria==='fixo'?'Fixo':'Variável'}</td><td>${brl(num(d.valor))}</td><td><button class="btn sm ${d.pagoMes?'sage':'rose'}" data-act="pagarDesp" data-id="${d.id}">${d.pagoMes?'Pago':'Pagar'}</button></td><td><button class="btn sm alt" data-act="editDesp" data-id="${d.id}">Editar</button></td></tr>`).join('')}</table>`:'<p class="muted">Nenhuma despesa neste mês.</p>'}</div>`;
}
function carne(){
  const m=carne.m||ym(today());
  const pg=D.sessoes.filter(s=>s.pago && ym(s.dataPg||s.data)===m).sort((a,b)=>(a.dataPg||a.data).localeCompare(b.dataPg||b.data));
  const ded=despesasMes(m).filter(d=>d.dedutivel);
  const br=pg.filter(s=>s.moeda==='BRL'), ex=pg.filter(s=>s.moeda!=='BRL');
  const tBR=br.reduce((a,s)=>a+num(s.valor),0), tEX=ex.reduce((a,s)=>a+(s.valorCarne||0),0), tD=ded.reduce((a,d)=>a+num(d.valor),0);
  const falta=ex.filter(s=>!s.valorCarne).length;
  return `<div class="row between"><h2>Carnê-Leão</h2><input type="month" value="${m}" style="max-width:170px" onchange="carne.m=this.value;render()"></div>
  <p class="muted">Resumo para lançar no Carnê-Leão Web. Pacientes no Brasil: valor recebido em reais (emita o recibo no Receita Saúde, no app Receita Federal). Exterior: valor convertido pela cotação de compra do dólar do Banco Central do último dia útil da 1ª quinzena do mês anterior. Confira com seu contador.</p>
  <div class="grid"><div class="kpi"><span>Pessoa física no Brasil</span><b>${brl(tBR)}</b></div><div class="kpi"><span>Recebido do exterior</span><b>${brl(tEX)}</b></div><div class="kpi"><span>Livro-caixa (dedutíveis)</span><b>${brl(tD)}</b></div><div class="kpi"><span>Base estimada</span><b>${brl(Math.max(0,tBR+tEX-tD))}</b></div></div>
  ${falta?`<div class="card"><b>${falta} recebimento(s) do exterior sem conversão.</b> <button class="btn sm" data-act="calcCarne" data-id="${m}">Calcular cotações</button></div>`:''}
  <div class="card"><h3 style="margin-top:0">Rendimentos</h3>${pg.length?`<table><tr><th>Data</th><th>Pagador</th><th>CPF</th><th>Origem</th><th>Valor</th><th>R$ Carnê-Leão</th><th>Recibo</th></tr>${pg.map(s=>{const p=pac(s.pacienteId);return `<tr><td>${brDate(s.dataPg||s.data)}</td><td>${esc(p.pagador||p.nome)}</td><td>${esc(p.cpf||'')}</td><td>${s.moeda==='BRL'?'Brasil':'Exterior'}</td><td>${cur(num(s.valor),s.moeda)}</td><td>${s.moeda==='BRL'?brl(num(s.valor)):(s.valorCarne?brl(s.valorCarne):'—')}</td><td>${s.moeda==='BRL'?(s.recibo?'<span class="tag ok">emitido</span>':'<span class="tag wa">emitir</span>'):'—'}</td></tr>`}).join('')}</table>`:'<p class="muted">Nenhum recebimento neste mês.</p>'}</div>
  <div class="card"><h3 style="margin-top:0">Despesas de livro-caixa</h3>${ded.length?ded.map(d=>`<div class="item row between"><span>${esc(d.desc||d.tipo)}</span><b>${brl(num(d.valor))}</b></div>`).join(''):'<p class="muted">Marque "dedutível no livro-caixa" nas despesas (ex.: aluguel do consultório, CRP, água, luz, internet).</p>'}</div>
  <div class="row"><button class="btn" data-act="csvCarne" data-id="${m}">Baixar planilha (CSV)</button><a class="btn alt" href="https://cav.receita.fazenda.gov.br/eCAC/publico/login.aspx?sistema=10028" target="_blank" rel="noopener">Abrir Carnê-Leão Web</a></div>`;
}
function plano(){
  const p=D.plano; const {custos,lucro,meta}=metaMensal(); const r=p.moeda==='BRL'?1:(plano.taxa||0);
  const vBRL=num(p.valor)*r; const dia=num(p.valor)*num(p.sessoesDia), sem=dia*num(p.dias), mes=sem*num(p.semanas);
  const sessNec = vBRL? Math.ceil(meta/vBRL):0; const cliNec = num(p.semanas)? Math.ceil(sessNec/num(p.semanas)):0;
  const ativos=D.pacientes.filter(x=>x.status!=='alta'); 
  return `<h2>Planejamento</h2><p class="muted">Baseado nas aulas: custos + lucro desejado = quanto você precisa faturar. Depois, quantas horas, quantos pacientes e qual valor fecham essa conta.</p>
  <div class="card"><h3 style="margin-top:0">1. Custos e lucro desejado</h3><div class="f2">
  <div><label>Custos fixos por mês (R$) — vazio usa as despesas mensais fixas (${brl(custosFixosMensais())})</label><input id="pl_custos" value="${esc(p.custosManual)}" placeholder="${custosFixosMensais()}"></div>
  <div><label>Lucro desejado por mês (R$)</label><input id="pl_lucro" value="${esc(p.lucro)}"></div></div>
  <p><b>Meta mensal: ${brl(meta)}</b> <span class="muted">(${brl(custos)} de custos + ${brl(lucro)} de lucro)</span></p></div>
  <div class="card"><h3 style="margin-top:0">2. Horas de trabalho</h3><div class="f2">
  <div><label>Dias por semana</label><input id="pl_dias" value="${esc(p.dias)}"></div><div><label>Semanas por mês</label><input id="pl_semanas" value="${esc(p.semanas)}"></div>
  <div><label>Horas de atendimento por dia</label><input id="pl_hAtend" value="${esc(p.hAtend)}"></div><div><label>Horas de administrativo por dia</label><input id="pl_hAdm" value="${esc(p.hAdm)}"></div>
  <div><label>Horas de criação de conteúdo por dia</label><input id="pl_hConteudo" value="${esc(p.hConteudo)}"></div><div><label>Sessões por dia (50 min)</label><input id="pl_sessoesDia" value="${esc(p.sessoesDia)}"></div></div>
  <p class="muted">Total: ${num(p.hAtend)+num(p.hAdm)+num(p.hConteudo)} h por dia · ${(num(p.hAtend)+num(p.hAdm)+num(p.hConteudo))*num(p.dias)} h por semana.</p></div>
  <div class="card"><h3 style="margin-top:0">3. Valor da sessão e cálculo</h3><div class="f2">
  <div><label>Valor por sessão</label><input id="pl_valor" value="${esc(p.valor)}"></div><div><label>Moeda</label><select id="pl_moeda">${opts(MOEDAS,p.moeda)}</select></div></div>
  <p class="muted">${p.moeda==='BRL'?'':(r?`Cotação de hoje: 1 ${p.moeda} = ${brl(r)}`:'Buscando cotação...')}</p>
  <table><tr><th></th><th>${p.moeda}</th><th>Em R$</th></tr>
  <tr><td>Por dia</td><td>${cur(dia,p.moeda)}</td><td>${brl(dia*r)}</td></tr><tr><td>Por semana</td><td>${cur(sem,p.moeda)}</td><td>${brl(sem*r)}</td></tr><tr><td>Por mês</td><td>${cur(mes,p.moeda)}</td><td>${brl(mes*r)}</td></tr></table>
  <p><b>Para a meta de ${brl(meta)}:</b> ${sessNec} sessões no mês, cerca de ${cliNec} pacientes semanais a ${cur(num(p.valor),p.moeda)}.</p>
  <button class="btn" data-act="savePlano">Salvar e recalcular</button></div>
  <div class="card"><h3 style="margin-top:0">4. Agenda realista x agenda ideal</h3><p class="muted">Pacientes semanais, valor por sessão em ${p.moeda}. Edite os números.</p>
  <table><tr><th>Cenário</th><th>Pacientes</th><th>Valor</th><th>Por semana</th><th>Por mês (R$)</th><th>Meta</th></tr>
  ${p.cenarios.map((c,i)=>{ const ms=num(c.c)*num(c.v)*num(p.semanas)*r; return `<tr><td><input id="cn_n${i}" value="${esc(c.n)}"></td><td><input id="cn_c${i}" value="${esc(c.c)}" style="width:60px"></td><td><input id="cn_v${i}" value="${esc(c.v)}" style="width:70px"></td><td>${cur(num(c.c)*num(c.v),p.moeda)}</td><td>${brl(ms)}</td><td>${ms>=meta?'<span class="tag ok">cobre</span>':'<span class="tag no">falta '+brl(meta-ms)+'</span>'}</td></tr>`}).join('')}
  <tr><td><b>Hoje (real)</b></td><td>${ativos.length}</td><td colspan="2" class="muted">pacientes ativos</td><td>${brl(ativos.reduce((a,x)=>a+num(x.valor)*(x.moeda===p.moeda?r:(x.moeda==='BRL'?1:r)),0)*num(p.semanas))}</td><td class="muted">estimado</td></tr></table>
  <div class="row" style="margin-top:8px"><button class="btn sm" data-act="saveCen">Salvar cenários</button><button class="btn sm alt" data-act="addCen">+ Cenário</button></div></div>
  <div class="card"><h3 style="margin-top:0">5. Modelo de semana</h3><div class="f2">
  <div><label>Início do dia</label><input id="cf_inicio" type="time" value="${esc(D.config.inicio)}"></div><div><label>Fim do dia</label><input id="cf_fim" type="time" value="${esc(D.config.fim)}"></div>
  <div><label>Almoço (ex.: 12:00-14:00)</label><input id="cf_almoco" value="${esc(D.config.almoco)}"></div><div><label>Blocos de administrativo (ex.: 07:00-08:00,18:00-19:00)</label><input id="cf_adm" value="${esc(D.config.admBlocos)}"></div></div>
  <button class="btn sm" data-act="saveSemana" style="margin-top:8px">Atualizar modelo</button>${semanaModelo()}</div>`;
}
function toMin(h){ const [a,b]=String(h).split(':').map(Number); return a*60+(b||0); }
function fromMin(m){ return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); }
function semanaModelo(){
  const c=D.config, dur=num(c.duracao)||50; const ranges=s=>String(s||'').split(',').filter(Boolean).map(r=>r.split('-').map(toMin));
  const alm=ranges(c.almoco), adm=ranges(c.admBlocos); const slots=[]; adm.filter(a=>a[0]<toMin(c.inicio)).forEach(a=>slots.push(['a',fromMin(a[0])+'–'+fromMin(a[1])+' administrativo']));
  let t=toMin(c.inicio), end=toMin(c.fim);
  while(t+dur<=end){ const inA=alm.find(a=>t>=a[0]&&t<a[1]); const inD=adm.find(a=>t>=a[0]&&t<a[1]);
    if(inA){ slots.push(['l',fromMin(inA[0])+'–'+fromMin(inA[1])+' almoço']); t=inA[1]; continue; }
    if(inD){ slots.push(['a',fromMin(inD[0])+'–'+fromMin(inD[1])+' administrativo']); t=inD[1]; continue; }
    slots.push(['s',fromMin(t)+' sessão 50 min']); t+=60; }
  adm.filter(a=>a[0]>=end).forEach(a=>slots.push(['a',fromMin(a[0])+'–'+fromMin(a[1])+' administrativo']));
  const n=slots.filter(s=>s[0]==='s').length;
  return `<p class="muted">${n} sessões por dia · ${n*5} por semana (sessão de 50 min + 10 min de intervalo).</p><div class="week">${['Seg','Ter','Qua','Qui','Sex'].map(d=>`<div class="d"><b>${d}</b>${slots.map(s=>`<div class="slot ${s[0]}">${s[1]}</div>`).join('')}</div>`).join('')}</div>`;
}
function links(){
  const L=[['WhatsApp Web','https://web.whatsapp.com/'],['Google Meet (nova reunião)','https://meet.google.com/new'],['Zoom','https://zoom.us/'],['Microsoft Teams','https://teams.microsoft.com/'],['Google Agenda','https://calendar.google.com/'],['Carnê-Leão Web','https://cav.receita.fazenda.gov.br/eCAC/publico/login.aspx?sistema=10028'],['Receita Saúde (orientações)','https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/auditoria-fiscal/conformidade/perguntas-e-respostas-receita-saude'],['CRP SP','https://crpsp.org/'],['Instagram @sarahcirilo.psi','https://www.instagram.com/sarahcirilo.psi/']];
  return `<h2>Links rápidos</h2><div class="card links">${L.map(l=>`<a class="btn alt" href="${l[1]}" target="_blank" rel="noopener">${l[0]}</a>`).join('')}</div>
  <p class="muted">Cada paciente pode ter o próprio link de sala (Meet, Zoom ou Teams) e o WhatsApp na ficha.</p>`;
}
function config(){
  const c=D.config;
  return `<h2>Ajustes</h2><div class="card"><div class="f2"><div><label>Seu nome</label><input id="cf_nome" value="${esc(c.nome)}"></div><div><label>CRP</label><input id="cf_crp" value="${esc(c.crp)}"></div>
  <div><label>Duração padrão da sessão (min)</label><input id="cf_duracao" value="${esc(c.duracao)}"></div></div><button class="btn" data-act="saveCfg" style="margin-top:10px">Salvar</button></div>
  <div class="card"><h3 style="margin-top:0">Logo</h3><div class="row"><img class="logoImg" src="${c.logo||'icon-192.png'}" width="72" height="72" style="border-radius:14px"><label class="btn alt" style="margin:0;color:var(--plum)">Trocar logo<input type="file" accept="image/*" id="logoFile" style="display:none"></label><button class="btn sm alt" data-act="logoPadrao">Voltar ao logo padrão</button></div></div>
  <div class="card"><h3 style="margin-top:0">Senha (PIN) do app</h3><p class="muted">${c.pinHash?'PIN ativo.':'Sem PIN. Recomendado, pois o app guarda dados de pacientes.'}</p><div class="row"><input id="cf_pin" type="password" inputmode="numeric" placeholder="Novo PIN (4 a 8 números)" style="max-width:220px"><button class="btn sm" data-act="setPin">${c.pinHash?'Trocar PIN':'Criar PIN'}</button>${c.pinHash?'<button class="btn sm alt" data-act="delPin">Remover PIN</button>':''}</div></div>
  <div class="card"><h3 style="margin-top:0">Sincronizar celular e notebook</h3>${!SYNC.configured()?'<p class="muted">Sincronização ainda não configurada.</p>':SYNC.on()?`<p class="muted">Ativa. Os dados vão criptografados para uma pasta oculta do seu Google Drive. Última: ${SYNC.last()?new Date(SYNC.last()).toLocaleString('pt-BR'):'nunca'}.</p>${SYNC.hasPass()?'':'<label>Senha da sincronização<input type="password" id="sy_pass"></label><button class="btn sm" data-act="syPass">Desbloquear</button> '}<div class="row"><button class="btn" data-act="syNow">Sincronizar agora</button><button class="btn sm danger" data-act="syOff">Desligar neste aparelho</button></div>${SYNC.hasPass()?'':`<details style="margin-top:10px"><summary class="muted">Esqueci a senha da sincronização</summary><p class="muted">Faça isto no aparelho que tem os dados mais completos (geralmente o celular). A cópia antiga da nuvem é apagada e uma nova é criada com os dados deste aparelho e a senha nova. Depois, nos outros aparelhos, use a senha nova.</p><label>Conta Google<input type="email" id="sr_email" value="${esc(localStorage.getItem('scp_sync_email')||'sarahernandesfigueiredo@gmail.com')}"></label><label>Senha nova (mín. 8)<input type="password" id="sr_pass"></label><label>Repita a senha nova<input type="password" id="sr_pass2"></label><button class="btn sm danger" data-act="syReset">Recomeçar com senha nova</button></details>`}`:`<p class="muted">Use a mesma conta Google e a mesma senha no celular e no notebook. Sem essa senha ninguém lê os dados, nem o Google. Guarde-a bem: se esquecer, os dados da nuvem não podem ser recuperados.</p><label>Conta Google<input type="email" id="sy_email" value="${esc(localStorage.getItem('scp_sync_email')||'sarahernandesfigueiredo@gmail.com')}"></label><label>Senha da sincronização (mín. 8)<input type="password" id="sy_pass"></label><button class="btn" data-act="syOn">Ativar</button><details style="margin-top:10px"><summary class="muted">Esqueci a senha da sincronização</summary><p class="muted">Faça isto no aparelho que tem os dados mais completos (geralmente o celular). A cópia antiga da nuvem é apagada e uma nova é criada com os dados deste aparelho e a senha nova. Depois, nos outros aparelhos, use a senha nova.</p><label>Conta Google<input type="email" id="sr_email" value="${esc(localStorage.getItem('scp_sync_email')||'sarahernandesfigueiredo@gmail.com')}"></label><label>Senha nova (mín. 8)<input type="password" id="sr_pass"></label><label>Repita a senha nova<input type="password" id="sr_pass2"></label><button class="btn sm danger" data-act="syReset">Recomeçar com senha nova</button></details>`}</div>
  <div class="card"><h3 style="margin-top:0">Atualizar do Google</h3><p class="muted">Traz pacientes da planilha de gestão e sessões da agenda "Atendimentos - Sarah Cirilo" (conta ${esc(GIMPORT.conta)}, só leitura). Junta com o que já está aqui: não apaga nada e não mexe em pagamentos, recibos nem anotações.${localStorage.getItem('scp_gimport_last')?' Última: '+new Date(localStorage.getItem('scp_gimport_last')).toLocaleString('pt-BR')+'.':''}</p><button class="btn" data-act="gImport">Atualizar do Google</button></div>
  <div class="card"><h3 style="margin-top:0">Backup</h3><p class="muted">Baixe também um backup toda semana e guarde em local seguro (por exemplo, seu Google Drive). Para usar em outro aparelho, restaure o backup lá.</p>
  <div class="row"><button class="btn" data-act="backup">Baixar backup</button><label class="btn alt" style="margin:0;color:var(--plum)">Restaurar backup<input type="file" accept=".json,application/json" id="restFile" style="display:none"></label><button class="btn sm danger" data-act="apagarTudo">Apagar tudo</button></div></div>
  <p class="muted">Sarah Cirilo Psi · versão 1.1</p>`;
}

/* ---------- Formulários ---------- */
function pacForm(p){
  p=p||{moeda:'BRL',status:'ativo',plataforma:'Google Meet',frequencia:'Semanal',anam:{}}; const a=p.anam||{};
  const A=[['queixa','Queixa principal'],['historico','Histórico da queixa'],['saude','Saúde, medicação e tratamentos anteriores'],['familia','Histórico familiar'],['social','Vida social, trabalho e estudos'],['objetivos','Objetivos terapêuticos'],['obs','Observações']];
  openModal(`<h2>${p.id?'Editar':'Novo'} paciente</h2>
  <div class="f2"><div><label>Código (ex.: P001)</label><input id="p_codigo" value="${esc(p.codigo||((String(a.obs||'').match(/\bP\d{3,}\b/i)||[''])[0]).toUpperCase())}"></div><div><label>Dia/horário fixo</label><input id="p_dia" value="${esc(p.diaHorario)}"></div>
  <div><label>Nome completo</label><input id="p_nome" value="${esc(p.nome)}"></div><div><label>Data de nascimento</label><input id="p_nasc" type="date" value="${esc(p.nasc)}"></div>
  <div><label>CPF (para o recibo e Carnê-Leão)</label><input id="p_cpf" value="${esc(p.cpf)}"></div><div><label>Quem paga (se não for o paciente)</label><input id="p_pagador" value="${esc(p.pagador)}"></div>
  <div><label>WhatsApp com DDI (ex.: +1 555 123 4567)</label><input id="p_whats" value="${esc(p.whats)}"></div><div><label>E-mail</label><input id="p_email" type="email" value="${esc(p.email)}"></div>
  <div><label>País</label><input id="p_pais" value="${esc(p.pais)}"></div><div><label>Cidade / fuso horário</label><input id="p_cidade" value="${esc(p.cidade)}"></div>
  <div><label>Moeda em que paga</label><select id="p_moeda">${opts(MOEDAS,p.moeda)}</select></div><div><label>Valor da sessão</label><input id="p_valor" value="${esc(p.valor)}"></div>
  <div><label>Frequência</label><select id="p_freq">${opts(['Semanal','Quinzenal','Mensal','Avulsa'],p.frequencia)}</select></div><div><label>Plataforma</label><select id="p_plat">${opts(PLATAFORMAS,p.plataforma)}</select></div>
  <div style="grid-column:1/-1"><label>Link fixo da sala (Meet, Zoom ou Teams)</label><input id="p_link" value="${esc(p.link)}" placeholder="https://..."></div>
  <div><label>Encaminhado por</label><input id="p_enc" value="${esc(p.encaminhado)}"></div><div><label>Motivo do encaminhamento</label><input id="p_encMot" value="${esc(p.encMotivo)}"></div>
  <div><label>Contato de emergência</label><input id="p_emerg" value="${esc(p.emerg)}"></div><div><label>Situação</label><select id="p_status">${opts(['ativo','pausa','alta','avulso'],p.status)}</select></div></div>
  <p class="muted" id="p_conv"></p>
  <h3>Anamnese</h3>${A.map(x=>`<label>${x[1]}</label><textarea id="a_${x[0]}">${esc(a[x[0]])}</textarea>`).join('')}
  <div class="row" style="margin-top:12px"><button class="btn" id="p_save">Salvar</button><button class="btn alt" onclick="closeModal()">Cancelar</button>${p.id?'<button class="btn danger" id="p_del">Excluir</button>':''}</div>`);
  const conv=async()=>{ const m=val('p_moeda'), v=num(val('p_valor')); if(m==='BRL'||!v){ $('#p_conv').textContent=''; return; } const r=await rate(m,today()); $('#p_conv').textContent = r? `${cur(v,m)} ≈ ${brl(v*r.taxa)} hoje (${r.fonte})` : 'Sem internet para buscar a cotação.'; };
  $('#p_moeda').onchange=conv; $('#p_valor').oninput=conv; conv();
  $('#p_save').onclick=()=>{ if(!val('p_nome').trim()) return toast('Informe o nome.');
    const o=Object.assign(p,{codigo:val('p_codigo').trim().toUpperCase(),diaHorario:val('p_dia').trim(),nome:val('p_nome').trim(),nasc:val('p_nasc'),cpf:val('p_cpf'),pagador:val('p_pagador'),whats:val('p_whats'),email:val('p_email'),pais:val('p_pais'),cidade:val('p_cidade'),moeda:val('p_moeda'),valor:val('p_valor'),frequencia:val('p_freq'),plataforma:val('p_plat'),link:val('p_link'),encaminhado:val('p_enc'),encMotivo:val('p_encMot'),emerg:val('p_emerg'),status:val('p_status'),anam:Object.fromEntries(A.map(x=>[x[0],val('a_'+x[0])]))});
    if(!o.id){ o.id=uid(); o.criado=today(); D.pacientes.push(o); } save(); closeModal(); render(); toast('Paciente salvo.'); };
  if(p.id) $('#p_del').onclick=()=>{ if(confirm('Excluir este paciente e todas as sessões dele?')){ D.pacientes=D.pacientes.filter(x=>x.id!==p.id); D.sessoes=D.sessoes.filter(s=>s.pacienteId!==p.id); save(); closeModal(); render(); } };
}
function verPac(id){
  const p=pac(id); const ss=D.sessoes.filter(s=>s.pacienteId===id).sort((a,b)=>(b.data+b.hora).localeCompare(a.data+a.hora)); const a=p.anam||{};
  const tot=ss.filter(s=>s.pago).reduce((x,s)=>x+sessBRL(s),0);
  openModal(`<h2>${p.codigo?esc(p.codigo)+' · ':''}${esc(p.nome)}</h2><p class="muted">${p.diaHorario?esc(p.diaHorario)+' · ':''}${esc(p.pais||'')} ${esc(p.cidade||'')} · ${cur(num(p.valor),p.moeda)} · ${esc(p.frequencia||'')} · ${esc(p.plataforma||'')}</p>
  <div class="row">${p.whats?`<a class="btn sm alt" href="https://wa.me/${esc(String(p.whats).replace(/\D/g,''))}" target="_blank" rel="noopener">WhatsApp</a>`:''}${p.link?`<a class="btn sm sage" href="${esc(p.link)}" target="_blank" rel="noopener">Sala</a>`:''}${p.email?`<a class="btn sm alt" href="mailto:${esc(p.email)}">E-mail</a>`:''}</div>
  ${p.encaminhado?`<p><b>Encaminhado por:</b> ${esc(p.encaminhado)} ${p.encMotivo?'— '+esc(p.encMotivo):''}</p>`:''}
  <h3>Anamnese</h3>${['queixa','historico','saude','familia','social','objetivos','obs'].filter(k=>a[k]).map(k=>`<p><b>${{queixa:'Queixa',historico:'Histórico',saude:'Saúde',familia:'Família',social:'Vida social',objetivos:'Objetivos',obs:'Observações'}[k]}:</b> ${esc(a[k])}</p>`).join('')||'<p class="muted">Sem anamnese.</p>'}
  <h3>Sessões (${ss.length}) · recebido ${brl(tot)}</h3>${ss.map(s=>`<div class="item"><b>${brDate(s.data)} ${esc(s.hora)}</b> <span class="tag">${esc(s.status)}</span> ${s.pago?'<span class="tag ok">pago</span>':''}<div class="muted" style="white-space:pre-wrap">${esc(s.notas||'')}</div></div>`).join('')||'<p class="muted">Nenhuma sessão.</p>'}
  <div class="row" style="margin-top:12px"><button class="btn" onclick="closeModal();ACT.newSess(null,null,'${id}')">+ Sessão</button><button class="btn alt" onclick="closeModal()">Fechar</button></div>`);
}
function sessForm(s, pacId){
  const novo=!s; s=s||{data:today(),hora:'08:00',status:'agendada',pacienteId:pacId||(D.pacientes[0]||{}).id};
  const p0=pac(s.pacienteId);
  openModal(`<h2>${novo?'Nova sessão':'Sessão'}</h2><div class="f2">
  <div style="grid-column:1/-1"><label>Paciente</label><select id="s_pac">${novo?'<option value="__avulso">+ Sessão avulsa / triagem (digitar nome)</option>':''}${D.pacientes.filter(p=>p.status!=='alta'||p.id===s.pacienteId).map(p=>`<option value="${p.id}" ${p.id===s.pacienteId?'selected':''}>${esc(p.nome)}</option>`).join('')}</select></div>
  ${novo?`<div id="s_avBox" class="hidden" style="grid-column:1/-1"><div class="f2"><div><label>Nome (avulso)</label><input id="s_avNome" placeholder="Ex.: Agnes"></div><div><label>WhatsApp (opcional)</label><input id="s_avWhats"></div></div><p class="muted">Fica salva como paciente "avulso". Se ela continuar, é só mudar a situação para "ativo" na ficha.</p></div>`:''}
  <div><label>Data</label><input id="s_data" type="date" value="${esc(s.data)}"></div><div><label>Horário (Brasília)</label><input id="s_hora" type="time" value="${esc(s.hora)}"></div>
  <div><label>Duração (min)</label><input id="s_dur" value="${esc(s.dur||D.config.duracao)}"></div><div><label>Situação</label><select id="s_status">${opts(['agendada','realizada','falta','cancelada'],s.status)}</select></div>
  <div style="grid-column:1/-1"><label>Link da sala (vazio usa o da ficha)</label><input id="s_link" value="${esc(s.link)}" placeholder="${esc(p0.link||'https://...')}"></div>
  ${novo?`<div><label>Repetir toda semana por (semanas)</label><input id="s_rep" value="1"></div>`:''}</div>
  <h3>Notas da sessão</h3><textarea id="s_notas" style="min-height:120px">${esc(s.notas)}</textarea>
  <h3>Pagamento</h3><div class="f2"><div><label>Valor</label><input id="s_valor" value="${esc(s.valor??p0.valor??'')}"></div><div><label>Moeda</label><select id="s_moeda">${opts(MOEDAS,s.moeda||p0.moeda||'BRL')}</select></div>
  <div><label><input type="checkbox" id="s_pago" ${s.pago?'checked':''} style="width:auto"> Pago</label></div><div><label>Data do pagamento</label><input id="s_dataPg" type="date" value="${esc(s.dataPg||'')}"></div>
  <div><label>Forma</label><select id="s_forma">${opts(FORMAS,s.forma||'Pix')}</select></div><div><label><input type="checkbox" id="s_recibo" ${s.recibo?'checked':''} style="width:auto"> Recibo Receita Saúde emitido</label></div></div>
  <p class="muted" id="s_conv"></p>
  <div class="row" style="margin-top:12px"><button class="btn" id="s_save">Salvar</button><button class="btn alt" onclick="closeModal()">Cancelar</button>${novo?'':'<button class="btn danger" id="s_del">Excluir</button>'}</div>`);
  const avOn=()=>{ const b=$('#s_avBox'); if(b) b.classList.toggle('hidden', val('s_pac')!=='__avulso'); };
  if(novo && !pacId && !D.pacientes.length) $('#s_pac').value='__avulso';
  if(novo && pacId) $('#s_pac').value=pacId;
  avOn();
  $('#s_pac').onchange=()=>{ avOn(); if(val('s_pac')==='__avulso') return; const p=pac(val('s_pac')); $('#s_valor').value=p.valor||''; $('#s_moeda').value=p.moeda||'BRL'; conv(); };
  const conv=async()=>{ const m=val('s_moeda'), v=num(val('s_valor')); if(m==='BRL'||!v){ $('#s_conv').textContent=''; return; } const r=await rate(m,val('s_dataPg')||today()); $('#s_conv').textContent=r?`${cur(v,m)} = ${brl(v*r.taxa)} (cotação ${brDate(r.data)}, ${r.fonte})`:'Sem internet para buscar a cotação; o valor em reais será calculado depois.'; };
  ['s_valor','s_moeda','s_dataPg'].forEach(i=>$('#'+i).onchange=conv); conv();
  $('#s_pago').onchange=()=>{ if($('#s_pago').checked && !val('s_dataPg')){ $('#s_dataPg').value=today(); conv(); } };
  $('#s_save').onclick=async()=>{
    if(val('s_pac')==='__avulso'){ const nm=String(val('s_avNome')||'').trim(); if(!nm) return toast('Digite o nome da pessoa.');
      const np={id:uid(),nome:nm,whats:val('s_avWhats'),status:'avulso',moeda:val('s_moeda')||'BRL',valor:val('s_valor'),frequencia:'Avulso',plataforma:'Google Meet',criado:today(),anam:{obs:'Sessão avulsa / triagem.'}};
      D.pacientes.push(np); $('#s_pac').insertAdjacentHTML('beforeend',`<option value="${np.id}"></option>`); $('#s_pac').value=np.id; }
    const base={pacienteId:val('s_pac'),hora:val('s_hora'),dur:val('s_dur'),status:val('s_status'),link:val('s_link'),notas:val('s_notas'),valor:val('s_valor'),moeda:val('s_moeda'),pago:val('s_pago'),dataPg:val('s_dataPg'),forma:val('s_forma'),recibo:val('s_recibo')};
    base.plataforma=pac(base.pacienteId).plataforma;
    if(base.pago){ const r=await rate(base.moeda, base.dataPg||val('s_data')); base.valorBRL=r? num(base.valor)*r.taxa : (base.moeda==='BRL'?num(base.valor):0); base.taxa=r?r.taxa:null;
      if(base.moeda!=='BRL'){ const c=await rateCarne(base.moeda, base.dataPg||val('s_data')); base.valorCarne=c? num(base.valor)*c.taxa : 0; } }
    else { base.valorBRL=0; base.valorCarne=0; }
    if(novo){ const n=Math.max(1,Math.min(52,parseInt(val('s_rep'))||1)); for(let i=0;i<n;i++){ const o=Object.assign({},base,{id:uid(),data:iso(addDays(new Date(val('s_data')+'T12:00'),7*i))}); if(i>0){o.pago=false;o.valorBRL=0;o.valorCarne=0;o.notas='';o.status='agendada';o.dataPg='';o.recibo=false;} D.sessoes.push(o);} }
    else Object.assign(s,base,{data:val('s_data')});
    save(); closeModal(); render(); toast('Sessão salva.'); };
  if(!novo) $('#s_del').onclick=()=>{ if(confirm('Excluir esta sessão?')){ D.sessoes=D.sessoes.filter(x=>x.id!==s.id); save(); closeModal(); render(); } };
}
function despForm(d){
  d=d||{tipo:'CRP (anuidade)',categoria:'fixo',data:today(),recorrente:false,dedutivel:true};
  openModal(`<h2>${d.id?'Editar':'Nova'} despesa</h2><div class="f2">
  <div><label>Tipo</label><select id="d_tipo">${opts(Object.keys(DESP_TIPOS),d.tipo)}</select></div><div><label>Descrição (opcional)</label><input id="d_desc" value="${esc(d.desc)}"></div>
  <div><label>Valor (R$)</label><input id="d_valor" value="${esc(d.valor)}"></div><div><label>Data / vencimento</label><input id="d_data" type="date" value="${esc(d.data)}"></div>
  <div><label>Categoria</label><select id="d_cat"><option value="fixo" ${d.categoria==='fixo'?'selected':''}>Custo fixo</option><option value="variavel" ${d.categoria==='variavel'?'selected':''}>Custo variável</option></select></div>
  <div><label><input type="checkbox" id="d_rec" ${d.recorrente?'checked':''} style="width:auto"> Repete todo mês</label><label><input type="checkbox" id="d_ded" ${d.dedutivel?'checked':''} style="width:auto"> Dedutível no livro-caixa</label></div></div>
  <div class="row" style="margin-top:12px"><button class="btn" id="d_save">Salvar</button><button class="btn alt" onclick="closeModal()">Cancelar</button>${d.id?'<button class="btn danger" id="d_del">Excluir</button>':''}</div>`);
  $('#d_tipo').onchange=()=>{ $('#d_cat').value=DESP_TIPOS[val('d_tipo')]; };
  $('#d_save').onclick=()=>{ const o=Object.assign(d,{tipo:val('d_tipo'),desc:val('d_desc'),valor:val('d_valor'),data:val('d_data'),categoria:val('d_cat'),recorrente:val('d_rec'),dedutivel:val('d_ded')}); if(!o.id){o.id=uid();o.pagosMeses=[];D.despesas.push(o);} save(); closeModal(); render(); toast('Despesa salva.'); };
  if(d.id) $('#d_del').onclick=()=>{ if(confirm('Excluir esta despesa?')){ D.despesas=D.despesas.filter(x=>x.id!==d.id); save(); closeModal(); render(); } };
}

/* ---------- Google Agenda e .ics ---------- */
function dtUTC(data,hora,addMin){ const d=new Date(`${data}T${hora}:00-03:00`); d.setMinutes(d.getMinutes()+(addMin||0)); return d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''); }
function gcal(s){ const p=pac(s.pacienteId); const link=s.link||p.link||''; const dur=num(s.dur)||50;
  const det=`Sessão de psicoterapia (${dur} min) com ${p.nome}.${link?'\nLink da sala: '+link:''}${p.whats?'\nWhatsApp: https://wa.me/'+String(p.whats).replace(/\D/g,''):''}`;
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent('Sessão – '+p.nome)+'&dates='+dtUTC(s.data,s.hora)+'/'+dtUTC(s.data,s.hora,dur)+'&ctz=America/Sao_Paulo&details='+encodeURIComponent(det)+(link?'&location='+encodeURIComponent(link):''); }
function download(name, text, type){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type})); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500); }

/* ---------- Ações ---------- */
const ACT = {
  newSess:(i,el,pacId)=>sessForm(null,pacId), editSess:id=>sessForm(D.sessoes.find(s=>s.id===id)),
  newPac:()=>pacForm(), editPac:id=>pacForm(D.pacientes.find(p=>p.id===id)), verPac:id=>verPac(id),
  newDesp:()=>despForm(), editDesp:id=>despForm(D.despesas.find(d=>d.id===id)),
  goCarne:()=>go('carne'),
  wk:n=>{ WEEK0 = +n===0 ? mondayOf(new Date()) : addDays(WEEK0,+n); render(); },
  ics:id=>{ const s=D.sessoes.find(x=>x.id===id), p=pac(s.pacienteId), link=s.link||p.link||'';
    const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Sarah Cirilo Psi//PT','BEGIN:VEVENT','UID:'+s.id+'@scpsi','DTSTAMP:'+dtUTC(today(),'00:00'),'DTSTART:'+dtUTC(s.data,s.hora),'DTEND:'+dtUTC(s.data,s.hora,num(s.dur)||50),'SUMMARY:Sessão – '+p.nome,'DESCRIPTION:'+(link?'Link da sala: '+link:'Sessão de psicoterapia'),link?'LOCATION:'+link:'','BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Sessão em 30 minutos','END:VALARM','END:VEVENT','END:VCALENDAR'].filter(Boolean).join('\r\n');
    download('sessao-'+s.data+'.ics', ics, 'text/calendar'); },
  pagarDesp:id=>{ const d=D.despesas.find(x=>x.id===id); const m=financeiro.m||ym(today()); if(d.recorrente){ d.pagosMeses=d.pagosMeses||[]; const i=d.pagosMeses.indexOf(m); i>=0?d.pagosMeses.splice(i,1):d.pagosMeses.push(m); } else d.pago=!d.pago; save(); render(); },
  calcCarne:async m=>{ toast('Buscando cotações do Banco Central...'); for(const s of D.sessoes.filter(s=>s.pago&&s.moeda!=='BRL'&&ym(s.dataPg||s.data)===m&&!s.valorCarne)){ const c=await rateCarne(s.moeda,s.dataPg||s.data); if(c) s.valorCarne=num(s.valor)*c.taxa; const r=await rate(s.moeda,s.dataPg||s.data); if(r) s.valorBRL=num(s.valor)*r.taxa; } save(); render(); },
  csvCarne:m=>{ const rows=[['Data','Pagador','CPF','Origem','Moeda','Valor','Valor R$ Carnê-Leão','Recibo Receita Saúde']];
    D.sessoes.filter(s=>s.pago&&ym(s.dataPg||s.data)===m).forEach(s=>{const p=pac(s.pacienteId); rows.push([brDate(s.dataPg||s.data),p.pagador||p.nome,p.cpf||'',s.moeda==='BRL'?'Brasil':'Exterior',s.moeda,num(s.valor).toFixed(2).replace('.',','),(s.moeda==='BRL'?num(s.valor):(s.valorCarne||0)).toFixed(2).replace('.',','),s.recibo?'sim':(s.moeda==='BRL'?'não':'')]);});
    rows.push([]); rows.push(['Despesas livro-caixa']); despesasMes(m).filter(d=>d.dedutivel).forEach(d=>rows.push([brDate(d.data),d.desc||d.tipo,'','','BRL',num(d.valor).toFixed(2).replace('.',',')]));
    download('carne-leao-'+m+'.csv','\ufeff'+rows.map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(';')).join('\n'),'text/csv'); },
  savePlano:()=>{ const p=D.plano; ['lucro','dias','semanas','hAtend','hAdm','hConteudo','sessoesDia','valor','moeda'].forEach(k=>p[k]=val('pl_'+k)); p.custosManual=val('pl_custos'); plano.taxa=null; save(); loadTaxaPlano(); },
  saveCen:()=>{ D.plano.cenarios=D.plano.cenarios.map((c,i)=>({n:val('cn_n'+i),c:val('cn_c'+i),v:val('cn_v'+i)})); save(); render(); toast('Cenários salvos.'); },
  addCen:()=>{ ACT.saveCen(); D.plano.cenarios.push({n:'Novo cenário',c:15,v:60}); save(); render(); },
  saveSemana:()=>{ Object.assign(D.config,{inicio:val('cf_inicio'),fim:val('cf_fim'),almoco:val('cf_almoco'),admBlocos:val('cf_adm')}); save(); render(); },
  saveCfg:()=>{ Object.assign(D.config,{nome:val('cf_nome'),crp:val('cf_crp'),duracao:val('cf_duracao')}); save(); render(); toast('Salvo.'); },
  logoPadrao:()=>{ D.config.logo=''; save(); applyLogo(); render(); },
  setPin:async()=>{ const v=val('cf_pin'); if(!/^\d{4,8}$/.test(v)) return toast('Use de 4 a 8 números.'); D.config.pinHash=await sha(v); save(); render(); toast('PIN salvo.'); },
  delPin:()=>{ if(confirm('Remover o PIN?')){ D.config.pinHash=''; save(); render(); } },
  syOn:async()=>{ const e=val('sy_email'), p=val('sy_pass'); if(String(p).length<8) return toast('Senha com pelo menos 8 caracteres.'); try{ await SYNC.connect(e,p); await runSync(true); }catch(err){ toast(err.message); } render(); },
  syPass:async()=>{ SYNC.setPass(val('sy_pass')); await runSync(true); },
  syNow:()=>runSync(true),
  syReset:async()=>{ const e=val('sr_email'), p=val('sr_pass'), p2=val('sr_pass2'); if(String(p).length<8) return toast('Senha com pelo menos 8 caracteres.'); if(p!==p2) return toast('As duas senhas não são iguais.'); if(!confirm('Apagar a cópia antiga da nuvem e recomeçar com os dados DESTE aparelho? Anote a senha nova.')) return; try{ D._ts=Date.now(); await SYNC.reset(e,p,D); toast('Pronto! Agora use a senha nova nos outros aparelhos.'); }catch(err){ toast(err.message); } render(); },
  gImport:async()=>{ if(!GIMPORT.configured()) return toast('Login Google ainda não configurado.'); toast('Buscando no Google...');
    try{ const r=await GIMPORT.atualizar(D); save(); localStorage.setItem('scp_gimport_last',new Date().toISOString()); render();
      openModal(`<h2>Atualizado do Google</h2><p><b>Pacientes:</b> ${r.pacCriados} criados, ${r.pacAtualizados} atualizados.</p><p><b>Sessões:</b> ${r.sesCriadas} criadas, ${r.sesAtualizadas} atualizadas, ${r.sesCanceladas} canceladas.</p>${r.ignorados?`<p class="muted">${r.ignorados} evento(s) da agenda sem código de paciente (ex.: atendimento único) ficaram de fora.</p>`:''}<p class="muted">Pagamentos, recibos e anotações não foram alterados.</p><div class="row"><button class="btn" onclick="closeModal()">Fechar</button></div>`); }
    catch(err){ toast('Não atualizou: '+err.message); } },
  syOff:()=>{ if(confirm('Desligar a sincronização neste aparelho? Os dados continuam aqui.')){ SYNC.disconnect(); render(); } },
  backup:()=>download('backup-sarah-cirilo-psi-'+today()+'.json', JSON.stringify(D), 'application/json'),
  apagarTudo:()=>{ if(confirm('Apagar TODOS os dados deste aparelho? Faça um backup antes.') && confirm('Tem certeza?')){ localStorage.removeItem(KEY); D=structuredClone(DEF); render(); } }
};
async function loadTaxaPlano(){ const m=D.plano.moeda; if(m==='BRL'){ plano.taxa=1; } else { const r=await rate(m,today()); plano.taxa=r?r.taxa:0; } if(VIEW==='plano') render(); }
document.addEventListener('change', e=>{
  if(e.target.id==='logoFile' && e.target.files[0]){ const f=e.target.files[0]; const img=new Image(); const rd=new FileReader();
    rd.onload=()=>{ img.onload=()=>{ const c=document.createElement('canvas'); c.width=c.height=256; const x=c.getContext('2d'); const s=Math.min(img.width,img.height); x.drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,256,256); D.config.logo=c.toDataURL('image/png'); save(); applyLogo(); render(); toast('Logo trocado.'); }; img.src=rd.result; }; rd.readAsDataURL(f); }
  if(e.target.id==='restFile' && e.target.files[0]){ const rd=new FileReader(); rd.onload=()=>{ try{ const d=JSON.parse(rd.result); if(!d.pacientes) throw 0; if(confirm('Substituir os dados deste aparelho pelo backup?')){ localStorage.setItem(KEY, JSON.stringify(d)); D=load(); SNAP=null; save(); applyLogo(); render(); toast('Backup restaurado.'); } }catch(err){ toast('Arquivo de backup inválido.'); } }; rd.readAsText(e.target.files[0]); }
});
const _go=go; go=function(v){ _go(v); if(v==='plano' && plano.taxa==null) loadTaxaPlano(); };
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
applyLogo(); lockIfNeeded(); render();
if(typeof SYNC!=='undefined' && SYNC.on() && SYNC.hasPass()) runSync();
window.addEventListener('focus',()=>{ if(SYNC.on()&&SYNC.hasPass()) runSync(); });

/* ---------- Olho para mostrar/ocultar PIN e senhas (v1.3) ---------- */
function addEyes(){ document.querySelectorAll('input[type=password]:not([data-eye])').forEach(i=>{ i.dataset.eye='1'; const w=document.createElement('span'); w.className='pwwrap'; i.parentNode.insertBefore(w,i); w.appendChild(i); const b=document.createElement('button'); b.type='button'; b.className='eye'; b.textContent='👁'; b.title='Mostrar ou ocultar'; b.onclick=()=>{ const show=i.type==='password'; i.type=show?'text':'password'; b.textContent=show?'🙈':'👁'; i.focus(); }; w.appendChild(b); }); }
new MutationObserver(addEyes).observe(document.body,{childList:true,subtree:true}); addEyes();
