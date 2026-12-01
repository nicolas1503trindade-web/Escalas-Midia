import React, { useEffect, useMemo, useState } from 'react';
import { supabase, isConfigured } from './lib/supabase';
import { CalendarDays, Camera, Monitor, Laptop, LogOut, Plus, RefreshCw, Users, X, Check, AlertCircle } from 'lucide-react';

const roles = ['PC', 'Notebook', 'Câmera'];
const iconFor = (role) => role === 'PC' ? Monitor : role === 'Notebook' ? Laptop : Camera;
const fmt = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR', { weekday:'long', day:'2-digit', month:'long' });
const today = new Date().toISOString().slice(0,10);

export default function App() {
  const [session,setSession] = useState(null);
  const [profile,setProfile] = useState(null);
  const [profileError,setProfileError] = useState('');
  const [services,setServices] = useState([]);
  const [members,setMembers] = useState([]);
  const [requests,setRequests] = useState([]);
  const [loading,setLoading] = useState(true);
  const [notice,setNotice] = useState('');
  const [authMode,setAuthMode] = useState('login');
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [fullName,setFullName] = useState('');
  const [tab,setTab] = useState('escala');
  const [showCreate,setShowCreate] = useState(false);
  const [showUnavailable,setShowUnavailable] = useState(null);
  const [form,setForm] = useState({title:'Culto', date:today, time:'19:30', type:'Culto regular', notes:''});
  const [assignments,setAssignments] = useState({});

  useEffect(() => {
    if (!isConfigured) { setLoading(false); return; }
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session) loadData(); else { setProfile(null); setServices([]); setLoading(false); } }, [session]);
  useEffect(() => {
    if (!session) return;
    const channel = supabase.channel('escalas-midia-live')
      .on('postgres_changes', {event:'*', schema:'public', table:'services'}, () => loadData())
      .on('postgres_changes', {event:'*', schema:'public', table:'assignments'}, () => loadData())
      .on('postgres_changes', {event:'*', schema:'public', table:'swap_requests'}, () => loadData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [session]);

  async function loadData() {
    setLoading(true);
    const [profileResult, servicesResult, membersResult, requestsResult] = await Promise.all([
      supabase.from('profiles').select('id,full_name,email,role').eq('id',session.user.id).maybeSingle(),
      supabase.from('services').select('*, assignments(*, profiles(full_name))').order('service_date',{ascending:true}),
      supabase.from('profiles').select('id,full_name,email,role').order('full_name'),
      supabase.from('swap_requests').select('*, services(title,service_date), requester:profiles!swap_requests_requester_id_fkey(full_name), suggested:profiles!swap_requests_suggested_member_id_fkey(full_name)').order('created_at',{ascending:false})
    ]);
    if (profileResult.error) {
      setProfileError(profileResult.error.message);
      setProfile(null);
    } else {
      setProfileError('');
      setProfile(profileResult.data);
    }
    if (servicesResult.error) setNotice('Erro ao carregar escalas: ' + servicesResult.error.message);
    if (membersResult.error) setNotice('Erro ao carregar equipe: ' + membersResult.error.message);
    if (requestsResult.error) setNotice('Erro ao carregar solicitações: ' + requestsResult.error.message);
    setServices(servicesResult.data||[]);
    setMembers(membersResult.data||[]);
    setRequests(requestsResult.data||[]);
    setLoading(false);
  }

  async function signIn(e) {
    e.preventDefault(); setNotice('');
    const fn = authMode === 'login' ? supabase.auth.signInWithPassword({email,password}) : supabase.auth.signUp({email,password,options:{data:{full_name:fullName}}});
    const {error} = await fn;
    if (error) setNotice(error.message);
    else if (authMode === 'signup') setNotice('Cadastro realizado. Se a confirmação por e-mail estiver ativa, confirme seu endereço antes de entrar.');
  }
  async function signOut(){ await supabase.auth.signOut(); }
  async function createService(e) {
    e.preventDefault();
    const {data,error} = await supabase.from('services').insert({title:form.title,service_date:form.date,time:form.time,type:form.type,notes:form.notes,created_by:session.user.id}).select().single();
    if(error){setNotice(error.message);return;}
    const rows = roles.filter(role=>assignments[role]).map(role=>({service_id:data.id,role,member_id:assignments[role]}));
    if(rows.length){const {error:ae}=await supabase.from('assignments').insert(rows); if(ae)setNotice(ae.message);}
    setShowCreate(false); setAssignments({}); await loadData();
  }
  async function requestSwap(serviceId) {
    const reason = document.getElementById('reason')?.value?.trim();
    const suggested = document.getElementById('suggested')?.value || null;
    if(!reason){setNotice('Informe o motivo para solicitar a troca.');return;}
    const {error}=await supabase.from('swap_requests').insert({service_id:serviceId,requester_id:session.user.id,reason,suggested_member_id:suggested||null});
    if(error)setNotice(error.message); else {setNotice('Solicitação enviada ao administrador.');setShowUnavailable(null);await loadData();}
  }
  async function decideRequest(id,status,serviceId,requesterId,suggestedId) {
    const {error}=await supabase.from('swap_requests').update({status,reviewed_by:session.user.id}).eq('id',id);
    if(error){setNotice(error.message);return;}
    if(status==='approved' && suggestedId){
      const {error:ae}=await supabase.from('assignments').update({member_id:suggestedId}).eq('service_id',serviceId).eq('member_id',requesterId);
      if(ae)setNotice(ae.message);
    }
    await loadData();
  }
  const isAdmin = profile?.role === 'admin';
  const myAssignments = useMemo(()=>services.flatMap(s=>(s.assignments||[]).filter(a=>a.member_id===session?.user?.id).map(a=>({...a,service:s}))),[services,session]);
  if (!isConfigured) return <SetupScreen/>;
  if (!session) return <div className="auth-wrap"><div className="auth-card"><Brand/><p className="eyebrow">MINISTÉRIO DE MÍDIA</p><h1>{authMode==='login'?'Bem-vindo de volta':'Criar acesso'}</h1><p className="muted">Consulte suas escalas e acompanhe as programações.</p><form onSubmit={signIn} className="stack">{authMode==='signup'&&<label>Nome completo<input value={fullName} onChange={e=>setFullName(e.target.value)} required placeholder="Seu nome"/></label>}<label>E-mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="voce@email.com"/></label><label>Senha<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength="6" placeholder="Mínimo de 6 caracteres"/></label><button className="primary wide">{authMode==='login'?'Entrar':'Criar conta'}</button></form>{notice&&<p className="notice">{notice}</p>}<button className="link" onClick={()=>{setAuthMode(authMode==='login'?'signup':'login');setNotice('')}}>{authMode==='login'?'Ainda não tem acesso? Criar conta':'Já tem uma conta? Entrar'}</button></div></div>;
  return <div className="app-shell">
    <aside className="sidebar"><Brand/><div className="side-label">MENU PRINCIPAL</div><button className={tab==='escala'?'nav active':'nav'} onClick={()=>setTab('escala')}><CalendarDays/> Escalas</button><button className={tab==='minhas'?'nav active':'nav'} onClick={()=>setTab('minhas')}><Users/> Minhas funções</button>{isAdmin&&<><div className="side-label">ADMINISTRAÇÃO</div><button className={tab==='pedidos'?'nav active':'nav'} onClick={()=>setTab('pedidos')}><RefreshCw/> Pedidos de troca <span className="count">{requests.filter(r=>r.status==='pending').length}</span></button><button className={tab==='equipe'?'nav active':'nav'} onClick={()=>setTab('equipe')}><Users/> Equipe</button></>}<div className="side-bottom"><div className="user-chip"><div className="avatar">{(profile?.full_name||session.user.email)[0].toUpperCase()}</div><div><b>{profile?.full_name||session.user.email}</b><small>{isAdmin?'Administrador':'Membro'}</small></div></div><button className="nav" onClick={signOut}><LogOut/> Sair</button></div></aside>
    <main className="main"><header className="topbar"><div><p className="eyebrow">PAINEL DO MINISTÉRIO</p><h1>{tab==='escala'?'Escalas':tab==='minhas'?'Minhas funções':tab==='pedidos'?'Solicitações de troca':'Equipe'}</h1></div><div className="top-actions"><span className="live-dot">● Sincronizado</span>{isAdmin&&<button className="primary" onClick={()=>setShowCreate(true)}><Plus size={17}/> Nova escala</button>}</div></header>
    {notice&&<div className="notice-banner"><AlertCircle size={17}/>{notice}<button onClick={()=>setNotice('')}><X size={16}/></button></div>}
    {!loading&&!isAdmin&&<div className="notice-banner" style={{display:'block',lineHeight:1.6}}>
      <b>Diagnóstico da conta</b><br/>
      Login: {session.user.email||'sem e-mail'}<br/>
      ID do login: {session.user.id}<br/>
      Perfil encontrado: {profile?'sim':'não'}<br/>
      ID do perfil: {profile?.id||'não encontrado'}<br/>
      E-mail do perfil: {profile?.email||'não encontrado'}<br/>
      Função lida pelo site: {profile?.role||'nenhuma'}<br/>
      {profileError&&<>Erro ao consultar perfil: {profileError}</>}
      {!profileError&&!profile&&'O site não encontrou um perfil associado a este login.'}
    </div>}
    {loading?<div className="empty">Carregando escalas...</div>:<>
    {tab==='escala'&&<><div className="welcome"><div><span className="eyebrow light">ORGANIZAÇÃO • SERVIÇO • COMUNHÃO</span><h2>Uma equipe, um propósito.</h2><p>Confira as próximas programações do Ministério de Mídia.</p></div><div className="welcome-icon"><CalendarDays size={54}/></div></div><div className="section-head"><div><h2>Próximas programações</h2><p className="muted">Quarta, sexta, sábado, domingo e eventos especiais.</p></div></div><div className="service-list">{services.filter(s=>s.service_date>=today).map(s=><ServiceCard key={s.id} service={s} currentUser={session.user.id} onUnavailable={()=>setShowUnavailable(s)} isAdmin={isAdmin}/>) }{services.filter(s=>s.service_date>=today).length===0&&<div className="empty">Nenhuma escala publicada ainda.</div>}</div></>}
    {tab==='minhas'&&<div className="service-list">{myAssignments.map(a=><div className="simple-card"><b>{a.role}</b><span>{a.service.title} • {fmt(a.service.service_date)}</span></div>)}{!myAssignments.length&&<div className="empty">Você ainda não possui funções escaladas.</div>}</div>}
    {tab==='pedidos'&&<div className="service-list">{requests.map(r=><div className="request-card"><div><span className={'status '+r.status}>{r.status==='pending'?'Pendente':r.status==='approved'?'Aprovada':'Recusada'}</span><h3>{r.requester?.full_name} — {r.services?.title}</h3><p>{r.services?.service_date&&fmt(r.services.service_date)}</p><p className="muted">{r.reason}</p>{r.suggested?.full_name&&<p>Indicação: <b>{r.suggested.full_name}</b></p>}</div>{r.status==='pending'&&<div className="request-actions"><button className="primary" onClick={()=>decideRequest(r.id,'approved',r.service_id,r.requester_id,r.suggested_member_id)}><Check size={16}/> Aprovar</button><button className="secondary" onClick={()=>decideRequest(r.id,'rejected')}>Recusar</button></div>}</div>)}{!requests.length&&<div className="empty">Nenhuma solicitação recebida.</div>}</div>}
    {tab==='equipe'&&<div className="member-grid">{members.map(m=><div className="member-card"><div className="avatar">{(m.full_name||m.email||'?')[0].toUpperCase()}</div><div><b>{m.full_name||'Sem nome'}</b><p>{m.email}</p><small>{m.role==='admin'?'Administrador':'Membro'}</small></div></div>)}</div>}
    </>}
    </main>
    {showCreate&&<Modal title="Criar nova escala" close={()=>setShowCreate(false)}><form onSubmit={createService} className="stack"><label>Nome da programação<input value={form.title} onChange={e=>setForm({...form,title:e.target.value})} required placeholder="Ex.: Culto de Adoração"/></label><div className="two"><label>Data<input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})} required/></label><label>Horário<input type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})} required/></label></div><label>Tipo<select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option>Culto regular</option><option>Culto extraordinário</option><option>Semana especial</option><option>Evento</option></select></label><label>Observações<textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Informações adicionais..."/></label><div className="assign-box"><b>Definir equipe</b>{roles.map(role=><label className="assign-row" key={role}>{role}<select value={assignments[role]||''} onChange={e=>{const value=e.target.value;const other=Object.entries(assignments).find(([r,id])=>id===value&&r!==role);if(other){setNotice('Cada pessoa só pode ocupar uma função por culto.');return;}setAssignments({...assignments,[role]:value});}}><option value="">Não definido</option>{members.filter(m=>m.role!=='disabled').map(m=><option value={m.id} key={m.id}>{m.full_name}</option>)}</select></label>)}</div><button className="primary wide">Publicar escala</button></form></Modal>}
    {showUnavailable&&<Modal title="Solicitar troca" close={()=>setShowUnavailable(null)}><p className="muted">{showUnavailable.title} • {fmt(showUnavailable.service_date)}</p><label>Motivo<textarea id="reason" placeholder="Conte por que não poderá comparecer..." required/></label><label>Indicar alguém (opcional)<select id="suggested"><option value="">Sem indicação</option>{members.filter(m=>m.id!==session.user.id).map(m=><option value={m.id} key={m.id}>{m.full_name}</option>)}</select></label><button className="primary wide" onClick={()=>requestSwap(showUnavailable.id)}>Enviar solicitação</button></Modal>}
  </div>;
}

function Brand(){return <div className="brand"><div className="brand-mark"><Camera size={21}/></div><div><b>ESCALAS</b><span>MÍDIA</span></div></div>}
function ServiceCard({service,currentUser,onUnavailable,isAdmin}){
  const assigned=service.assignments||[];
  return <article className="service-card"><div className="date-block"><b>{new Date(`${service.service_date}T12:00:00`).getDate()}</b><span>{new Date(`${service.service_date}T12:00:00`).toLocaleDateString('pt-BR',{month:'short'})}</span></div><div className="service-main"><div className="service-title"><div><span className="tag">{service.type}</span><h3>{service.title}</h3><p>{fmt(service.service_date)} • {service.time}</p></div>{!isAdmin&&assigned.some(a=>a.member_id===currentUser)&&<button className="secondary small" onClick={onUnavailable}>Não posso neste dia</button>}</div><div className="roles">{roles.map(role=>{const a=assigned.find(x=>x.role===role);const Icon=iconFor(role);return <div className="role-pill" key={role}><Icon size={17}/><span>{role}</span><b>{a?.profiles?.full_name||'A definir'}</b></div>})}</div>{service.notes&&<p className="service-notes">{service.notes}</p>}</div></article>
}
function Modal({title,close,children}){return <div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&close()}><div className="modal"><div className="modal-head"><h2>{title}</h2><button onClick={close}><X/></button></div>{children}</div></div>}
function SetupScreen(){return <div className="setup"><div className="auth-card"><Brand/><h1>Vamos conectar seu sistema</h1><p className="muted">O projeto já está preparado. Para ativar login, escalas compartilhadas e solicitações de troca, configure as credenciais do seu projeto Supabase.</p><ol><li>Abra o projeto no Supabase.</li><li>Execute o arquivo <b>supabase/schema.sql</b> no SQL Editor.</li><li>Configure as variáveis <b>VITE_SUPABASE_URL</b> e <b>VITE_SUPABASE_PUBLISHABLE_KEY</b>.</li><li>Execute <b>npm install</b> e <b>npm run dev</b>.</li></ol><p className="notice">Nenhuma senha ou chave secreta deve ser colocada no código público.</p></div></div>}