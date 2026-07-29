import React,{useState,useEffect,useRef,useCallback,createContext,useContext} from 'react';
import {ADMIN_TABS,DEFAULT_LOGO,DEFAULT_SETTINGS,TABS,authGetSession,authSignOut,dbDeleteBooking,dbDeleteSession,dbLoadBookings,dbLoadClients,dbLoadDeletedBookings,dbLoadDeletedSessions,dbLoadSessions,dbLoadSettings,dbPurgeOldTrash,dbRestoreBooking,dbRestoreSession,dbUpsertSettings,dbWipeExpiredPhotos,fmt,oqCount,oqFlush,safeOp,sb,updateFaviconEl} from './lib/core.jsx';
import {LoginScreen,PinScreen,ToastProvider} from './components/ui.jsx';
import {ClientsPanel,OperatorPanel,PrintQueuePanel,RevenuePanel} from './components/panels.jsx';
import {SettingsPanel} from './components/settings.jsx';
import {ClientGallery} from './components/gallery.jsx';

/* ── APP ── */
export function App(){
  const galleryId=new URLSearchParams(window.location.search).get('gallery');
  const[loading,setLoading]=useState(true);const[loadError,setLoadError]=useState(null);
  const[sessions,setSessions]=useState([]);const[bookings,setBookings]=useState([]);const[settings,setSettings]=useState({...DEFAULT_SETTINGS});
  const[clients,setClients]=useState([]);
  const[trashBookings,setTrashBookings]=useState([]);const[trashSessions,setTrashSessions]=useState([]);
  const[tab,setTab]=useState('operator');
  const[jumpBookingId,setJumpBookingId]=useState(null);
  const[opUnlocked,setOpUnlocked]=useState(false);
  const[mode,setMode]=useState('guest'); // 'guest' | 'admin'
  const[adminUnlocked,setAdminUnlocked]=useState(false);
  const[adminPending,setAdminPending]=useState(false);const[pendingTab,setPendingTab]=useState(null);const[pendingAction,setPendingAction]=useState(null);
  const[offlineCount,setOfflineCount]=useState(oqCount);const[online,setOnline]=useState(navigator.onLine);
  const[authSession,setAuthSession]=useState(undefined); // undefined=checking, null=logged out

  useEffect(()=>{
    const onOn=async()=>{setOnline(true);const rem=await oqFlush(()=>setOfflineCount(c=>Math.max(0,c-1)));setOfflineCount(rem);};
    const onOff=()=>setOnline(false);
    window.addEventListener('online',onOn);window.addEventListener('offline',onOff);
    return()=>{window.removeEventListener('online',onOn);window.removeEventListener('offline',onOff);};
  },[]);

  // Auth: check existing session, subscribe to changes
  useEffect(()=>{
    if(galleryId)return; // public gallery needs no login
    authGetSession().then(s=>setAuthSession(s));
    const{data:sub}=sb.auth.onAuthStateChange((_e,session)=>{setAuthSession(session);});
    return()=>{sub?.subscription?.unsubscribe();};
  },[]);

  useEffect(()=>{if(!galleryId&&authSession)init();},[authSession]);

  async function init(){
    setLoading(true);setLoadError(null);
    try{
      const[s,b,set,cl]=await Promise.all([dbLoadSessions(),dbLoadBookings(),dbLoadSettings(),dbLoadClients()]);
      setSessions(s);setBookings(b);setSettings(set);setClients(cl);
      // Apply dark/light mode from saved settings (CSS defaults to dark)
      if(set.darkMode===false){document.documentElement.setAttribute('data-light','');}
      else{document.documentElement.removeAttribute('data-light');}
      // Apply favicon
      const favSrc=set.faviconLogo||set.headerLogo||set.logo||`data:image/png;base64,${DEFAULT_LOGO}`;
      updateFaviconEl(favSrc.startsWith('data:')?favSrc:`data:image/png;base64,${favSrc}`);
      // Background: purge trash older than 7 days + wipe expired gallery photos
      dbPurgeOldTrash().then(refreshTrash);
      dbWipeExpiredPhotos();
      refreshTrash();
    }catch(e){setLoadError(e.message||'Could not connect');}
    finally{setLoading(false);}
  }
  async function refresh(){const[s,b,cl]=await Promise.all([dbLoadSessions(),dbLoadBookings(),dbLoadClients()]);setSessions(s);setBookings(b);setClients(cl);await refreshTrash();}
  async function refreshTrash(){const[db,ds]=await Promise.all([dbLoadDeletedBookings(),dbLoadDeletedSessions()]);setTrashBookings(db);setTrashSessions(ds);}
  async function handleRestoreBooking(b){await safeOp(dbRestoreBooking,b);await refresh();await refreshTrash();}
  async function handleRestoreSession(s){await safeOp(dbRestoreSession,s);await refresh();await refreshTrash();}
  async function handlePermDelete(type,item){if(type==='booking')await dbDeleteBooking(item.id);else await dbDeleteSession(item.id);await refreshTrash();}
  async function handleEmptyTrash(){
    for(const b of trashBookings)await dbDeleteBooking(b.id);
    for(const s of trashSessions)await dbDeleteSession(s.id);
    await refreshTrash();
  }
  async function handleSaveSettings(s){await dbUpsertSettings(s);setSettings(s);}
  function handleDarkToggle(dark){
    if(dark){document.documentElement.removeAttribute('data-light');}
    else{document.documentElement.setAttribute('data-light','');}
  }
  function handleTabChange(id){
    const isAdmin=ADMIN_TABS.has(id);
    if(isAdmin&&settings.adminPin&&!adminUnlocked){setPendingTab(id);setPendingAction('tab');setAdminPending(true);return;}
    if(!isAdmin&&mode==='guest'&&adminUnlocked){setAdminUnlocked(false);}
    setTab(id);
  }
  function handleModeChange(newMode){
    if(newMode==='guest'){
      setMode('guest');setAdminUnlocked(false);
      if(ADMIN_TABS.has(tab))setTab('operator');
    }else{
      if(settings.adminPin&&!adminUnlocked){setPendingAction('mode');setAdminPending(true);}
      else setMode('admin');
    }
  }
  function handleGotoBooking(b){setJumpBookingId(b.id);setTab('operator');}

  if(galleryId) return <ClientGallery galleryId={galleryId}/>;
  if(authSession===undefined) return(<div className="spin"><div className="app-logo"><img src={`data:image/png;base64,${DEFAULT_LOGO}`} alt=""/></div><p className="text-muted">Checking session...</p></div>);
  if(!authSession) return <LoginScreen onLogin={s=>setAuthSession(s)}/>;
  if(loading) return(<div className="spin"><div className="app-logo"><img src={`data:image/png;base64,${DEFAULT_LOGO}`} alt=""/></div><p className="text-muted">Connecting...</p></div>);
  if(loadError) return(<div className="spin"><p style={{color:'var(--red)',fontWeight:600}}>Connection failed</p><p className="text-muted" style={{textAlign:'center',maxWidth:300}}>{loadError}</p><button className="btn btn-primary" onClick={init}>Retry</button></div>);

  // Operator PIN gate (every load, no persistence)
  if(settings.pin&&!opUnlocked) return <PinScreen storedPin={settings.pin} type="operator" onUnlock={()=>setOpUnlocked(true)}/>;

  // Admin PIN gate (session-persistent, shown on admin tab click or mode switch)
  if(adminPending) return <PinScreen storedPin={settings.adminPin} type="admin" onUnlock={()=>{
    setAdminUnlocked(true);setAdminPending(false);
    if(pendingAction==='mode'){setMode('admin');}
    else if(pendingTab){setTab(pendingTab);}
    setPendingAction(null);setPendingTab(null);
  }} onCancel={()=>{setAdminPending(false);setPendingAction(null);setPendingTab(null);}}/>;

  const headerLogo=settings.headerLogo||settings.logo||`data:image/png;base64,${DEFAULT_LOGO}`;
  const todayMs=new Date().setHours(0,0,0,0);
  const allRev=bookings.reduce((s,b)=>s+b.total,0);
  const statsLine=bookings.length>0?`${sessions.length} session${sessions.length!==1?'s':''} · ${bookings.length} bookings · ${fmt(allRev)}`:'Photobooth Manager';
  const printQueueBadge=bookings.filter(b=>(b.pkgType==='print'||b.pkgType==='both')&&b.status!=='delivered').length;
  const bookingsBadge=bookings.filter(b=>{const isDig=b.pkgType==='digital'||b.pkgType==='both';return isDig&&b.status!=='delivered'&&!b.msgSentWa&&!b.msgSentEmail;}).length;

  return(
    <ToastProvider>
      <div className="app">
        {!online&&<div className="offline-banner">No internet — changes will sync when reconnected</div>}
        {online&&offlineCount>0&&<div className="sync-banner">{offlineCount} pending change{offlineCount!==1?'s':''} syncing...</div>}
        <div className="app-header">
          <div className="app-logo"><img src={headerLogo} alt="" style={{width:'100%',height:'100%',objectFit:'contain'}}/></div>
          <div style={{flex:1}}>
            <div className="app-title">Moments by RB</div>
            <div className="app-stats">{statsLine}</div>
          </div>
          {settings.adminPin&&(
            <select className="mode-select" value={mode} onChange={e=>handleModeChange(e.target.value)} title="Admin/Guest mode">
              <option value="guest">Guest mode</option>
              <option value="admin">Admin mode</option>
            </select>
          )}
          <button className="btn btn-sm" title={authSession?.user?.email||''} onClick={async()=>{if(window.confirm('Log out?')){await authSignOut();setAuthSession(null);}}}>Logout</button>
        </div>
        <div className="tab-bar">
          {TABS.map(t=>{
            const locked=t.admin&&settings.adminPin&&!adminUnlocked;
            return(
              <button key={t.id} className={`tab${tab===t.id?' tab--active':''}${locked?' tab--locked':''}`} onClick={()=>handleTabChange(t.id)}>
                {t.label}
                {t.id==='printqueue'&&printQueueBadge>0&&<span className="tab-badge">{printQueueBadge}</span>}
                {t.id==='operator'&&bookingsBadge>0&&<span className="tab-badge">{bookingsBadge}</span>}
                {locked?' 🔒':''}
              </button>
            );
          })}
        </div>
        {tab==='operator'&&<OperatorPanel sessions={sessions} bookings={bookings} settings={settings} onRefresh={refresh} initialBookingId={jumpBookingId} onClearJump={()=>setJumpBookingId(null)}/>}
        {tab==='printqueue'&&<PrintQueuePanel bookings={bookings} sessions={sessions} onSelect={b=>{setJumpBookingId(b.id);setTab('operator');}} onRefresh={refresh}/>}
        {tab==='revenue'&&<RevenuePanel sessions={sessions} bookings={bookings} onGotoBooking={handleGotoBooking}/>}
        {tab==='clients'&&<ClientsPanel bookings={bookings} sessions={sessions} clients={clients} onRefreshClients={async()=>{setClients(await dbLoadClients());}}/>}
        {tab==='settings'&&<SettingsPanel settings={settings} onSave={handleSaveSettings} onDarkToggle={handleDarkToggle} trashBookings={trashBookings} trashSessions={trashSessions} onRestoreBooking={handleRestoreBooking} onRestoreSession={handleRestoreSession} onPermDelete={handlePermDelete} onEmptyTrash={handleEmptyTrash} bookings={bookings}/>}
        {tab==='client'&&<div className="panel"><div className="empty"><p style={{fontSize:32,marginBottom:8}}>🔗</p><p>Client gallery loads from a gallery link.</p></div></div>}
      </div>
    </ToastProvider>
  );
}


