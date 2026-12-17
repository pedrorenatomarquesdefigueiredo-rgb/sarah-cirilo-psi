/* Atualizar do Google: lê (só leitura) a planilha de gestão e a agenda de atendimentos da conta profissional
   e JUNTA com os dados do app. Nunca apaga nada e nunca mexe em pagamento, recibo ou notas. */
const GIMPORT = (()=>{
  const CLIENT_ID = window.SYNC_CLIENT_ID || '';
  const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/calendar.readonly';
  const CONTA = 'sarahcirilo.psi@gmail.com';
  const PLANILHA = '1iGtL5jA4ChrtHPBoKe2e_neLUEedqNepk79fF6vXrlQ';
  const ABA = 'Pacientes';
  const AGENDA = '9d83eacdb5f03a6bbf94f286624bcdc30fe2df35628eaf150528c81eb9b36728@group.calendar.google.com';
  const DIAS_ANTES = 30, DIAS_DEPOIS = 60;            /* janela lida a cada atualização; sessões novas só de hoje em diante */
  const TZ = 'America/Sao_Paulo';
  const PROTEGIDOS = ['pago','dataPg','forma','recibo','notas','valorBRL','valorCarne'];
  let token = null, tokenExp = 0;

  function loadGis(){ return new Promise((res,rej)=>{ if(window.google?.accounts?.oauth2) return res(); const s=document.createElement('script'); s.src='https://accounts.google.com/gsi/client'; s.onload=res; s.onerror=()=>rej(new Error('Sem internet')); document.head.appendChild(s); }); }
  async function getToken(){
    if(token && Date.now() < tokenExp-60000) return token;
    if(!CLIENT_ID) throw new Error('Login Google ainda não configurado');
    await loadGis();
    return new Promise((res,rej)=>{
      const tc = google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID, scope:SCOPE, login_hint:CONTA,
        callback:r=>{ if(r.error) return rej(new Error(r.error)); token=r.access_token; tokenExp=Date.now()+r.expires_in*1000; res(token); },
        error_callback:e=>rej(new Error(e?.type==='popup_closed'?'Login cancelado':'Login não concluído'))});
      tc.requestAccessToken({prompt:''});
    });
  }
  async function get(url){
    const t = await getToken();
    const r = await fetch(url, {headers:{Authorization:'Bearer '+t}});
    if(r.status===403) throw new Error('Sem permissão. Ative as APIs Sheets e Calendar no Google Cloud e confira a conta '+CONTA);
    if(!r.ok) throw new Error('Google '+r.status);
    return r.json();
  }

  /* ---------- leitura ---------- */
  const norm = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  async function lerPlanilha(){
    const j = await get('https://sheets.googleapis.com/v4/spreadsheets/'+PLANILHA+'/values/'+encodeURIComponent(ABA)+'?majorDimension=ROWS');
    const rows = j.values || []; if(!rows.length) return [];
    const head = rows[0].map(norm);
    const col = nome => head.indexOf(norm(nome));
    const C = {codigo:col('Código'), nome:col('Nome'), status:col('Status'), contato:col('Contato'), valor:col('Valor sessão'), moeda:col('Moeda'), freq:col('Frequência'), dia:col('Dia/horário fixo')};
    if(C.codigo<0) throw new Error('Coluna "Código" não encontrada na planilha');
    const v = (r,i) => i>=0 ? String(r[i]??'').trim() : '';
    return rows.slice(1).map(r=>({codigo:v(r,C.codigo).toUpperCase(), nome:v(r,C.nome), status:v(r,C.status), contato:v(r,C.contato), valor:v(r,C.valor), moeda:v(r,C.moeda), freq:v(r,C.freq), dia:v(r,C.dia)}))
      .filter(p=>/^P\d{3,}$/.test(p.codigo));
  }
  function isoDia(d){ return new Date(d).toISOString(); }
  async function lerAgenda(){
    const ini = new Date(); ini.setDate(ini.getDate()-DIAS_ANTES); ini.setHours(0,0,0,0);
    const fim = new Date(); fim.setDate(fim.getDate()+DIAS_DEPOIS); fim.setHours(23,59,59,0);
    let out = [], page = '';
    do {
      const q = new URLSearchParams({singleEvents:'true', orderBy:'startTime', maxResults:'2500', timeMin:isoDia(ini), timeMax:isoDia(fim), timeZone:TZ});
      if(page) q.set('pageToken', page);
      const j = await get('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(AGENDA)+'/events?'+q);
      out = out.concat(j.items||[]); page = j.nextPageToken || '';
    } while(page);
    return {eventos: out, ini: iso(ini), fim: iso(fim)};
  }
  /* data e hora de Brasília a partir do horário do evento */
  function brasilia(dt){
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:TZ, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).formatToParts(new Date(dt)).map(x=>[x.type,x.value]));
    return {data:p.year+'-'+p.month+'-'+p.day, hora:p.hour+':'+p.minute};
  }
  function linkDoEvento(e){ return e.hangoutLink || (e.conferenceData?.entryPoints||[]).find(x=>x.entryPointType==='video')?.uri || ''; }

  /* ---------- tradução dos campos da planilha ---------- */
  function statusApp(st, freq){ const s=norm(st), f=norm(freq);
    if(s.includes('alta')||s.includes('encerr')||s.includes('inativ')) return 'alta';
    if(s.includes('paus')||f.includes('pausad')) return 'pausa';
    if(s) return 'ativo'; return ''; }
  function freqApp(f){ const x=norm(f);
    if(x.includes('quinzen')) return 'Quinzenal'; if(x.includes('mensal')) return 'Mensal'; if(x.includes('semanal')) return 'Semanal'; if(x.includes('avuls')||x.includes('unico')) return 'Avulsa'; return ''; }
  function whatsApp(c){ const d=String(c||'').replace(/\D/g,''); if(!d) return ''; return d.length<=11 ? '+55 '+String(c).trim() : '+'+String(c).trim().replace(/^\+/,''); }

  /* ---------- junção ---------- */
  async function atualizar(D){
    const R = {pacCriados:0, pacAtualizados:0, sesCriadas:0, sesAtualizadas:0, sesCanceladas:0, ignorados:0};
    const [linhas, ag] = await Promise.all([lerPlanilha(), lerAgenda()]);

    /* 1) Código: na primeira vez, copia das Observações da anamnese */
    for(const p of D.pacientes){ if(!p.codigo){ const m=String(p.anam?.obs||'').match(/\bP\d{3,}\b/i); if(m) p.codigo=m[0].toUpperCase(); } }
    const porCodigo = c => D.pacientes.find(p=>String(p.codigo||'').toUpperCase()===c);

    /* 2) Pacientes da planilha */
    for(const l of linhas){
      let p = porCodigo(l.codigo);
      const st = statusApp(l.status, l.freq), fq = freqApp(l.freq), moeda = (l.moeda||'').toUpperCase();
      if(!p){
        p = {id:uid(), codigo:l.codigo, nome:l.nome||l.codigo, moeda:MOEDAS.includes(moeda)?moeda:'BRL', valor:l.valor, frequencia:fq||'Semanal', diaHorario:l.dia,
             whats:whatsApp(l.contato), status:st||'ativo', plataforma:'Google Meet', criado:today(), anam:{obs:'Código '+l.codigo+'. Criado pela atualização do Google.'}};
        D.pacientes.push(p); R.pacCriados++; continue;
      }
      const antes = JSON.stringify(p);
      if(!p.nome) p.nome = l.nome;                                  /* o nome completo do app nunca é trocado pelo apelido da planilha */
      if(!p.whats && l.contato) p.whats = whatsApp(l.contato);
      if(l.valor) p.valor = l.valor;
      if(MOEDAS.includes(moeda)) p.moeda = moeda;
      if(fq) p.frequencia = fq;
      if(l.dia) p.diaHorario = l.dia;
      if(st) p.status = st;
      if(JSON.stringify(p)!==antes) R.pacAtualizados++;
    }

    /* 3) Sessões da agenda */
    const vistos = new Set();
    for(const e of ag.eventos){
      if(e.status==='cancelled' || !e.start?.dateTime) continue;           /* ignora eventos de dia inteiro */
      const m = String(e.summary||'').match(/^\s*(P\d{3,})\s*-/i);
      if(!m){ R.ignorados++; continue; }
      const p = porCodigo(m[1].toUpperCase()); if(!p){ R.ignorados++; continue; }
      vistos.add(e.id);
      const {data, hora} = brasilia(e.start.dateTime);
      const dur = String(Math.round((new Date(e.end?.dateTime||e.start.dateTime) - new Date(e.start.dateTime))/60000) || num(D.config.duracao) || 50);
      const link = linkDoEvento(e);
      let s = D.sessoes.find(x=>x.gcalId===e.id);
      /* sessões antigas (sem gcalId) do mesmo paciente no mesmo dia são adotadas, para não duplicar */
      if(!s) s = D.sessoes.find(x=>!x.gcalId && x.pacienteId===p.id && x.data===data);
      if(!s){
        if(data < today()) continue;                                        /* não cria sessões passadas */
        D.sessoes.push({id:uid(), gcalId:e.id, pacienteId:p.id, data, hora, dur, status:'agendada', link, valor:p.valor||'', moeda:p.moeda||'BRL',
          pago:false, dataPg:'', forma:'', recibo:false, notas:'', valorBRL:0, valorCarne:0});
        R.sesCriadas++; continue;
      }
      const antes = JSON.stringify(s);
      s.gcalId = e.id;
      if(s.status==='agendada'){ s.data=data; s.hora=hora; s.dur=dur; }
      if(link && !s.link) s.link = link;
      if(JSON.stringify(s)!==antes) R.sesAtualizadas++;
    }
    /* 4) Evento sumiu do Google: cancela, só se ainda agendada e sem pagamento (nada é apagado) */
    for(const s of D.sessoes){
      if(s.gcalId && !vistos.has(s.gcalId) && s.data>=ag.ini && s.data<=ag.fim && s.status==='agendada' && !s.pago){ s.status='cancelada'; R.sesCanceladas++; }
    }
    return R;
  }
  return {atualizar, configured:()=>!!CLIENT_ID, conta:CONTA, PROTEGIDOS};
})();
