'use strict';
const $=id=>document.getElementById(id);
const ST=['sessoes','partidas','eventos','fila','favs'];
const D={};let db,dev,wl=null,protegido=null,fm={modo:'duplas'};
const uid=()=>self.crypto&&crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c=='x'?r:r&3|8).toString(16)});
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const agora=()=>new Date().toISOString();
const fmt=s=>new Date(s).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const vibra=()=>{try{navigator.vibrate&&navigator.vibrate(12)}catch(e){}};
let tt;function aviso(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2200)}

/* ---------- banco local (IndexedDB) ---------- */
const abrir=()=>new Promise((ok,no)=>{const r=indexedDB.open('volei-tubarao',1);r.onupgradeneeded=()=>ST.forEach(s=>r.result.createObjectStore(s,{keyPath:'id'}));r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=s=>db.transaction(s,'readwrite').objectStore(s);
const carregar=()=>Promise.all(ST.map(s=>new Promise(ok=>{const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>{D[s]=q.result;ok()}})));
function salvar(s,o){const t=agora();o.id=o.id||uid();o.created_at=o.created_at||t;o.updated_at=t;o.version=(o.version||0)+1;o.device_id=dev;if(!D[s].includes(o))D[s].push(o);const r=tx(s).put(o);r.onerror=()=>aviso('Erro ao salvar. Exporte um backup.');return o}
const apagar=(s,o)=>{o.deleted_at=agora();salvar(s,o)};
const vivos=s=>D[s].filter(x=>!x.deleted_at);

/* ---------- regras ---------- */
const ses=()=>vivos('sessoes').find(s=>s.status==='ativa');
const cur=()=>{const s=ses();return s&&vivos('partidas').find(p=>p.sessao_id===s.id&&p.status==='em_andamento')};
const evs=p=>D.eventos.filter(e=>e.partida_id===p.id).sort((a,b)=>a.seq-b.seq);
const placar=p=>{const r={v:0,a:0};evs(p).forEach(e=>{if(!e.deleted_at)r[e.lado]++});return r};
function venc(p){const s=placar(p);if(Math.max(s.v,s.a)<p.limite)return null;if(p.dif2&&Math.abs(s.v-s.a)<2)return null;return s.v>s.a?'v':'a'}
const outro=l=>l==='v'?'a':'v';
const padrao=l=>l==='v'?'Vermelha':'Azul';
const clone=o=>JSON.parse(JSON.stringify(o));
const nomeFila=i=>i.nomes.join(' e ');
function novaPartida(eq){const s=ses();const n=D.partidas.filter(p=>p.sessao_id===s.id).length+1;return salvar('partidas',{sessao_id:s.id,numero:n,status:'em_andamento',limite:s.limite,dif2:s.dif2,inicio:agora(),fim:null,vencedora:null,eq:eq||{v:{nome:'Vermelha',jog:[]},a:{nome:'Azul',jog:[]}}})}
const fila=()=>vivos('fila').filter(i=>i.sessao_id===ses().id&&i.status==='aguardando').sort((a,b)=>a.ordem-b.ordem);
const fimFila=()=>Math.max(0,...D.fila.map(i=>i.ordem))+1;
const entraFila=n=>salvar('fila',{sessao_id:ses().id,nomes:n,ordem:fimFila(),status:'aguardando'});
function timeParaFila(t){const j=t.jog.length?t.jog:[t.nome];if(ses().modo==='duplas')entraFila([...j]);else j.forEach(n=>entraFila([n]))}
const timeDe=its=>{const j=its.flatMap(i=>i.nomes);return{nome:j.join(' e '),jog:j}};

function proposta(pf){const tam=ses().modo==='duplas'?1:2;return{w:pf.vencedora,l:outro(pf.vencedora),ent:fila().slice(0,tam)}}
function modalRotacao(pf){const{w,l,ent}=proposta(pf),T=pf.eq;
 modal(`<h1>Próxima rodada</h1><div class=card><b>Fica:</b> ${esc(T[w].nome)}</div><div class=card><b>Sai, vai para o fim da fila:</b> ${esc(T[l].nome)}</div><div class=card><b>Entra:</b> ${ent.length?esc(ent.map(nomeFila).join(' e ')):'ninguém na fila'}</div>${ent.length?'':'<p class=sub>A vaga fica em branco. Complete em Organização das duplas.</p>'}<div class=row><button data-a=fechar>Agora não</button><button class=p data-a=rodar data-id=${pf.id}>Confirmar</button></div>`)}
function rodar(pf){const{w,l,ent}=proposta(pf);ent.forEach(i=>{i.status='chamado';salvar('fila',i)});timeParaFila(pf.eq[l]);
 const eq={};eq[w]=clone(pf.eq[w]);eq[l]=ent.length?timeDe(ent):{nome:padrao(l),jog:[]};pf.rodou=true;salvar('partidas',pf);novaPartida(eq)}
async function finalizar(){const p=cur(),s=placar(p);let w=venc(p);if(s.v===s.a)return aviso('Placar empatado.');if(!w)w=s.v>s.a?'v':'a';
 if(!await confirmar(`Finalizar partida?<br><b>${esc(p.eq.v.nome)} ${s.v} x ${s.a} ${esc(p.eq.a.nome)}</b>${venc(p)?'':'<br><span class=sub>O limite de pontos não foi atingido.</span>'}`,'Finalizar',false))return;
 p.status='finalizada';p.fim=agora();p.vencedora=w;p.final=s;salvar('partidas',p);render();modalRotacao(p)}
function entrarQuadra(id,l){const i=D.fila.find(x=>x.id===id),s=ses();let p=cur();
 if(s.modo==='individual'){if(!p)p=novaPartida();const t=p.eq[l];if(t.jog.length>=2)return aviso('Equipe cheia. Ajuste em Organização das duplas.');const auto=t.nome===padrao(l);t.jog.push(i.nomes[0]);if(auto)t.nome=t.jog.join(' e ')}
 else{const t={nome:nomeFila(i),jog:[...i.nomes]};if(!p){const eq={v:{nome:'Vermelha',jog:[]},a:{nome:'Azul',jog:[]}};eq[l]=t;p=novaPartida(eq)}else{const sai=p.eq[l];if(sai.jog.length)timeParaFila(sai);p.eq[l]=t}}
 i.status='chamado';salvar('fila',i);salvar('partidas',p)}

/* ---------- diálogos ---------- */
const dlg=$('dlg');
const modal=h=>{dlg.innerHTML=h;if(!dlg.open)dlg.showModal()};
function resp(v){const r=dlg._r;dlg._r=null;if(dlg.open)dlg.close();if(r)r(v)}
dlg.addEventListener('close',()=>{if(dlg._r)resp(false)});
dlg.addEventListener('click',e=>{if(e.target===dlg)resp(false)});
const confirmar=(m,ok='Confirmar',perigo=true)=>new Promise(r=>{modal(`<p style="font-size:19px">${m}</p><div class=row><button data-a=nao>Cancelar</button><button class="${perigo?'d':'p'}" data-a=sim>${ok}</button></div>`);dlg._r=r});
const perguntar=(t,c)=>new Promise(r=>{modal(`<h1 style="font-size:22px">${t}</h1>${c.map((x,i)=>`<input id=q${i} placeholder="${esc(x.ph)}" value="${esc(x.val)}" autocomplete=off style="margin-bottom:8px">`).join('')}<div class=row><button data-a=nao>Cancelar</button><button class=p data-a=ok>Salvar</button></div>`);dlg._r=r;dlg._q=c.length;setTimeout(()=>$('q0')&&$('q0').focus(),60)});
dlg.addEventListener('keydown',e=>{if(e.key==='Enter'&&dlg._q&&$('q0'))resp(Array.from({length:dlg._q},(_,i)=>$('q'+i).value.trim()))});
function listaPontos(){const p=cur();if(!p)return;let a=0,b=0;
 const L=evs(p).map(e=>{let c='';if(!e.deleted_at){e.lado==='v'?a++:b++;c=`, ${a} x ${b}`}
 return`<div class="pt ${e.deleted_at?'x':''}"><i style="background:var(--${e.lado==='v'?'red':'blue'})"></i><span>${esc(p.eq[e.lado].nome)}${c}</span><button data-a=rm data-id=${e.id}>${e.deleted_at?'Voltar':'Remover'}</button></div>`}).join('');
 modal(`<h1 style="font-size:22px">Pontos da partida</h1>${L||'<p class=sub>Nenhum ponto ainda.</p>'}<button class=p style="width:100%;margin-top:12px" data-a=fechar>Fechar</button>`)}

/* ---------- conta e login (local, neste aparelho) ---------- */
let logado=false,oculto=0;const L={etapa:null,pin:'',nome:'',p1:'',troca:false,err:'',lock:0,fail:0};
const getU=()=>{try{return JSON.parse(localStorage.getItem('vt_user'))}catch(e){return null}};
async function hash(p,salt){const b=new TextEncoder().encode(salt+p);if(self.crypto&&crypto.subtle){const d=await crypto.subtle.digest('SHA-256',b);return[...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join('')}let x=5381;for(const c of salt+p)x=(x*33^c.charCodeAt(0))>>>0;return String(x)}
function entrou(){logado=true;L.etapa=null;L.err='';L.pin='';L.troca=false}
function loginView(){const u=getU();if(!L.etapa)L.etapa=u?'entrar':'nome';
 const tit={nome:'Vôlei Tubarão',pin1:L.troca?'Novo PIN':'Crie seu PIN',pin2:'Repita o PIN',entrar:'Olá, '+(u?esc(u.nome):'')}[L.etapa];
 const sub={nome:'Placar, fila e rotação da praia',pin1:'4 números para proteger este celular',pin2:'Digite o mesmo PIN de novo',entrar:'Digite seu PIN'}[L.etapa];
 if(L.etapa==='nome')return`<div class=lg><div class=bola></div><h1>${tit}</h1><p class=sub>${sub}</p><div class=card style="text-align:left;margin-top:22px"><label>Quem vai organizar os jogos?</label><input id=un placeholder="Seu nome" autocomplete=off maxlength=30><button class=p style="width:100%;margin-top:12px" data-a=lnome>Continuar</button></div></div>`;
 return`<div class=lg><div class=bola></div><h1>${tit}</h1><p class="sub ${L.err?'err':''}">${L.err||sub}</p><div class=dots>${[0,1,2,3].map(i=>`<i class="${i<L.pin.length?'on':''}"></i>`).join('')}</div><div class=pad>${[1,2,3,4,5,6,7,8,9].map(n=>`<button data-a=key data-v=${n}>${n}</button>`).join('')}<button data-a=${L.etapa==='entrar'?'esqueci':'lvolta'} style="font-size:15px">${L.etapa==='entrar'?'Esqueci':'Voltar'}</button><button data-a=key data-v=0>0</button><button data-a=kdel style="font-size:15px">Apagar</button></div></div>`}
const P={placar:'<path d="M3 6h18v12H3zM12 6v12"/>',fila:'<path d="M4 7h16M4 12h16M4 17h10"/>',duplas:'<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20c0-3 3-5 6-5s6 2 6 5M12 20c0-3 3-5 6-5s4 2 4 5"/>',hist:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',cfg:'<path d="M4 8h16M4 16h16"/><circle cx="9" cy="8" r="2.2"/><circle cx="15" cy="16" r="2.2"/>'};
const ic=n=>`<svg viewBox="0 0 24 24" width=30 height=30 fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round>${P[n]}</svg>`;
const topo=()=>{const u=getU();return`<div class=hd><div class=bola></div><div class=hn><b>Vôlei Tubarão</b><span>${u?'Olá, '+esc(u.nome):''}</span></div><button class=bq data-a=bloquear>Bloquear</button></div>`};
/* ---------- telas ---------- */
const cab=t=>`<button class=volta data-a=ir data-v=home>Início</button><h1>${t}</h1>`;
const nomePadrao=()=>{const d=new Date(),w=d.toLocaleDateString('pt-BR',{weekday:'long'});return w[0].toUpperCase()+w.slice(1)+' '+d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' – Praia de Tubarão'};
const regras=(lim,on)=>`<label>Pontos para vencer</label><div class=row>${[15,18,21,25].map(n=>`<button data-a=lim data-v=${n}>${n}</button>`).join('')}</div><input id=lim type=number inputmode=numeric min=1 max=99 value=${lim}><label>Diferença mínima</label><button id=dif data-a=dif data-on=${on?1:0} style="width:100%">${on?'Exigir 2 pontos de diferença: sim':'Exigir 2 pontos de diferença: não'}</button>`;
const V={};
V.home=()=>{const s=ses();
 if(!s){const u=D.sessoes[D.sessoes.length-1]||{limite:21,dif2:true,modo:'duplas'};fm.modo=u.modo;
  return topo()+`<h2 class=ses>Nova sessão</h2><div class=card><label>Nome da sessão</label><input id=sn value="${esc(nomePadrao())}"><label>Como a galera joga</label><div class=row><button data-a=modo data-v=duplas id=m-duplas class="${u.modo==='duplas'?'on-btn':''}">Duplas</button><button data-a=modo data-v=individual id=m-individual class="${u.modo==='individual'?'on-btn':''}">Individual</button></div>${regras(u.limite,u.dif2)}<button class=p style="width:100%;margin-top:18px;min-height:60px" data-a=criar>Começar sessão</button></div>`}
 const p=cur(),n=fila().length;
 return topo()+`<h2 class=ses>${esc(s.nome)}</h2><p class=sub style="margin:0 0 12px">${s.modo==='duplas'?'Duplas':'Individual'}, até ${s.limite} pontos${s.dif2?', 2 de diferença':''}. ${vivos('partidas').filter(x=>x.sessao_id===s.id&&x.status==='finalizada').length} partidas jogadas.</p>`+
 (p?(()=>{const c=placar(p);return`<div class=mini data-a=ir data-v=placar><div class=v>${esc(p.eq.v.nome)}<br><span class=n>${c.v}</span></div><div class=a>${esc(p.eq.a.nome)}<br><span class=n>${c.a}</span></div></div>`})():'')+
 `<div class=menu><button class="w r" data-a=ir data-v=placar><span>${p?'Continuar placar':'Placar'}</span>${ic('placar')}</button><button data-a=ir data-v=fila>${ic('fila')}<span>Fila de espera${n?` (${n})`:''}</span></button><button data-a=ir data-v=duplas>${ic('duplas')}<span>Organização das duplas</span></button><button data-a=ir data-v=hist>${ic('hist')}<span>Histórico</span></button><button data-a=ir data-v=cfg>${ic('cfg')}<span>Configurações</span></button></div>`};
V.placar=()=>{const p=cur();if(!p)return posJogo();const s=placar(p),w=venc(p);
 const lado=l=>`<div class="lado ${l} ${w?(w===l?'ganhou':'perdeu'):''}" data-a=ponto data-l=${l}><button class=nome data-a=nome data-l=${l}>${esc(p.eq[l].nome)}</button><div class=num>${s[l]}</div><div class=jg>${p.eq[l].jog.join(' e ')===p.eq[l].nome?'':esc(p.eq[l].jog.join(' e '))}</div></div>`;
 return`<div class=topo><button data-a=ir data-v=home>Início</button><div class=t>Partida ${p.numero}, até ${p.limite}${p.dif2?', dif. 2':''}</div><button data-a=pontos>Pontos</button></div><div class=pl>${lado('v')}${lado('a')}</div><div class=barra><button data-a=desfazer ${evs(p).some(e=>!e.deleted_at)?'':'disabled'}>Desfazer</button><button class=d data-a=zerar>Reiniciar</button><button class="${w?'p':''}" data-a=finalizar ${s.v+s.a?'':'disabled'}>Finalizar</button></div>`};
function abrirPartida(){const s=ses(),f=fila(),tam=s.modo==='duplas'?1:2,eq={v:{nome:'Vermelha',jog:[]},a:{nome:'Azul',jog:[]}};
 if(f.length>=tam*2)['v','a'].forEach((l,k)=>{const it=f.slice(k*tam,k*tam+tam);it.forEach(i=>{i.status='chamado';salvar('fila',i)});eq[l]=timeDe(it)});
 return novaPartida(eq)}
function posJogo(){const u=vivos('partidas').filter(p=>p.sessao_id===ses().id&&p.status==='finalizada').sort((a,b)=>b.fim.localeCompare(a.fim))[0];
 if(!u||u.rodou){abrirPartida();return V.placar()}
 return cab('Placar')+(u?`<div class=card><div class=sub>Última partida</div><div style="font-size:21px">${esc(u.eq.v.nome)} <b>${u.final.v}</b> x <b>${u.final.a}</b> ${esc(u.eq.a.nome)}</div><div class=gan>Venceu: ${esc(u.eq[u.vencedora].nome)}</div>${u.rodou?'':`<button class=p style="width:100%;margin-top:10px" data-a=rotac data-id=${u.id}>Montar próxima rodada</button>`}</div>`:'<p class=sub>Nenhuma partida em andamento.</p>')+`<button style="width:100%" data-a=nova>Nova partida em branco</button>`}
V.fila=()=>{const s=ses(),f=fila(),d=s.modo==='duplas';
 return cab('Fila de espera')+`<div class=sub>${d?'Fila de duplas':'Fila individual'}: ${f.length} esperando</div><div class=card><input id=f1 placeholder="${d?'Jogador 1':'Nome do jogador'}" autocomplete=off>${d?'<input id=f2 placeholder="Jogador 2" autocomplete=off style="margin-top:8px">':''}<button class=p style="width:100%;margin-top:8px" data-a=addfila>${d?'Adicionar dupla':'Adicionar à fila'}</button></div>`+
 (f.length?f.map((i,k)=>`<div class=card><div class=fila><div class=pos>${k+1}</div><div class=nm>${esc(nomeFila(i))}</div></div><div class=row><button data-a=sobe data-id=${i.id} ${k?'':'disabled'}>Subir</button><button data-a=desce data-id=${i.id} ${k<f.length-1?'':'disabled'}>Descer</button><button data-a=quadra data-id=${i.id}>Quadra</button><button class=d data-a=tira data-id=${i.id}>Tirar</button></div></div>`).join(''):'<p class=sub>Ninguém esperando. Adicione quem chegar.</p>')};
V.duplas=()=>{const p=cur();if(!p)return cab('Organização das duplas')+'<p class=sub>Não há partida em andamento.</p><button class=p style="width:100%" data-a=nova>Criar partida em branco</button>';
 const t=l=>`<div class=card style="border-left:8px solid var(--${l==='v'?'red':'blue'})"><div style="font-size:24px;font-weight:800">${esc(p.eq[l].nome)}</div><div class=sub>${p.eq[l].jog.length?esc(p.eq[l].jog.join(' e ')):'Sem jogadores informados'}</div><div class=row><button data-a=nome data-l=${l}>Nome</button><button data-a=jogs data-l=${l}>Jogadores</button><button data-a=salvafav data-l=${l}>Favoritar</button></div></div>`;
 const F=vivos('favs');return cab('Organização das duplas')+t('v')+t('a')+'<h2>Equipes favoritas</h2>'+(F.length?F.map(f=>`<div class=card><b>${esc(f.nome)}</b><div class=sub>${esc(f.jog.join(' e '))}</div><div class=row><button class=r data-a=usafav data-id=${f.id} data-l=v>Na vermelha</button><button class=b data-a=usafav data-id=${f.id} data-l=a>Na azul</button><button class=d data-a=delfav data-id=${f.id} style="flex:.6">Excluir</button></div></div>`).join(''):'<p class=sub>Toque em Favoritar para guardar uma equipe.</p>')};
V.hist=()=>{const L=vivos('partidas').filter(p=>p.status==='finalizada').sort((a,b)=>b.fim.localeCompare(a.fim));let sid,h=cab('Histórico');
 if(!L.length)return h+'<p class=sub>As partidas finalizadas aparecem aqui.</p>';
 const R={};L.forEach(p=>['v','a'].forEach(l=>(p.eq[l].jog.length?p.eq[l].jog:[p.eq[l].nome]).forEach(n=>{const r=R[n]=R[n]||[0,0];r[1]++;if(p.vencedora===l)r[0]++})));
 h+='<input id=busca type=search placeholder="Buscar equipe ou jogador" autocomplete=off style="margin-bottom:10px"><div class=card><div class=sub>Ranking de jogadores (vitórias de jogos)</div>'+Object.entries(R).sort((a,b)=>b[1][0]-a[1][0]||a[1][1]-b[1][1]).slice(0,5).map(([n,c])=>`<div class=rk><span>${esc(n)}</span><b>${c[0]} de ${c[1]}</b></div>`).join('')+'</div><button style="width:100%;margin-bottom:6px" data-a=compartilha>Compartilhar resumo</button>';
 L.forEach(p=>{if(p.sessao_id!==sid){sid=p.sessao_id;const s=D.sessoes.find(x=>x.id===sid);h+=`<h2>${esc(s?s.nome:'Sessão')}</h2>`}
  const ln=l=>`<div style="display:flex;justify-content:space-between;font-size:21px" class="${p.vencedora===l?'gan':''}"><span>${esc(p.eq[l].nome)}${p.vencedora===l?' (venceu)':''}</span><b>${p.final[l]}</b></div>`;
  h+=`<div class="card hist" data-a=hdet data-id=${p.id} data-t="${esc((p.eq.v.nome+' '+p.eq.v.jog.join(' ')+' '+p.eq.a.nome+' '+p.eq.a.jog.join(' ')).toLowerCase())}"><div class=sub>${fmt(p.fim)}, partida ${p.numero}</div>${ln('v')}${ln('a')}</div>`});return h};
V.cfg=()=>{const s=ses();
 return cab('Configurações')+(s?`<h2>Regras da partida</h2><div class=card>${regras(s.limite,s.dif2)}<button class=p style="width:100%;margin-top:14px" data-a=csalvar>Salvar regras</button></div><h2>Sessão</h2><div class=card><div>${esc(s.nome)}</div><div class=sub>${s.modo==='duplas'?'Modo duplas':'Modo individual'}</div><div class=row><button data-a=cmodo>Trocar modo</button><button class=d data-a=encerrar>Encerrar sessão</button></div></div>`:'')+
 `<h2>Conta</h2><div class=card><div>${esc(getU().nome)}</div><div class=row><button data-a=trocanome>Trocar nome</button><button data-a=trocapin>Trocar PIN</button></div><button class=d style="width:100%" data-a=bloquear>Bloquear agora</button></div><h2>Dados</h2><div class=card><div class=row><button data-a=exporta>Exportar backup</button><button data-a=importa>Importar backup</button></div><button data-a=ir data-v=lixo style="width:100%">Lixeira</button><input type=file id=imp accept=".json,application/json" hidden><p class=sub style="margin-bottom:0">${protegido?'Armazenamento protegido pelo aparelho.':'O aparelho pode apagar os dados do navegador se faltar espaço. Instale o app na tela inicial e exporte um backup de vez em quando.'}</p></div>`};

V.lixo=()=>{const nome={partidas:p=>`Partida ${p.numero}: ${p.eq.v.nome} x ${p.eq.a.nome}`,fila:i=>'Fila: '+nomeFila(i),favs:f=>'Favorita: '+f.nome};
 const L=['partidas','fila','favs'].flatMap(s=>D[s].filter(x=>x.deleted_at&&(s!=='partidas'||x.status==='finalizada')).map(x=>({s,x})));
 L.sort((a,b)=>b.x.deleted_at.localeCompare(a.x.deleted_at));
 return cab('Lixeira')+(L.length?L.map(({s,x})=>`<div class=card><div>${esc(nome[s](x))}</div><div class=sub>Excluído em ${fmt(x.deleted_at)}</div><button class=p style="width:100%;margin-top:8px" data-a=restaura data-s=${s} data-id=${x.id}>Restaurar</button></div>`).join(''):'<p class=sub>Nada excluído. Partidas, fila e favoritas que você excluir ficam aqui.</p>')};
/* ---------- ações ---------- */
const A={
 ir:d=>{location.hash=d.v},fechar:()=>resp(false),sim:()=>resp(true),nao:()=>resp(false),
 ok:()=>resp(Array.from({length:dlg._q},(_,i)=>$('q'+i).value.trim())),
 modo:d=>{fm.modo=d.v;['duplas','individual'].forEach(m=>$('m-'+m).classList.toggle('on-btn',m===d.v))},
 lim:d=>{$('lim').value=d.v},
 dif:(d,b)=>{const on=b.dataset.on!=='1';b.dataset.on=on?1:0;b.textContent='Exigir 2 pontos de diferença: '+(on?'sim':'não')},
 criar:()=>{const n=+$('lim').value;if(!(n>=1&&n<=99))return aviso('Informe de 1 a 99 pontos.');
  salvar('sessoes',{nome:$('sn').value.trim()||nomePadrao(),local:'Praia de Tubarão',data:agora().slice(0,10),modo:fm.modo,limite:n,dif2:$('dif').dataset.on==='1',status:'ativa'});
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().then(r=>protegido=r);render()},
 ponto:d=>{const p=cur();if(venc(p))return aviso('Partida decidida. Finalize ou desfaça o último ponto.');
  salvar('eventos',{partida_id:p.id,lado:d.l,seq:Math.max(0,...evs(p).map(e=>e.seq))+1,ts:agora()});vibra();render()},
 desfazer:()=>{const l=evs(cur()).filter(e=>!e.deleted_at).pop();if(l){apagar('eventos',l);aviso('Ponto desfeito');render()}},
 zerar:async()=>{const p=cur();if(await confirmar('Reiniciar o placar?<br><span class=sub>Os pontos podem ser recuperados em Pontos, no botão Voltar.</span>','Reiniciar')){evs(p).filter(e=>!e.deleted_at).forEach(e=>apagar('eventos',e));render()}},
 finalizar,pontos:listaPontos,
 rm:d=>{const e=D.eventos.find(x=>x.id===d.id);if(e.deleted_at){e.deleted_at=null;salvar('eventos',e)}else apagar('eventos',e);listaPontos();render()},
 nome:async d=>{const p=cur(),v=await perguntar('Nome da equipe',[{ph:'Nome',val:p.eq[d.l].nome}]);if(!v)return;p.eq[d.l].nome=v[0]||padrao(d.l);salvar('partidas',p);render()},
 jogs:async d=>{const p=cur(),j=p.eq[d.l].jog,v=await perguntar('Jogadores',[{ph:'Jogador 1',val:j[0]||''},{ph:'Jogador 2',val:j[1]||''}]);if(!v)return;p.eq[d.l].jog=v.filter(Boolean);salvar('partidas',p);render()},
 salvafav:d=>{const t=cur().eq[d.l];salvar('favs',{nome:t.nome,jog:[...t.jog]});aviso('Equipe favoritada');render()},
 usafav:d=>{const f=D.favs.find(x=>x.id===d.id),p=cur();if(!p)return aviso('Crie uma partida primeiro.');p.eq[d.l]={nome:f.nome,jog:[...f.jog]};salvar('partidas',p);aviso('Equipe aplicada');render()},
 delfav:async d=>{if(await confirmar('Excluir esta equipe favorita?'))apagar('favs',D.favs.find(x=>x.id===d.id)),render()},
 nova:()=>{novaPartida();location.hash='placar';render()},
 rotac:d=>modalRotacao(D.partidas.find(p=>p.id===d.id)),
 rodar:d=>{rodar(D.partidas.find(p=>p.id===d.id));resp(false);location.hash='placar';render();aviso('Rodada montada')},
 addfila:()=>{const d=ses().modo==='duplas',n=[$('f1').value.trim()];if(d)n.push($('f2').value.trim());
  if(n.some(x=>!x))return aviso(d?'Informe os dois nomes da dupla.':'Informe o nome.');
  if(!d&&fila().some(i=>nomeFila(i).toLowerCase()===n[0].toLowerCase()))return aviso('Esse nome já está na fila.');
  entraFila(n);render();$('f1').focus()},
 sobe:d=>mover(d.id,-1),desce:d=>mover(d.id,1),
 tira:async d=>{const i=D.fila.find(x=>x.id===d.id);if(await confirmar(`Tirar <b>${esc(nomeFila(i))}</b> da fila?`,'Tirar')){apagar('fila',i);render()}},
 quadra:d=>{const p=cur(),n=l=>p?esc(p.eq[l].nome):padrao(l);modal(`<h1 style="font-size:22px">Colocar na quadra</h1><p class=sub>${p?'A equipe que sair vai para o fim da fila (modo duplas).':'Vai abrir uma partida nova.'}</p><div class=row><button class=r data-a=quad data-id=${d.id} data-l=v>${n('v')}</button><button class=b data-a=quad data-id=${d.id} data-l=a>${n('a')}</button></div><button style="width:100%" data-a=fechar>Cancelar</button>`)},
 quad:d=>{resp(false);entrarQuadra(d.id,d.l);render();aviso('Na quadra')},
 hdet:d=>{const p=D.partidas.find(x=>x.id===d.id);let a=0,b=0;const seq=evs(p).filter(e=>!e.deleted_at).map(e=>{e.lado==='v'?a++:b++;return`<i class=${e.lado}>${a}-${b}</i>`}).join('');modal(`<h1 style="font-size:22px">Partida ${p.numero}</h1><p>${esc(p.eq.v.nome)} <b>${p.final.v}</b> x <b>${p.final.a}</b> ${esc(p.eq.a.nome)}</p><p class=sub>${esc(p.eq.v.jog.join(' e ')||'sem jogadores')} contra ${esc(p.eq.a.jog.join(' e ')||'sem jogadores')}<br>${fmt(p.inicio)} até ${fmt(p.fim)}</p><div class=seq>${seq}</div><div class=row><button class=d data-a=hdel data-id=${p.id}>Excluir</button><button class=p data-a=fechar>Fechar</button></div>`)},
 hdel:async d=>{if(await confirmar('Excluir esta partida do histórico?','Excluir')){apagar('partidas',D.partidas.find(x=>x.id===d.id));render()}},
 csalvar:()=>{const s=ses(),n=+$('lim').value;if(!(n>=1&&n<=99))return aviso('Informe de 1 a 99 pontos.');s.limite=n;s.dif2=$('dif').dataset.on==='1';salvar('sessoes',s);const p=cur();if(p){p.limite=n;p.dif2=s.dif2;salvar('partidas',p)}aviso('Regras salvas')},
 cmodo:async()=>{const s=ses(),n=s.modo==='duplas'?'individual':'duplas';if(await confirmar(`Trocar para o modo <b>${n}</b>?<br><span class=sub>Quem já está na fila continua como está.</span>`,'Trocar',false)){s.modo=n;salvar('sessoes',s);render()}},
 encerrar:async()=>{const s=ses();if(await confirmar('Encerrar a sessão de hoje?<br><span class=sub>O histórico fica guardado. Partida sem final é descartada.</span>','Encerrar')){const p=cur();if(p)p.status='cancelada',salvar('partidas',p);s.status='encerrada';salvar('sessoes',s);location.hash='home';render()}},
 exporta:()=>{const o={app:'volei-tubarao',versao:1,exportado_em:agora()};ST.forEach(s=>o[s]=D[s]);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:'application/json'}));a.download='volei-backup-'+agora().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3e4)},
 importa:()=>$('imp').click(),
 lnome:()=>{const n=$('un').value.trim();if(!n)return aviso('Digite seu nome.');L.nome=n;L.etapa='pin1';render()},
 kdel:()=>{L.pin=L.pin.slice(0,-1);render()},
 lvolta:()=>{L.pin='';if(L.troca)entrou();else L.etapa='nome';render()},
 key:async d=>{if(L.lock>Date.now())return aviso('Aguarde alguns segundos.');if(L.pin.length>=4)return;L.pin+=d.v;vibra();if(L.pin.length<4)return render();
  const pin=L.pin;L.pin='';L.err='';
  if(L.etapa==='pin1'){L.p1=pin;L.etapa='pin2'}
  else if(L.etapa==='pin2'){if(pin!==L.p1){L.etapa='pin1';L.err='Os PINs não batem. Comece de novo.'}else{const u=getU()||{},salt=uid();u.nome=L.nome||u.nome;u.salt=salt;u.hash=await hash(pin,salt);try{localStorage.setItem('vt_user',JSON.stringify(u))}catch(e){aviso('Não foi possível salvar o PIN neste navegador.')}entrou()}}
  else{const u=getU();if(await hash(pin,u.salt)===u.hash)entrou();else{L.err='PIN incorreto.';if(++L.fail>=5){L.lock=Date.now()+3e4;L.fail=0;L.err='Muitas tentativas. Espere 30 segundos.'}}}
  render()},
 esqueci:async()=>{if(await confirmar('Sem o PIN, só é possível recomeçar do zero.<br><span class=sub>Isso apaga todas as partidas e filas deste aparelho. Se tiver backup, importe depois.</span>','Apagar tudo')){await Promise.all(ST.map(s=>new Promise(ok=>{const r=tx(s).clear();r.onsuccess=r.onerror=ok;D[s]=[]})));try{localStorage.removeItem('vt_user')}catch(e){}L.etapa=null;render()}},
 bloquear:()=>{logado=false;L.etapa=null;L.pin='';if(dlg.open)dlg.close();render()},
 trocapin:()=>{L.etapa='pin1';L.troca=true;L.pin='';L.err='';logado=false;render()},
 trocanome:async()=>{const u=getU(),v=await perguntar('Seu nome',[{ph:'Nome',val:u.nome}]);if(v&&v[0]){u.nome=v[0];localStorage.setItem('vt_user',JSON.stringify(u));render()}},
 compartilha:async()=>{const s=ses(),l=vivos('partidas').filter(p=>p.status==='finalizada'&&(!s||p.sessao_id===s.id)).sort((a,b)=>a.fim.localeCompare(b.fim)),t='Vôlei Tubarão'+(s?' – '+s.nome:'')+'\n'+l.map(p=>p.numero+'. '+p.eq.v.nome+' '+p.final.v+' x '+p.final.a+' '+p.eq.a.nome).join('\n');try{if(navigator.share)await navigator.share({text:t});else{await navigator.clipboard.writeText(t);aviso('Resumo copiado')}}catch(e){}},
 restaura:d=>{const x=D[d.s].find(y=>y.id===d.id);x.deleted_at=null;salvar(d.s,x);aviso('Restaurado');render()}
};
function mover(id,k){const f=fila(),i=f.findIndex(x=>x.id===id),j=i+k;if(j<0||j>=f.length)return;const a=f[i].ordem;f[i].ordem=f[j].ordem;f[j].ordem=a;salvar('fila',f[i]);salvar('fila',f[j]);render()}
async function importar(f){try{const o=JSON.parse(await f.text());if(o.app!=='volei-tubarao')throw 0;
 if(!await confirmar('Importar este backup?<br><span class=sub>Nada é apagado. Registros mais novos do arquivo substituem os do aparelho.</span>','Importar',false))return;
 let n=0;ST.forEach(s=>(o[s]||[]).forEach(r=>{const x=D[s].find(y=>y.id===r.id);if(!x){D[s].push(r);tx(s).put(r);n++}else if(r.updated_at>x.updated_at){Object.assign(x,r);tx(s).put(x);n++}}));aviso(n+' registros importados');render()}catch(e){aviso('Arquivo inválido. Nada foi alterado.')}}
document.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t)return;const f=A[t.dataset.a];if(f){e.preventDefault();f(t.dataset,t)}});
document.addEventListener('input',e=>{if(e.target.id==='busca'){const q=e.target.value.toLowerCase().trim();document.querySelectorAll('[data-t]').forEach(c=>{c.style.display=c.dataset.t.includes(q)?'':'none'})}});
addEventListener('error',()=>aviso('Algo deu errado. Seus dados estão salvos.'));addEventListener('unhandledrejection',()=>aviso('Algo deu errado. Seus dados estão salvos.'));
document.addEventListener('change',e=>{if(e.target.id==='imp'&&e.target.files[0]){importar(e.target.files[0]);e.target.value=''}});

/* ---------- tela e tela acesa ---------- */
async function luz(on){try{if(on&&!wl&&'wakeLock' in navigator){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null})}else if(!on&&wl){await wl.release();wl=null}}catch(e){}}
const rota=()=>(location.hash||'#home').slice(1);
function render(){if(!logado){luz(false);document.body.className='login';$('app').innerHTML=loginView();return}let r=rota();if(!V[r]||(!ses()&&r!=='cfg'))r='home';const j=r==='placar'&&!!cur();document.body.className=j?'placar':'';$('app').innerHTML=V[r]();luz(j)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)oculto=Date.now();else if(logado&&oculto&&Date.now()-oculto>6e5){logado=false;L.etapa=null;if(dlg.open)dlg.close();render()}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&document.body.classList.contains('placar'))luz(true)});
(async()=>{try{db=await abrir();await carregar()}catch(e){document.body.textContent='Não foi possível abrir o armazenamento deste navegador.';return}
 try{dev=localStorage.getItem('dev')||uid();localStorage.setItem('dev',dev)}catch(e){dev=uid()}
 if(navigator.storage&&navigator.storage.persisted)navigator.storage.persisted().then(r=>{protegido=r});
 addEventListener('hashchange',render);render();
 if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{})})();
