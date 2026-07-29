import React,{useState,useEffect,useRef,useCallback,createContext,useContext} from 'react';
import {confirmTwice,daysLeft,dbNextInvoiceNumber,dbSoftDeleteSession,dbUpsertBooking,dbUpsertClient,dbUpsertSession,fmt,fmtDate,fmtShort,getInvNum,isReturning,makeExpiryFromDays,safeOp,sb,uid} from '../lib/core.jsx';
import {StatusDrop,useToast} from './ui.jsx';
import {BookingDetail,BookingEditForm,BookingForm,SessionForm} from './booking.jsx';


/* ── BOOKING LIST ── */
export function BookingList({bookings,sessions,onSelect,onRefresh}){
  const[fSess,setFS]=useState('all');const[fStat,setFSt]=useState('all');const[fType,setFT]=useState('all');const[fPaid,setFP]=useState('all');
  const[search,setSearch]=useState('');const[fExpiring,setFExpiring]=useState(false);
  const[collapsed,setCollapsed]=useState({});
  function toggleCollapse(sid){setCollapsed(p=>({...p,[sid]:!p[sid]}));}
  async function handleStatus(id,status){const b=bookings.find(x=>x.id===id);if(!b)return;try{await safeOp(dbUpsertBooking,{...b,status});await onRefresh();toast('Status updated');}catch{toast('Error');}}
  async function handlePaid(id){const b=bookings.find(x=>x.id===id);if(!b)return;try{await safeOp(dbUpsertBooking,{...b,paid:!b.paid});await onRefresh();toast(b.paid?'Marked unpaid':'Marked paid');}catch{toast('Error');}}
  function toggleSelect(id){setSelected(p=>{const n=new Set(p);n.has(id)?n.delete(id):n.add(id);return n;});}
  async function bulkUpdate(changes){
    const ids=[...selected];for(const id of ids){const b=bookings.find(x=>x.id===id);if(b)await safeOp(dbUpsertBooking,{...b,...changes});}
    await onRefresh();setSelected(new Set());setSelectMode(false);toast(`Updated ${ids.length} booking${ids.length!==1?'s':''}`);
  }
  const filtered=bookings.filter(b=>{
    if(fSess!=='all'&&b.sessionId!==fSess)return false;
    if(fStat!=='all'&&b.status!==fStat)return false;
    if(fType!=='all'&&b.pkgType!==fType)return false;
    if(fPaid==='paid'&&!b.paid)return false;if(fPaid==='unpaid'&&b.paid)return false;
    if(fExpiring){const dl=daysLeft(b.expiry);const isDig=b.pkgType==='digital'||b.pkgType==='both';if(!isDig||dl>7||dl<0)return false;}
    if(search&&!b.name.toLowerCase().includes(search.toLowerCase())&&!b.phone.includes(search))return false;
    return true;
  }).sort((a,b)=>(b.rush?1:0)-(a.rush?1:0));

  const isFlat=fSess!=='all';
  const sessMap={};sessions.forEach(s=>{sessMap[s.id]=s;});
  let groups=[];
  if(isFlat){
    groups=[{sess:null,items:filtered}];
  }else{
    const bySession={};
    filtered.forEach(b=>{if(!bySession[b.sessionId])bySession[b.sessionId]=[];bySession[b.sessionId].push(b);});
    groups=Object.entries(bySession).map(([sid,items])=>({sess:sessMap[sid]||null,items})).sort((a,b)=>{const am=Math.max(...a.items.map(x=>x.created));const bm=Math.max(...b.items.map(x=>x.created));return bm-am;});
  }

  if(!bookings.length) return(<div className="empty"><p style={{fontSize:32,marginBottom:8}}>📋</p><p>No bookings yet.</p></div>);

  return(
    <div>
      <div className="filter-bar">
        <input className="filter-search" placeholder="Name or phone..." value={search} onChange={e=>setSearch(e.target.value)}/>
        <select className="filter-select" value={fSess} onChange={e=>setFS(e.target.value)}><option value="all">All sessions</option>{sessions.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </div>
      <div className="filter-bar">
        {[['all','All status'],['ordered','Ordered'],['processing','Processing'],['delivered','Delivered']].map(([v,l])=>(<button key={v} className={`filter-pill${fStat===v?' filter-pill--on':''}`} onClick={()=>setFSt(v)}>{l}</button>))}
      </div>
      <div className="filter-bar">
        {[['all','All types'],['digital','Digital'],['both','D+Print'],['print','Print'],['custom','Custom']].map(([v,l])=>(<button key={v} className={`filter-pill${fType===v?' filter-pill--on':''}`} onClick={()=>setFT(v)}>{l}</button>))}
        <span style={{width:1,height:16,background:'var(--border)',flexShrink:0}}/>
        {[['all','All'],['paid','Paid'],['unpaid','Unpaid']].map(([v,l])=>(<button key={v} className={`filter-pill${fPaid===v?' filter-pill--on':''}`} onClick={()=>setFP(v)}>{l}</button>))}
        <span style={{width:1,height:16,background:'var(--border)',flexShrink:0}}/>
        <button className={`filter-pill${fExpiring?' filter-pill--on':''}`} onClick={()=>setFExpiring(p=>!p)}>Expiring ≤7d</button>
      </div>
      {filtered.length===0&&<div className="empty"><p>No bookings match.</p></div>}
      {groups.map(({sess,items})=>{
        const sid=sess?.id||'unknown';const isCollapsed=collapsed[sid];const color=sess?.color;
        return(
          <div key={sid} style={{marginBottom:4}}>
            {!isFlat&&sess&&(
              <div className="sess-group-header" onClick={()=>toggleCollapse(sid)}>
                {color&&<span className="sess-color-dot" style={{background:color}}/>}
                <span style={{fontWeight:700,flex:1}}>{sess.name}{sess.date?` · ${fmtShort(sess.date)}`:''}</span>
                <span className="text-hint" style={{fontSize:12}}>{items.length} booking{items.length!==1?'s':''}</span>
                <span style={{fontSize:12,marginLeft:6}}>{isCollapsed?'▶':'▼'}</span>
              </div>
            )}
            {!isCollapsed&&items.map(b=>{
              const dl=b.expiry?daysLeft(b.expiry):null;const isExpiring=dl!==null&&dl<=7&&dl>=0&&(b.pkgType==='digital'||b.pkgType==='both');
              const ret=isReturning(b,bookings);
              return(
                <div key={b.id} className={`booking-item${b.rush?' booking-item--rush':''}`} style={{position:'relative'}} onClick={()=>onSelect(b)}>
                  {color&&!isFlat&&<span className="booking-color-stripe" style={{background:color}}/>}
                  <div className="booking-item__info">
                    <p className="booking-item__name">{b.rush&&<span className="badge badge--rush" style={{marginRight:4}}>Rush</span>}{b.name}{ret&&<span className="badge badge--returning" style={{marginLeft:4}}>Returning</span>}</p>
                    <p className="text-hint">{b.phone}{b.email?` · ${b.email}`:''}</p>
                    <p className="text-hint">{fmtDate(b.created)}{b.nums?.length>0?` · Images: ${b.nums.map(n=>'#'+n).join(', ')}`:''}
                      {isExpiring&&<span className="badge badge--warn" style={{marginLeft:6}}>Expires in {dl}d</span>}
                    </p>
                  </div>
                  <div className="booking-item__right">
                    <span className={`badge badge--${b.pkg==='custom'?'custom':b.pkgType}`}>{b.pkgName}</span>
                    <span className="booking-item__total">{fmt(b.total)}</span>
                    <span className={`badge ${b.status==='delivered'?'badge--digital':b.status==='processing'?'badge--both':'badge--custom'}`}>{b.status}</span>
                    <span className={`badge ${b.paid?'badge--print':'badge--custom'}`}>{b.paid?'Paid':'Unpaid'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/* ── PRINT QUEUE ── */
export function PrintQueuePanel({bookings,sessions,onSelect,onRefresh}){
  const toast=useToast();
  const printJobs=bookings.filter(b=>(b.pkgType==='print'||b.pkgType==='both')&&b.status!=='delivered').sort((a,b)=>{if(a.rush!==b.rush)return b.rush?1:-1;return a.created-b.created;});
  async function handleStatus(id,status){const b=bookings.find(x=>x.id===id);if(!b)return;try{await safeOp(dbUpsertBooking,{...b,status});await onRefresh();toast('Status updated');}catch{toast('Error');}}
  async function markAll(status){
    if(!printJobs.length)return;
    if(!window.confirm(`Mark all ${printJobs.length} job${printJobs.length!==1?'s':''} in the queue as "${status==='processing'?'Processing':'Delivered'}"?`))return;
    for(const b of printJobs){await safeOp(dbUpsertBooking,{...b,status});}
    await onRefresh();toast(`Marked ${printJobs.length} as ${status==='processing'?'Processing':'Delivered'}`);
  }
  function printChecklist(){
    const rows=printJobs.map(b=>{
      const sess=sessions.find(s=>s.id===b.sessionId);
      const imgs=b.nums?.length>0?b.nums.map(n=>'#'+n).join(', '):'—';
      const notes=(b.notes||'').replace(/</g,'&lt;').replace(/\n/g,'<br/>');
      return `<tr><td style="padding:8px;border:1px solid #ccc;">${b.rush?'⚡ ':''}${b.name}</td><td style="padding:8px;border:1px solid #ccc;">${b.pkgName}</td><td style="padding:8px;border:1px solid #ccc;">${imgs}</td><td style="padding:8px;border:1px solid #ccc;">${sess?.name||''}</td><td style="padding:8px;border:1px solid #ccc;font-size:12px;">${notes}</td><td style="padding:8px;border:1px solid #ccc;">☐</td></tr>`;
    }).join('');
    const html=`<!DOCTYPE html><html><head><title>Print Queue Checklist</title><style>body{font-family:Arial,sans-serif;padding:20px;}h1{font-size:18px;}table{width:100%;border-collapse:collapse;margin-top:12px;}th{padding:8px;border:1px solid #ccc;background:#f0f0f0;text-align:left;}@media print{body{padding:0;}}</style></head><body><h1>Print Queue Checklist — ${new Date().toLocaleDateString('en-AU')}</h1><p>${printJobs.length} job(s)</p><table><thead><tr><th>Client</th><th>Package</th><th>Images</th><th>Session</th><th>Notes</th><th>Done</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
    const w=window.open('','_blank');if(!w){toast('Allow popups to print');return;}
    w.document.write(html);w.document.close();w.focus();setTimeout(()=>w.print(),300);
  }
  if(!printJobs.length) return(<div className="panel"><div className="empty"><p style={{fontSize:32,marginBottom:8}}>✓</p><p>Print queue is empty.</p><p className="text-hint" style={{marginTop:6}}>All print orders delivered.</p></div></div>);
  return(
    <div className="panel">
      <div className="section-header"><h2>Print Queue</h2><span className="text-hint">{printJobs.length} pending</span></div>
      <div className="filter-bar">
        <button className="btn btn-sm" onClick={printChecklist}>Print checklist</button>
        <button className="btn btn-sm" onClick={()=>markAll('processing')}>Mark all Processing</button>
        <button className="btn btn-sm" onClick={()=>markAll('delivered')}>Mark all Delivered</button>
      </div>
      {printJobs.map(b=>{
        const sess=sessions.find(s=>s.id===b.sessionId);
        return(
          <div key={b.id} className={`print-queue-item${b.rush?' print-queue-item--rush':''}`}>
            <div style={{flex:1,cursor:'pointer',minWidth:0}} onClick={()=>onSelect(b)}>
              <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
                <p style={{fontWeight:700}}>{b.name}</p>
                {b.rush&&<span className="badge badge--rush">Rush</span>}
                <span className={`badge badge--${b.pkg==='custom'?'custom':b.pkgType}`}>{b.pkgName}</span>
              </div>
              <p className="text-hint" style={{marginTop:3}}>{b.nums?.length>0?`Images: ${b.nums.map(n=>'#'+n).join(', ')}`:'No image numbers'} · {sess?.name||'Unknown'}</p>
              {b.notes&&<p className="text-hint" style={{marginTop:4,fontStyle:'italic',whiteSpace:'pre-wrap',background:'var(--surface2)',padding:'6px 8px',borderRadius:'var(--radius-sm)'}}>{b.notes}</p>}
            </div>
            <div onClick={e=>e.stopPropagation()}><StatusDrop value={b.status} onChange={status=>handleStatus(b.id,status)}/></div>
          </div>
        );
      })}
    </div>
  );
}

/* ── CLIENTS PANEL ── */
export function ClientsPanel({bookings,sessions,clients,onRefreshClients}){
  const toast=useToast();
  const[search,setSearch]=useState('');const[selected,setSelected]=useState(null);
  const[crmNotes,setCrmNotes]=useState('');const[notesSaving,setNotesSaving]=useState(false);
  const clientMap={};
  bookings.forEach(b=>{const key=b.phone;if(!clientMap[key]){clientMap[key]={name:b.name,phone:b.phone,email:b.email||'',bookings:[],firstSeen:b.created};}clientMap[key].bookings.push(b);if(b.created<clientMap[key].firstSeen)clientMap[key].firstSeen=b.created;});
  const crmMap={};(clients||[]).forEach(c=>{crmMap[c.id]=c;});
  Object.values(clientMap).forEach(c=>{const crm=crmMap[c.phone];c.vip=crm?.vip??false;c.notes=crm?.notes??'';});
  const clients_=Object.values(clientMap).sort((a,b)=>(b.vip?1:0)-(a.vip?1:0)||b.bookings.length-a.bookings.length).filter(c=>!search||c.name.toLowerCase().includes(search.toLowerCase())||c.phone.includes(search));
  async function toggleVip(c){
    try{await safeOp(dbUpsertClient,{id:c.phone,name:c.name,notes:c.notes||'',vip:!c.vip});await onRefreshClients();toast(c.vip?'VIP removed':'Marked VIP');}catch{toast('Error');}
  }
  async function saveCrmNotes(c){
    setNotesSaving(true);
    try{await safeOp(dbUpsertClient,{id:c.phone,name:c.name,notes:crmNotes,vip:c.vip});await onRefreshClients();toast('Client notes saved');}catch{toast('Error');}
    finally{setNotesSaving(false);}
  }
  if(selected){
    const c=clientMap[selected];const cbs=c.bookings.sort((a,b)=>b.created-a.created);const total=cbs.reduce((s,b)=>s+b.total,0);
    return(
      <div className="panel">
        <div className="back-row"><button className="btn btn-sm" onClick={()=>setSelected(null)}>Back</button><span style={{fontWeight:700,fontSize:15}}>{c.name}</span>{c.vip&&<span className="badge badge--vip">VIP</span>}</div>
        <div className="card" style={{marginBottom:14}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:10}}>
            <div>
              <p style={{fontWeight:700,fontSize:15}}>{c.name}</p>
              <p className="text-muted">{c.phone}{c.email?` · ${c.email}`:''}</p>
              <p className="text-hint" style={{marginTop:6}}>{cbs.length} booking{cbs.length!==1?'s':''} · {fmt(total)} total · First seen {fmtDate(c.firstSeen)}</p>
            </div>
            <button className={`btn btn-sm ${c.vip?'btn-rush--on':''}`} onClick={()=>toggleVip(c)}>{c.vip?'★ VIP':'☆ Mark VIP'}</button>
          </div>
        </div>
        <div className="card" style={{marginBottom:14}}>
          <div className="sec-label">Client notes <span style={{fontWeight:400,textTransform:'none',fontSize:11,letterSpacing:0}}>(CRM — separate from booking notes)</span></div>
          <textarea className="notes-area" placeholder="e.g. always wants 2 extra prints, allergic to flash, prefers WhatsApp..." value={crmNotes||c.notes||''} onChange={e=>setCrmNotes(e.target.value)} onFocus={()=>{if(!crmNotes)setCrmNotes(c.notes||'');}}/>
          <div style={{marginTop:6}}><button className="btn btn-sm btn-primary" disabled={notesSaving} onClick={()=>saveCrmNotes(c)}>{notesSaving?'Saving...':'Save client notes'}</button></div>
        </div>
        {cbs.map(b=>{const sess=sessions.find(s=>s.id===b.sessionId);return(
          <div key={b.id} className="booking-item" style={{cursor:'default'}}>
            <div className="booking-item__info">
              <p className="booking-item__name">{sess?.name||'Unknown session'}</p>
              <p className="text-hint">{fmtDate(b.created)} · {getInvNum(b)}</p>
            </div>
            <div className="booking-item__right">
              <span className={`badge badge--${b.pkg==='custom'?'custom':b.pkgType}`}>{b.pkgName}</span>
              <span className="booking-item__total">{fmt(b.total)}</span>
              <span className={`badge ${b.paid?'badge--print':'badge--custom'}`}>{b.paid?'Paid':'Unpaid'}</span>
            </div>
          </div>
        );})}
      </div>
    );
  }
  return(
    <div className="panel">
      <div className="section-header"><h2>Clients</h2><span className="text-hint">{clients_.length} unique</span></div>
      <div className="filter-bar"><input className="filter-search" placeholder="Search name or phone..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
      {clients_.length===0?(<div className="empty"><p>No clients yet.</p></div>):clients_.map(c=>{
        const total=c.bookings.reduce((s,b)=>s+b.total,0);const lastB=c.bookings.sort((a,b)=>b.created-a.created)[0];const lastSess=sessions.find(s=>s.id===lastB?.sessionId);
        return(
          <div key={c.phone} className="client-card" onClick={()=>{setSelected(c.phone);setCrmNotes(c.notes||'');}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
              <div>
                <p style={{fontWeight:700}}>{c.name}{c.vip&&<span className="badge badge--vip" style={{marginLeft:6,verticalAlign:'middle'}}>VIP</span>}</p>
                <p className="text-muted">{c.phone}{c.email?` · ${c.email}`:''}</p>
                <p className="text-hint" style={{marginTop:4}}>{c.bookings.length} booking{c.bookings.length!==1?'s':''} · Last: {lastSess?.name||'—'}</p>
              </div>
              <div style={{textAlign:'right',flexShrink:0}}>
                <p style={{fontWeight:700,color:'var(--purple)',fontSize:15}}>{fmt(total)}</p>
                <p className="text-hint" style={{marginTop:2}}>{c.bookings.filter(b=>b.paid).length}/{c.bookings.length} paid</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── OPERATOR PANEL ── */
export function OperatorPanel({sessions,bookings,settings,onRefresh,initialBookingId,onClearJump}){
  const toast=useToast();
  const[view,setView]=useState('main');const[selected,setSelected]=useState(null);const[editSess,setEditSess]=useState(null);const[quickMode,setQuickMode]=useState(false);const[dashOpen,setDashOpen]=useState(null);const[showArchived,setShowArchived]=useState(false);
  useEffect(()=>{
    if(initialBookingId){
      const b=bookings.find(x=>x.id===initialBookingId);
      if(b){setSelected(b);setView('detail');}
      if(onClearJump)onClearJump();
    }
  },[initialBookingId]);
  async function handleSaveSess(s){try{await dbUpsertSession(s);await onRefresh();setEditSess(null);setView('main');toast(sessions.find(x=>x.id===s.id)?'Session updated':'Session created');}catch{toast('Error saving');}}
  async function handleDelSess(sess){if(!confirmTwice('Move this session to Trash? Its bookings remain, and you can restore it within 7 days from Settings → Backup.'))return;try{await dbSoftDeleteSession(sess);await onRefresh();toast('Session moved to Trash');}catch{toast('Error');}}
  async function handleArchiveSess(sess){try{await dbUpsertSession({...sess,archived:!sess.archived});await onRefresh();toast(sess.archived?'Session unarchived':'Session archived');}catch{toast('Error');}}
  function handleDuplicateSess(sess){setEditSess({...sess,_isCopy:true,name:sess.name+' (Copy)'});setView('sess-form');}
  async function handleSaveBooking(b){try{await safeOp(dbUpsertBooking,b);await onRefresh();setSelected(b);setView('detail');toast('Booking created');}catch{toast('Error creating booking');}}
  async function handleSaveEditedBooking(b){try{await safeOp(dbUpsertBooking,b);await onRefresh();setSelected(b);setView('detail');}catch{toast('Error saving');}}
  async function handleDuplicateBooking(b){
    try{
      const invNum=await dbNextInvoiceNumber();
      const nb={...b,id:uid(),invoiceNumber:invNum,nums:[],photos:[],status:'ordered',paid:false,msgSentWa:false,msgSentEmail:false,galleryViews:0,rush:false,created:Date.now(),expiry:makeExpiryFromDays(sessions.find(s=>s.id===b.sessionId)?.expiryDays||14),notes:'',msgOverride:{},deleted:false,deletedAt:null};
      await safeOp(dbUpsertBooking,nb);await onRefresh();setSelected(nb);setView('detail');toast('Booking duplicated');
    }catch{toast('Error duplicating');}
  }
  if(view==='sess-form') return <SessionForm editSess={editSess} onSave={handleSaveSess} onCancel={()=>setView('main')}/>;
  if(view==='booking-form') return <BookingForm sessions={sessions.filter(s=>!s.archived)} bookings={bookings} onSave={handleSaveBooking} onCancel={()=>setView('main')} quickMode={quickMode} settings={settings}/>;
  if(view==='edit-booking'&&selected) return <BookingEditForm booking={selected} sessions={sessions} settings={settings} onSave={handleSaveEditedBooking} onCancel={()=>setView('detail')}/>;
  if(view==='detail'&&selected) return(<BookingDetail booking={selected} sessions={sessions} settings={settings} bookings={bookings} onBack={()=>setView('main')} onRefresh={()=>{onRefresh();}} onEdit={b=>{setSelected(b);setView('edit-booking');}} onDuplicate={handleDuplicateBooking}/>);
  const activeSessions=sessions.filter(s=>!s.archived);
  const archivedSessions=sessions.filter(s=>s.archived);
  const expiringCount=bookings.filter(b=>{const isDig=b.pkgType==='digital'||b.pkgType==='both';if(!isDig)return false;const dl=daysLeft(b.expiry);return dl<=7&&dl>=0;}).length;
  return(
    <div className="panel">
      {expiringCount>0&&<div className="alert alert--warn" style={{marginBottom:14}}>⚠ {expiringCount} gallery link{expiringCount!==1?'s':''} expiring within 7 days. Check the "Expiring ≤7d" filter in Bookings below.</div>}
      <div className="section-header"><h2>Sessions</h2><button className="btn btn-primary btn-sm" onClick={()=>{setEditSess(null);setView('sess-form');}}>+ New session</button></div>
      {activeSessions.length===0?(<div className="empty" style={{padding:'20px 0'}}><p>No sessions yet.</p></div>):(
        <div className="session-list">
          {activeSessions.map(s=>{
            const sb=bookings.filter(b=>b.sessionId===s.id);const rev=sb.reduce((t,b)=>t+b.total,0);const done=sb.filter(b=>b.status==='delivered').length;const paidCount=sb.filter(b=>b.paid).length;
            const capPct=s.capacity?sb.length/s.capacity:0;const revPct=s.revenueTarget?rev/s.revenueTarget:0;const isOpen=dashOpen===s.id;
            return(
              <div key={s.id} className="session-card">
                <div className="session-card__body">
                  <div className="session-poster">{s.poster?<img src={s.poster} alt=""/>:<span className="text-hint" style={{fontSize:10}}>No poster</span>}</div>
                  <div className="session-info">
                    <p className="session-name">{s.name}</p>
                    <div className="session-meta">{s.date&&<span>{fmtShort(s.date)}</span>}{s.time&&<span>{s.time}</span>}{s.location&&<span>{s.location}</span>}</div>
                    {s.capacity&&(<div style={{marginTop:6}}><p className="text-hint" style={{marginBottom:3}}>{sb.length}/{s.capacity} bookings{capPct>=1?' — FULL':capPct>=0.8?' — Nearly full':''}</p><div className="cap-bar"><div className="cap-bar__fill" style={{width:`${Math.min(capPct*100,100)}%`,background:capPct>=1?'var(--red)':capPct>=0.8?'var(--amber)':'var(--purple)'}}/></div></div>)}
                    {s.revenueTarget&&(<div style={{marginTop:4}}><p className="text-hint" style={{marginBottom:3}}>{fmt(rev)} / {fmt(s.revenueTarget)} target {revPct>=1?'✓':''}</p><div className="rev-target-bar"><div className="rev-target-bar__fill" style={{width:`${Math.min(revPct*100,100)}%`,background:revPct>=1?'var(--green)':revPct>=0.7?'var(--amber)':'var(--purple)'}}/></div></div>)}
                    {s.notes&&<p className="text-hint" style={{marginTop:4,fontStyle:'italic',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>"{s.notes}"</p>}
                  </div>
                  <div className="session-actions">
                    <button className="btn btn-xs" onClick={()=>{setEditSess(s);setView('sess-form');}}>Edit</button>
                    <button className="btn btn-xs" onClick={()=>handleDuplicateSess(s)}>Duplicate</button>
                    <button className="btn btn-xs" onClick={()=>handleArchiveSess(s)}>Archive</button>
                    <button className="btn btn-xs btn-danger" onClick={()=>handleDelSess(s)}>Delete</button>
                  </div>
                </div>
                <div className="session-card__footer" onClick={()=>setDashOpen(isOpen?null:s.id)}>
                  <span>{sb.length} booking{sb.length!==1?'s':''}</span><span>{done} delivered</span><span>{paidCount}/{sb.length} paid</span>
                  <span style={{fontWeight:700,color:'var(--purple)'}}>{fmt(rev)}</span><span>{isOpen?'▲':'▼'}</span>
                </div>
                {isOpen&&(<div className="session-dashboard">
                  <div className="dashboard-grid">
                    {[['Digital',fmt(sb.filter(b=>b.pkgType==='digital').reduce((t,b)=>t+b.total,0))],['D+Print',fmt(sb.filter(b=>b.pkgType==='both').reduce((t,b)=>t+b.total,0))],['Print',fmt(sb.filter(b=>b.pkgType==='print'||b.pkgType==='custom').reduce((t,b)=>t+b.total,0))],['Revenue',fmt(rev)],['Paid',`${paidCount}/${sb.length}`],['Outstanding',fmt(sb.filter(b=>!b.paid).reduce((t,b)=>t+b.total,0))]].map(([l,v])=>(<div key={l} className="dashboard-cell"><div className="dashboard-cell__label">{l}</div><div className="dashboard-cell__val">{v}</div></div>))}
                  </div>
                  <div style={{marginTop:12}}><p className="text-hint" style={{marginBottom:4}}>Delivery: {done}/{sb.length}</p><div className="del-bar"><div className="del-bar__fill" style={{width:`${sb.length?done/sb.length*100:0}%`}}/></div></div>
                </div>)}
              </div>
            );
          })}
        </div>
      )}
      {archivedSessions.length>0&&(
        <div style={{marginTop:14}}>
          <button className="btn btn-sm" onClick={()=>setShowArchived(p=>!p)}>{showArchived?'Hide':'Show'} archived sessions ({archivedSessions.length})</button>
          {showArchived&&(
            <div className="session-list" style={{marginTop:10}}>
              {archivedSessions.map(s=>{
                const sb=bookings.filter(b=>b.sessionId===s.id);const rev=sb.reduce((t,b)=>t+b.total,0);
                return(
                  <div key={s.id} className="session-card" style={{opacity:0.65}}>
                    <div className="session-card__body">
                      <div className="session-poster">{s.poster?<img src={s.poster} alt=""/>:<span className="text-hint" style={{fontSize:10}}>No poster</span>}</div>
                      <div className="session-info">
                        <p className="session-name">{s.name} <span className="badge badge--custom">Archived</span></p>
                        <div className="session-meta">{s.date&&<span>{fmtShort(s.date)}</span>}{s.location&&<span>{s.location}</span>}</div>
                        <p className="text-hint" style={{marginTop:4}}>{sb.length} booking{sb.length!==1?'s':''} · {fmt(rev)}</p>
                      </div>
                      <div className="session-actions">
                        <button className="btn btn-xs" onClick={()=>handleArchiveSess(s)}>Unarchive</button>
                        <button className="btn btn-xs btn-danger" onClick={()=>handleDelSess(s)}>Delete</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      <div className="divider"/>
      <div className="section-header">
        <h2>Bookings</h2>
        <div style={{display:'flex',gap:8}}>
          <button className="btn btn-sm" onClick={onRefresh} title="Reload latest bookings">↻ Refresh</button>
          <button className="btn btn-sm" disabled={activeSessions.length===0} onClick={()=>{setQuickMode(true);setView('booking-form');}}>Quick</button>
          <button className="btn btn-primary btn-sm" disabled={activeSessions.length===0} onClick={()=>{setQuickMode(false);setView('booking-form');}}>+ New booking</button>
        </div>
      </div>
      <BookingList bookings={bookings} sessions={sessions} onSelect={b=>{setSelected(b);setView('detail');}} onRefresh={onRefresh}/>
    </div>
  );
}

/* ── REVENUE PANEL ── */
export function RevenuePanel({sessions,bookings,onGotoBooking}){
  const[fSess,setFS]=useState('all');const[fPkg,setFP]=useState('all');const[expanded,setExpanded]=useState(null);
  const scoped=bookings.filter(b=>{if(fSess!=='all'&&b.sessionId!==fSess)return false;if(fPkg!=='all'&&b.pkgType!==fPkg)return false;return true;});
  const sum=arr=>arr.reduce((s,b)=>s+b.total,0);const byType=t=>scoped.filter(b=>b.pkgType===t);
  const sessRows=sessions.map(s=>({s,items:scoped.filter(b=>b.sessionId===s.id)})).filter(r=>r.items.length>0);
  const outstanding=bookings.filter(b=>!b.paid).sort((a,b)=>a.created-b.created);
  const outstandingTotal=sum(outstanding);
  function exportCSV(){
    const headers=['Invoice','Client','Phone','Email','Session','Package','Total (AUD)','Status','Paid','Date'];
    const rows=bookings.map(b=>{const sess=sessions.find(s=>s.id===b.sessionId);return[getInvNum(b),b.name,b.phone,b.email||'',sess?.name||'',b.pkgName,b.total.toFixed(2),b.status,b.paid?'Yes':'No',fmtDate(b.created)].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',');});
    const csv=[headers.join(','),...rows].join('\n');const a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);a.download=`mbrb_${new Date().toISOString().slice(0,10)}.csv`;document.body.appendChild(a);a.click();document.body.removeChild(a);
  }
  return(
    <div className="panel">
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16}}><h2>Revenue</h2><button className="btn btn-sm" onClick={exportCSV} disabled={bookings.length===0}>Export CSV</button></div>
      <div className="filter-bar">
        <select className="filter-select" value={fSess} onChange={e=>setFS(e.target.value)}><option value="all">All sessions</option>{sessions.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
        {[['all','All'],['digital','Digital'],['both','D+Print'],['print','Print'],['custom','Custom']].map(([v,l])=>(<button key={v} className={`filter-pill${fPkg===v?' filter-pill--on':''}`} onClick={()=>setFP(v)}>{l}</button>))}
      </div>
      <div className="stats-grid">
        <div className="stat-card"><div className="stat-label">Total revenue</div><div className="stat-value" style={{color:'var(--purple)'}}>{fmt(sum(scoped))}</div><div className="stat-sub">{scoped.length} bookings · {scoped.filter(b=>b.paid).length} paid</div></div>
        <div className="stat-card"><div className="stat-label">Digital only</div><div className="stat-value">{fmt(sum(byType('digital')))}</div><div className="stat-sub">{byType('digital').length} bookings</div></div>
        <div className="stat-card"><div className="stat-label">Digital + Print</div><div className="stat-value">{fmt(sum(byType('both')))}</div><div className="stat-sub">{byType('both').length} bookings</div></div>
        <div className="stat-card"><div className="stat-label">Print / Custom</div><div className="stat-value">{fmt(sum([...byType('print'),...byType('custom')]))}</div><div className="stat-sub">{byType('print').length+byType('custom').length} bookings</div></div>
      </div>
      {sessRows.length>0&&(
        <div className="card" style={{padding:0,overflow:'hidden'}}>
          <table className="rev-table">
            <thead><tr><th>Session</th><th>Date</th><th>#</th><th>Digital</th><th>D+Print</th><th>Print</th><th style={{textAlign:'right'}}>Total</th></tr></thead>
            <tbody>
              {sessRows.map(({s,items})=>{const open=expanded===s.id;return[
                <tr key={s.id} className="rev-session-row" onClick={()=>setExpanded(open?null:s.id)}>
                  <td><span style={{display:'flex',alignItems:'center',gap:6}}><span style={{fontSize:10,color:'var(--text3)'}}>{open?'▼':'▶'}</span>{s.name}</span></td>
                  <td>{s.date?fmtShort(s.date):'—'}</td><td>{items.length}</td>
                  <td>{fmt(sum(items.filter(b=>b.pkgType==='digital')))}</td><td>{fmt(sum(items.filter(b=>b.pkgType==='both')))}</td><td>{fmt(sum(items.filter(b=>b.pkgType==='print'||b.pkgType==='custom')))}</td>
                  <td style={{textAlign:'right',fontWeight:700,color:'var(--purple)'}}>{fmt(sum(items))}</td>
                </tr>,
                ...(open?items.map(b=>(<tr key={b.id} className="rev-sub-row"><td style={{paddingLeft:26}}>{b.name}</td><td style={{fontFamily:'monospace',fontSize:11}}>{getInvNum(b)}</td><td><span className={`badge badge--${b.pkg==='custom'?'custom':b.pkgType}`}>{b.pkgName}</span></td><td colSpan={2} style={{fontSize:11,color:'var(--text3)'}}>{b.addonItems?.length>0?b.addonItems.map(a=>a.label).join(', '):''}</td><td><span className={`badge ${b.paid?'badge--print':'badge--custom'}`}>{b.paid?'Paid':'Unpaid'}</span></td><td style={{textAlign:'right',fontWeight:600}}>{fmt(b.total)}</td></tr>)):[])
              ];})}
            </tbody>
            <tfoot><tr><td colSpan={2} style={{fontWeight:700}}>Total</td><td>{scoped.length}</td><td>{fmt(sum(byType('digital')))}</td><td>{fmt(sum(byType('both')))}</td><td>{fmt(sum([...byType('print'),...byType('custom')]))}</td><td style={{textAlign:'right',fontWeight:700}}>{fmt(sum(scoped))}</td></tr></tfoot>
          </table>
        </div>
      )}
      {bookings.length===0&&<div className="empty"><p style={{fontSize:32,marginBottom:8}}>—</p><p>No bookings yet.</p></div>}
      <div className="divider"/>
      <div className="section-header"><h2>Outstanding balances</h2><span className="text-hint">{outstanding.length} unpaid · {fmt(outstandingTotal)}</span></div>
      {outstanding.length===0?(<div className="empty"><p style={{fontSize:32,marginBottom:8}}>✓</p><p>No outstanding balances.</p></div>):(
        <div className="card" style={{padding:0,overflow:'hidden'}}>
          <table className="rev-table">
            <thead><tr><th>Client</th><th>Session</th><th>Date</th><th>Invoice</th><th style={{textAlign:'right'}}>Amount</th></tr></thead>
            <tbody>
              {outstanding.map(b=>{const sess=sessions.find(s=>s.id===b.sessionId);return(
                <tr key={b.id} className="rev-session-row" onClick={()=>onGotoBooking&&onGotoBooking(b)}>
                  <td>{b.name}{b.rush&&<span className="badge badge--rush" style={{marginLeft:6}}>Rush</span>}</td>
                  <td>{sess?.name||'—'}</td>
                  <td>{fmtDate(b.created)}</td>
                  <td style={{fontFamily:'monospace',fontSize:11}}>{getInvNum(b)}</td>
                  <td style={{textAlign:'right',fontWeight:700,color:'var(--purple)'}}>{fmt(b.total)}</td>
                </tr>
              );})}
            </tbody>
            <tfoot><tr><td colSpan={4} style={{fontWeight:700}}>Total outstanding</td><td style={{textAlign:'right',fontWeight:700}}>{fmt(outstandingTotal)}</td></tr></tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
