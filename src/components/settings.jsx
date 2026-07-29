import React,{useState,useEffect,useRef,useCallback,createContext,useContext} from 'react';
import {ADDONS,DEFAULT_LOGO,DEFAULT_SETTINGS,compressImage,confirmTwice,dbLoadSettings,dbLoadStalePhotoBookings,dbPatchBooking,fmtDate,getInvNum,isLegacyPhoto,storageDeleteBookingFolder,storageDeletePhotos,timeAgo,toBase64,updateFaviconEl} from '../lib/core.jsx';
import {TemplateField,useToast} from './ui.jsx';


/* ── IMAGE STORAGE SECTION ── */
export function ImageStorageSection(){
  const toast=useToast();
  const[info,setInfo]=useState(null);const[wiping,setWiping]=useState(false);
  useEffect(()=>{dbLoadStalePhotoBookings().then(setInfo);},[]);
  async function wipe(){
    const all=[...info.expired,...info.trashed];
    if(!window.confirm(`Wipe photos from ${all.length} booking(s)? Booking records are kept.`))return;
    setWiping(true);
    try{
      for(const r of all){
        const paths=(r.photos||[]).filter(p=>p.path).map(p=>p.path);
        if(paths.length)await storageDeletePhotos(paths);
        await storageDeleteBookingFolder(r.id);
        await dbPatchBooking(r.id,{photos:[]});
      }
      toast('Stale photos wiped');
      setInfo(await dbLoadStalePhotoBookings());
    }catch(e){toast('Wipe failed: '+(e?.message||''));}
    finally{setWiping(false);}
  }
  const expired=info?.expired||[];const trashed=info?.trashed||[];
  const totalPhotos=[...expired,...trashed].reduce((s,r)=>s+(r.photos?.length||0),0);
  const legacyCount=[...expired,...trashed].reduce((s,r)=>s+(r.photos||[]).filter(p=>isLegacyPhoto(p)).length,0);
  const estMB=(legacyCount*2.2+(totalPhotos-legacyCount)*0.9).toFixed(1);
  return(
    <div className="settings-section"><h3>Image storage</h3>
      <p className="text-muted">Photos from bookings whose gallery has expired or that are in Trash still take up space until cleared.</p>
      {!info?<p className="text-hint" style={{marginTop:8}}>Checking...</p>:(
        <div style={{marginTop:10}}>
          <div style={{display:'flex',flexDirection:'column',gap:6,marginBottom:12}}>
            <div className="trash-item"><div><p style={{fontWeight:600}}>Expired galleries with photos</p><p className="text-hint">{expired.length} booking{expired.length!==1?'s':''} · {expired.reduce((s,r)=>s+(r.photos?.length||0),0)} photos</p></div></div>
            <div className="trash-item"><div><p style={{fontWeight:600}}>Trashed bookings with photos</p><p className="text-hint">{trashed.length} booking{trashed.length!==1?'s':''} · {trashed.reduce((s,r)=>s+(r.photos?.length||0),0)} photos</p></div></div>
            {totalPhotos>0&&<p className="text-hint" style={{marginTop:4}}>Estimated space: ~{estMB} MB (database + storage files)</p>}
          </div>
          {totalPhotos>0?(
            <button className="btn btn-sm btn-danger" disabled={wiping} onClick={wipe}>{wiping?'Wiping...':'Wipe stale photos'}</button>
          ):<p className="text-hint">No stale photos found.</p>}
        </div>
      )}
    </div>
  );
}

/* ── SETTINGS PANEL ── */
export function SettingsPanel({settings,onSave,onDarkToggle,trashBookings,trashSessions,onRestoreBooking,onRestoreSession,onPermDelete,onEmptyTrash,bookings}){
  const toast=useToast();
  const[s,setS]=useState({...DEFAULT_SETTINGS,...settings});const[saving,setSaving]=useState(false);const[tab,setTab]=useState('business');
  const headerRef=useRef();const faviconRef=useRef();const importRef=useRef();
  function u(p){setS(prev=>({...prev,...p}));}
  function uTv(p){setS(prev=>({...prev,templateVars:{...(prev.templateVars||{}), ...p}}));}
  async function handleLogo(files,field){const f=files[0];if(!f||!f.type.startsWith('image/'))return;const raw=await toBase64(f);u({[field]:await compressImage(raw,400,0.9)});}
  async function doSave(){
    setSaving(true);
    try{
      const latest=await dbLoadSettings();
      const payload={...s,invoiceCounter:latest.invoiceCounter};
      await onSave(payload);
      setS(prev=>({...prev,invoiceCounter:latest.invoiceCounter}));
      const favSrc=s.faviconLogo||s.headerLogo||s.logo||`data:image/png;base64,${DEFAULT_LOGO}`;
      updateFaviconEl(favSrc.startsWith('data:')?favSrc:`data:image/png;base64,${favSrc}`);
      toast('Settings saved');
    }catch{toast('Error saving');}finally{setSaving(false);}
  }
  function exportBackup(){const a=document.createElement('a');a.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({exportDate:new Date().toISOString(),settings:s,version:'v5'},null,2));a.download=`mbrb_settings_${new Date().toISOString().slice(0,10)}.json`;document.body.appendChild(a);a.click();document.body.removeChild(a);toast('Settings exported');}
  async function importSettings(files){const f=files[0];if(!f)return;try{const text=await f.text();const data=JSON.parse(text);if(data.settings){setS({...DEFAULT_SETTINGS,...data.settings});toast('Settings imported — click Save to apply');}else toast('Invalid backup file');}catch{toast('Could not read file');}}
  const settingsTabs=[{id:'business',l:'Business'},{id:'logos',l:'Logos'},{id:'addons',l:'Add-ons'},{id:'invoice',l:'Invoice'},{id:'messages',l:'Messages'},{id:'security',l:'Security'},{id:'backup',l:'Backup'}];
  const galleryVars=['name','company','link','expiry','instagram','website','facebook'];
  const invoiceVars=['name','company','invoiceNum','package','total','instagram','website','facebook'];
  const tv=s.templateVars||{};
  return(
    <div className="panel">
      <h2 style={{marginBottom:14}}>Settings</h2>
      <div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:16,borderBottom:'1px solid var(--border)',paddingBottom:12}}>
        {settingsTabs.map(t=><button key={t.id} className={`filter-pill${tab===t.id?' filter-pill--on':''}`} onClick={()=>setTab(t.id)}>{t.l}</button>)}
      </div>

      {tab==='business'&&(<div className="settings-section"><h3>Business details</h3>
        <div className="field"><label>Company / studio name</label><input value={s.companyName} onChange={e=>u({companyName:e.target.value})} placeholder="Moments by RB"/></div>
        <div className="row2"><div className="field"><label>Tagline</label><input value={s.tagline} onChange={e=>u({tagline:e.target.value})} placeholder="Photography"/></div><div className="field"><label>Phone</label><input value={s.phone} onChange={e=>u({phone:e.target.value})} placeholder="+61 4XX XXX XXX"/></div></div>
        <div className="row2"><div className="field"><label>Email</label><input value={s.email} onChange={e=>u({email:e.target.value})} placeholder="studio@email.com"/></div><div className="field"><label>Address</label><input value={s.address} onChange={e=>u({address:e.target.value})} placeholder="Melbourne, VIC"/></div></div>
        <div className="field"><label>Invoice footer note</label><input value={s.footerNote} onChange={e=>u({footerNote:e.target.value})} placeholder="Thank you for choosing us!"/></div>
        <div className="toggle-row"><span style={{fontWeight:500}}>Dark mode</span><button className={`toggle${s.darkMode?' toggle--on':''}`} onClick={()=>{const d=!s.darkMode;u({darkMode:d});onDarkToggle(d);}}/></div>
      </div>)}

      {tab==='logos'&&(<div className="settings-section"><h3>Logos</h3>
        <div><div className="sec-label">Header logo (app + invoices)</div>
          <div style={{display:'flex',alignItems:'center',gap:16,marginBottom:16}}>
            <div className="logo-upload" style={{background:s.headerLogo?'transparent':'#000',borderRadius:'50%'}} onClick={()=>headerRef.current.click()}><img src={s.headerLogo||(s.logo||`data:image/png;base64,${DEFAULT_LOGO}`)} alt="" style={{width:'100%',height:'100%',objectFit:'contain'}}/></div>
            <div><p className="text-muted">Transparent PNG recommended.</p><div style={{display:'flex',gap:8,marginTop:8}}><button className="btn btn-xs" onClick={()=>headerRef.current.click()}>Upload</button>{s.headerLogo&&<button className="btn btn-xs btn-danger" onClick={()=>u({headerLogo:''})}>Reset</button>}</div></div>
          </div>
          <input ref={headerRef} type="file" accept="image/*" style={{display:'none'}} onChange={e=>handleLogo(e.target.files,'headerLogo')}/>
        </div>
        <div><div className="sec-label">Favicon (browser tab + home screen)</div>
          <div style={{display:'flex',alignItems:'center',gap:16}}>
            <div style={{width:48,height:48,background:'#000',borderRadius:'50%',overflow:'hidden',flexShrink:0,cursor:'pointer'}} onClick={()=>faviconRef.current.click()}><img src={s.faviconLogo||(s.logo||`data:image/png;base64,${DEFAULT_LOGO}`)} alt="" style={{width:'100%',height:'100%',objectFit:'contain'}}/></div>
            <div><p className="text-muted">Shown in browser tab and iOS home screen icon.</p><div style={{display:'flex',gap:8,marginTop:8}}><button className="btn btn-xs" onClick={()=>faviconRef.current.click()}>Upload</button>{s.faviconLogo&&<button className="btn btn-xs btn-danger" onClick={()=>u({faviconLogo:''})}>Reset</button>}</div></div>
          </div>
          <input ref={faviconRef} type="file" accept="image/*" style={{display:'none'}} onChange={e=>handleLogo(e.target.files,'faviconLogo')}/>
        </div>
        <div className="alert alert--info" style={{fontSize:12}}>Upload transparent PNG files for best results.</div>
      </div>)}

      {tab==='addons'&&(<div style={{display:'flex',flexDirection:'column',gap:14}}>
        <div className="settings-section"><h3>Add-on labels</h3>
          <p className="text-muted">Rename the standard add-ons. Names appear on the booking form, invoices, and print queue.</p>
          {ADDONS.map(a=>(
            <div key={a.id} style={{marginTop:10}}>
              <div className="row2" style={{alignItems:'flex-end',gap:10}}>
                <div className="field"><label>{a.label} <span className="label-opt">(default name)</span></label><input value={(s.addonLabels||{})[a.id]||''} onChange={e=>u({addonLabels:{...(s.addonLabels||{}),[a.id]:e.target.value}})} placeholder={a.label}/></div>
                <div style={{display:'flex',alignItems:'center',gap:8,paddingBottom:1}}>
                  <span style={{fontSize:13,whiteSpace:'nowrap'}}>Print type</span>
                  <button className={`toggle${((s.addonPrintFlags||{})[a.id]??a.isPrint)?' toggle--on':''}`} onClick={()=>{const cur=(s.addonPrintFlags||{})[a.id]??a.isPrint;u({addonPrintFlags:{...(s.addonPrintFlags||{}),[a.id]:!cur}});}}/>
                  <span className="text-hint" style={{fontSize:11}}>{((s.addonPrintFlags||{})[a.id]??a.isPrint)?'→ Print queue':'→ Digital only'}</span>
                </div>
              </div>
            </div>
          ))}
          <p className="text-hint" style={{marginTop:12}}>Leave a label blank to keep the default name. "Print type" add-ons send the booking to the print queue when selected.</p>
        </div>
      </div>)}
      {tab==='invoice'&&(<div style={{display:'flex',flexDirection:'column',gap:14}}>
        <div className="settings-section"><h3>Invoice number</h3>
          <p className="text-muted">Format: <strong style={{fontFamily:'monospace'}}>MRBPB-00001</strong>, MRBPB-00002...</p>
          <p className="text-hint">Current count: <strong style={{fontFamily:'monospace'}}>MRBPB-{String(s.invoiceCounter||0).padStart(5,'0')}</strong></p>
          <p className="text-hint">Next invoice: <strong style={{fontFamily:'monospace'}}>MRBPB-{String((s.invoiceCounter||0)+1).padStart(5,'0')}</strong></p>
          <p className="text-hint" style={{marginTop:4}}>The counter increments automatically each time a booking is created and can't be edited here.</p>
        </div>
        <div className="settings-section"><h3>GST / tax breakdown</h3>
          <p className="text-muted">Shows a GST line on invoices, broken out from the total. The total charged to the client does not change.</p>
          <div className="toggle-row"><span>Show GST breakdown on invoices</span><button className={`toggle${s.gstEnabled?' toggle--on':''}`} onClick={()=>u({gstEnabled:!s.gstEnabled})}/></div>
          {s.gstEnabled&&<div className="field" style={{maxWidth:160}}><label>GST rate (%)</label><input type="number" min={0} step={0.1} value={s.gstRate??10} onChange={e=>u({gstRate:parseFloat(e.target.value)||0})}/></div>}
        </div>
        <div className="settings-section"><h3>Gallery credit</h3>
          <div className="toggle-row"><span>Show on client gallery</span><button className={`toggle${s.galleryCreditEnabled?' toggle--on':''}`} onClick={()=>u({galleryCreditEnabled:!s.galleryCreditEnabled})}/></div>
          <div className="field"><label>Credit text</label><input value={s.galleryCredit} onChange={e=>u({galleryCredit:e.target.value})} placeholder="Loving your photos? Tag us @momentsbyrb"/></div>
        </div>
        <div className="settings-section"><h3>Invoice preview</h3>
          <div className="inv-wrap">
            <div className="inv-header">
              <div className="inv-logo" style={{background:s.headerLogo||s.logo?'transparent':'#000'}}><img src={s.headerLogo||s.logo||`data:image/png;base64,${DEFAULT_LOGO}`} alt=""/></div>
              <div className="inv-company"><p className="inv-company__name">{s.companyName||'Company name'}</p><p className="inv-company__tag">{s.tagline||'Tagline'}</p>{s.phone&&<p className="inv-company__contact">{s.phone}</p>}</div>
              <div className="inv-meta"><p className="inv-meta__num">MRBPB-{String((s.invoiceCounter||0)+1).padStart(5,'0')}</p><p className="inv-meta__date">{fmtDate(Date.now())}</p></div>
            </div>
            {s.footerNote&&<div className="inv-footer">{s.footerNote}</div>}
          </div>
        </div>
      </div>)}

      {tab==='messages'&&(<div style={{display:'flex',flexDirection:'column',gap:14}}>
        <div className="settings-section"><h3>Template placeholder values</h3>
          <p className="text-muted" style={{marginBottom:8}}>These values are substituted into your message templates. Booking-specific values (name, link, invoiceNum, total, package, expiry) fill automatically.</p>
          {[['company','Company name','Moments by RB'],['instagram','Instagram','@momentsbyrb'],['website','Website','momentsbyrb.com.au'],['facebook','Facebook','fb.com/momentsbyrb']].map(([key,label,ph])=>(
            <div key={key} className="tvar-row">
              <span className="tvar-tag">{`{${key}}`}</span>
              <span style={{fontSize:12,color:'var(--text3)',minWidth:80}}>{label}</span>
              <input className="tvar-input" value={tv[key]||''} onChange={e=>uTv({[key]:e.target.value})} placeholder={ph}/>
            </div>
          ))}
        </div>
        <div className="settings-section"><h3>Gallery messages</h3>
          <TemplateField label="WhatsApp message" value={s.galleryMsgWa} onChange={v=>u({galleryMsgWa:v})} vars={galleryVars}/>
          <TemplateField label="Email subject" value={s.galleryMsgEmailSubj} onChange={v=>u({galleryMsgEmailSubj:v})} vars={galleryVars} multiline={false}/>
          <TemplateField label="Email body" value={s.galleryMsgEmailBody} onChange={v=>u({galleryMsgEmailBody:v})} vars={galleryVars}/>
        </div>
        <div className="settings-section"><h3>Invoice messages</h3>
          <TemplateField label="WhatsApp message" value={s.invoiceMsgWa} onChange={v=>u({invoiceMsgWa:v})} vars={invoiceVars}/>
          <TemplateField label="Email subject" value={s.invoiceMsgEmailSubj} onChange={v=>u({invoiceMsgEmailSubj:v})} vars={invoiceVars} multiline={false}/>
          <TemplateField label="Email body" value={s.invoiceMsgEmailBody} onChange={v=>u({invoiceMsgEmailBody:v})} vars={invoiceVars}/>
        </div>
        <button className="btn btn-danger btn-sm" style={{alignSelf:'flex-start'}} onClick={()=>{if(!confirmTwice('Reset all message templates to defaults?'))return;u({galleryMsgWa:DEFAULT_SETTINGS.galleryMsgWa,galleryMsgEmailSubj:DEFAULT_SETTINGS.galleryMsgEmailSubj,galleryMsgEmailBody:DEFAULT_SETTINGS.galleryMsgEmailBody,invoiceMsgWa:DEFAULT_SETTINGS.invoiceMsgWa,invoiceMsgEmailSubj:DEFAULT_SETTINGS.invoiceMsgEmailSubj,invoiceMsgEmailBody:DEFAULT_SETTINGS.invoiceMsgEmailBody});toast('Templates reset');}}>Reset templates to defaults</button>
      </div>)}

      {tab==='security'&&(<div style={{display:'flex',flexDirection:'column',gap:14}}>
        <div className="settings-section"><h3>Operator PIN</h3>
          <p className="text-muted">Required on every load. Grants access to Bookings and Print Queue.</p>
          <div className="field" style={{maxWidth:200}}><label>PIN (4 digits) <span className="label-opt">— blank to disable</span></label><input type="password" maxLength={4} value={s.pin} onChange={e=>u({pin:e.target.value.replace(/\D/g,'').slice(0,4)})} placeholder="e.g. 1234"/></div>
          {s.pin?<div className="alert alert--warn">Operator PIN is set.</div>:<div className="alert alert--info">No operator PIN — app opens freely.</div>}
        </div>
        <div className="settings-section"><h3>Admin PIN</h3>
          <p className="text-muted">Required to access Revenue, Clients, Settings, and Client view tabs. Clears on every refresh.</p>
          <div className="field" style={{maxWidth:200}}><label>Admin PIN (4 digits) <span className="label-opt">— blank to disable</span></label><input type="password" maxLength={4} value={s.adminPin} onChange={e=>u({adminPin:e.target.value.replace(/\D/g,'').slice(0,4)})} placeholder="e.g. 5678"/></div>
          {s.adminPin?<div className="alert alert--warn">Admin PIN is set. Revenue, Clients and Settings are protected.</div>:<div className="alert alert--info">No admin PIN — all tabs accessible after operator PIN.</div>}
        </div>
      </div>)}

      {tab==='backup'&&(<div style={{display:'flex',flexDirection:'column',gap:14}}>
        <div className="settings-section"><h3>Backup & restore</h3>
          <p className="text-muted">Export your settings as JSON. Booking data lives in Supabase — use Export CSV from Revenue for booking records.</p>
          <div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:4}}><button className="btn" onClick={exportBackup}>Export settings</button><button className="btn" onClick={()=>importRef.current.click()}>Import settings</button></div>
          <input ref={importRef} type="file" accept=".json" style={{display:'none'}} onChange={e=>importSettings(e.target.files)}/>
        </div>
        <ImageStorageSection/>
        <div className="settings-section"><h3>Trash</h3>
          <p className="text-muted">Deleted bookings and sessions are kept for 7 days, then permanently removed automatically.</p>
          {(trashSessions?.length??0)===0&&(trashBookings?.length??0)===0?(
            <p className="text-hint" style={{marginTop:8}}>Trash is empty.</p>
          ):(
            <>
            <div style={{marginTop:10,display:'flex',flexDirection:'column',gap:8}}>
              {(trashSessions||[]).map(sess=>(
                <div key={sess.id} className="trash-item">
                  <div><p style={{fontWeight:600}}>{sess.name} <span className="badge badge--custom">Session</span></p><p className="text-hint">Deleted {timeAgo(new Date(sess.deletedAt).getTime())}</p></div>
                  <div style={{display:'flex',gap:6,flexShrink:0}}>
                    <button className="btn btn-xs" onClick={async()=>{await onRestoreSession(sess);toast('Session restored');}}>Restore</button>
                    <button className="btn btn-xs btn-danger" onClick={async()=>{if(!confirmTwice('Permanently delete this session? This cannot be undone.'))return;await onPermDelete('session',sess);toast('Permanently deleted');}}>Delete permanently</button>
                  </div>
                </div>
              ))}
              {(trashBookings||[]).map(b=>(
                <div key={b.id} className="trash-item">
                  <div><p style={{fontWeight:600}}>{b.name} <span className="badge badge--custom">{getInvNum(b)}</span></p><p className="text-hint">Deleted {timeAgo(new Date(b.deletedAt).getTime())}</p></div>
                  <div style={{display:'flex',gap:6,flexShrink:0}}>
                    <button className="btn btn-xs" onClick={async()=>{await onRestoreBooking(b);toast('Booking restored');}}>Restore</button>
                    <button className="btn btn-xs btn-danger" onClick={async()=>{if(!confirmTwice('Permanently delete this booking? This cannot be undone.'))return;await onPermDelete('booking',b);toast('Permanently deleted');}}>Delete permanently</button>
                  </div>
                </div>
              ))}
            </div>
            <div style={{marginTop:10}}>
              <button className="btn btn-sm btn-danger" onClick={async()=>{
                const n=(trashBookings?.length??0)+(trashSessions?.length??0);
                if(!confirmTwice(`Permanently delete all ${n} item${n!==1?'s':''} in Trash? This cannot be undone.`))return;
                await onEmptyTrash();toast('Trash emptied');
              }}>Empty trash</button>
            </div>
            </>
          )}
        </div>
      </div>)}

      <div style={{marginTop:20}}><button className="btn btn-primary" disabled={saving} onClick={doSave}>{saving?'Saving...':'Save settings'}</button></div>
    </div>
  );
}

