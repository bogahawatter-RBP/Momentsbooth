import React,{useState,useEffect,useRef,useCallback,createContext,useContext} from 'react';
import {ADDONS,ADDON_COLORS,DEFAULT_LOGO,DEFAULT_PRICES,DEFAULT_SETTINGS,PACKAGES,compressImage,computePkgType,confirmTwice,daysLeft,dbLoadBookingById,dbNextInvoiceNumber,dbPatchBooking,dbSoftDeleteBooking,downloadPDF,durationFromBooking,durationLabel,fmt,fmtDate,fmtShort,getInvNum,getSessionAddons,getTemplateVars,gstSplit,interpolate,isReturning,makeExpiryFromDays,makeLink,photoPaths,resolveMsg,safeOp,storageDeleteBookingFolder,storageDeletePhotos,storageUploadPhoto,toBase64,uid} from '../lib/core.jsx';
import {ClientAutofill,EmailIcon,Lightbox,PhotoUploader,QRModal,StatusDrop,Steps,WaIcon,useToast} from './ui.jsx';


/* ── BOOKING FORM ── */
export function BookingForm({sessions,bookings,onSave,onCancel,quickMode=false,settings}){
  const toast=useToast();
  const[step,setStep]=useState(0);const[sessionId,setSessId]=useState(sessions[0]?.id??'');
  const[name,setName]=useState('');const[phone,setPhone]=useState('+61 ');const[email,setEmail]=useState('');
  const[numIn,setNumIn]=useState('');const[nums,setNums]=useState([]);const[photos,setPhotos]=useState([]);
  const[pkg,setPkg]=useState(null);const[customP,setCustomP]=useState('');const[addonQtys,setAddonQtys]=useState({});const[customPkgType,setCustomPkgType]=useState('digital');const[customImageCount,setCustomImageCount]=useState('');const[opNotes,setOpNotes]=useState('');
  const[saving,setSaving]=useState(false);const[returning,setReturning]=useState(false);
  const[lightboxIdx,setLightboxIdx]=useState(null);
  const sess=sessions.find(s=>s.id===sessionId);
  const prices={...DEFAULT_PRICES,...(sess?.prices??{})};
  const base=pkg?(pkg.id==='custom'?parseFloat(customP)||0:prices[pkg.id]??0):0;
  const sessAddons=getSessionAddons(sess,settings);
  const addonItems=sessAddons.filter(a=>(addonQtys[a.id]||0)>0).map(a=>{const qty=addonQtys[a.id]||1;const price=prices[a.id]??a.defaultPrice;return{id:a.id,label:a.label,price:price*qty,qty,isPrint:a.isPrint};});
  const total=base+addonItems.reduce((s,a)=>s+a.price,0);
  const basePkgType=pkg?.type||'digital';
  const pkgType=pkg?.id==='custom'?customPkgType:computePkgType(basePkgType,addonQtys,sessAddons);
  const sessBookings=sess&&sess.capacity?bookings.filter(b=>b.sessionId===sess.id).length:0;
  const sessAtCap=sess&&sess.capacity&&sessBookings>=sess.capacity;
  function handleAutofill(b){setName(b.name);setPhone(b.phone);setEmail(b.email||'');setReturning(true);}
  function handleNameChange(v){setName(v);if(returning)setReturning(false);}
  function addNum(){const parts=numIn.trim().split(/[\s,]+/).filter(s=>/^\d{1,5}$/.test(s));if(!parts.length){toast('Enter valid image numbers');return;}setNums(p=>[...new Set([...p,...parts])]);setNumIn('');}
  function setAddonQty(id,qty){setAddonQtys(p=>({...p,[id]:Math.max(0,Math.min(10,qty))}));}
  function nextStep(){
    if(step===0){
      if(!sessionId){toast('Select a session');return;}if(!name.trim()){toast('Enter client name');return;}if(!phone.trim()){toast('Enter phone number');return;}
      if(nums.length===0){toast('Enter at least one image number');return;}
      if(sessAtCap&&!window.confirm('Session is at capacity. Add anyway?'))return;
      if(quickMode){if(!pkg){toast('Select a package');return;}doSave();return;}setStep(1);
    }else if(step===1){if(!pkg){toast('Select a package');return;}if(pkg.id==='custom'&&!customP){toast('Enter custom price');return;}setStep(2);}
  }
  async function doSave(){
    setSaving(true);
    try{const invNum=await dbNextInvoiceNumber();
      const extraNums=pkg.id==='custom'&&customImageCount?Array.from({length:parseInt(customImageCount)||0},(_,i)=>String(i+1)):[]; 
      const finalNums=[...new Set([...nums,...extraNums])];
      const newId=uid();
      // Upload any attached photos to Storage first; booking row stores only paths/urls
      const finalPhotos=[];
      for(const p of photos){
        if(p._newData){const up=await storageUploadPhoto(newId,p.name,p._newData);finalPhotos.push({id:p.id,name:p.name,path:up.path,url:up.url});}
        else finalPhotos.push(p);
      }
      await onSave({id:newId,sessionId,name:name.trim(),phone:phone.trim(),email:email.trim(),nums:finalNums,photos:finalPhotos,pkg:pkg.id,pkgName:pkg.name,pkgType,basePrice:base,addonItems,addonTotal:addonItems.reduce((s,a)=>s+a.price,0),total,expiry:makeExpiryFromDays(sess?.expiryDays||14),created:Date.now(),status:'ordered',paid:false,notes:opNotes.trim(),rush:false,msgSentWa:false,msgSentEmail:false,invoiceNumber:invNum,galleryViews:0,msgOverride:{},deleted:false,deletedAt:null});}
    finally{setSaving(false);}
  }
  if(quickMode) return(
    <div className="panel">
      <div className="back-row"><button className="btn btn-sm" onClick={onCancel}>Back</button><span style={{fontWeight:700,fontSize:15}}>Quick booking</span></div>
      <div style={{display:'flex',flexDirection:'column',gap:14}}>
        <div className="field"><label>Session</label><select value={sessionId} onChange={e=>setSessId(e.target.value)}>{sessions.map(s=><option key={s.id} value={s.id}>{s.name}{s.date?` — ${fmtShort(s.date)}`:''}</option>)}</select></div>
        <div className="row2">
          <div className="field"><label>Client name{returning&&<span className="badge badge--returning" style={{marginLeft:6,verticalAlign:'middle'}}>Returning</span>}</label><ClientAutofill value={name} onChange={handleNameChange} onSelect={handleAutofill} bookings={bookings}/></div>
          <div className="field"><label>WhatsApp number</label><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+61 4XX XXX XXX"/></div>
        </div>
        <div><div className="sec-label">Image numbers <span style={{color:'var(--red)',fontWeight:700}}>*</span></div><div className="num-input-row"><input value={numIn} onChange={e=>setNumIn(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addNum()} placeholder="001, 002 — comma or Enter"/><button className="btn btn-sm" onClick={addNum}>Add</button></div>{nums.length>0&&<div className="nums-wrap">{nums.map(n=><span key={n} className="num-tag">#{n}<button onClick={()=>setNums(p=>p.filter(x=>x!==n))}>×</button></span>)}</div>}</div>
        <div className="sec-label">Package</div>
        <div className="pkg-grid">{PACKAGES.map(p=>(<div key={p.id} className={`pkg-card${pkg?.id===p.id?' pkg-card--sel':''}`} onClick={()=>{setPkg(p);if(p.id!=='custom')setCustomP('');}}><div className="pkg-name">{p.name}</div><div className="pkg-price">{p.id==='custom'?'Custom':fmt(prices[p.id]??0)}</div></div>))}</div>
        {pkg?.id==='custom'&&<div className="field" style={{maxWidth:180}}><label>Custom amount</label><input type="number" min={0} step={0.01} value={customP} onChange={e=>setCustomP(e.target.value)} placeholder="0.00"/></div>}
        <div><div className="sec-label">Operator notes <span style={{fontWeight:400,textTransform:'none',fontSize:11}}>(optional)</span></div><textarea className="notes-area" placeholder="e.g. paid cash, frame black..." value={opNotes} onChange={e=>setOpNotes(e.target.value)}/></div>
        <div className="form-actions"><button className="btn" onClick={onCancel}>Cancel</button><button className="btn btn-primary" disabled={saving||!pkg} onClick={nextStep}>{saving?'Saving...':'Create booking'}</button></div>
      </div>
    </div>
  );
  if(step===0) return(
    <div className="panel">
      <Steps step={0}/>
      <div style={{display:'flex',flexDirection:'column',gap:14}}>
        <div className="field"><label>Session</label><select value={sessionId} onChange={e=>setSessId(e.target.value)}>{sessions.length===0&&<option value="">No sessions — create one first</option>}{sessions.map(s=><option key={s.id} value={s.id}>{s.name}{s.date?` — ${fmtShort(s.date)}`:''}</option>)}</select></div>
        {sess&&sess.capacity&&<div className={`alert ${sessAtCap?'alert--warn':'alert--info'}`}>Capacity: {sessBookings}/{sess.capacity}{sessAtCap?' — FULL':''}</div>}
        <div className="row2">
          <div className="field"><label>Client name{returning&&<span className="badge badge--returning" style={{marginLeft:6,verticalAlign:'middle'}}>Returning</span>}</label><ClientAutofill value={name} onChange={handleNameChange} onSelect={handleAutofill} bookings={bookings}/></div>
          <div className="field"><label>WhatsApp number</label><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+61 4XX XXX XXX"/></div>
        </div>
        <div className="field"><label>Email <span className="label-opt">(optional)</span></label><input value={email} onChange={e=>setEmail(e.target.value)} placeholder="client@email.com"/></div>
        <div><div className="sec-label">Image numbers <span style={{color:'var(--red)',fontWeight:700}}>*</span></div><div className="num-input-row"><input value={numIn} onChange={e=>setNumIn(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addNum()} placeholder="001, 002 — comma or Enter"/><button className="btn btn-sm" onClick={addNum}>Add</button></div>{nums.length>0?<div className="nums-wrap">{nums.map(n=><span key={n} className="num-tag">#{n}<button onClick={()=>setNums(p=>p.filter(x=>x!==n))}>×</button></span>)}</div>:<p className="text-hint" style={{marginTop:4,color:'var(--red)'}}>At least one image number required</p>}</div>
        <div><div className="sec-label">Operator notes <span style={{fontWeight:400,textTransform:'none',fontSize:11}}>(not shown to clients)</span></div><textarea className="notes-area" placeholder="e.g. paid cash, frame black, needs USB..." value={opNotes} onChange={e=>setOpNotes(e.target.value)}/></div>
        <div><div className="sec-label">Photos <span style={{fontWeight:400,textTransform:'none',fontSize:11}}>(optional)</span></div><PhotoUploader photos={photos} onChange={setPhotos} onPhotoClick={i=>setLightboxIdx(i)}/></div>
        <div className="form-actions"><button className="btn" onClick={onCancel}>Cancel</button><button className="btn btn-primary" onClick={nextStep}>Next: Package</button></div>
      </div>
      {lightboxIdx!==null&&photos.length>0&&<Lightbox photos={photos} initialIdx={lightboxIdx} onClose={()=>setLightboxIdx(null)}/>}
    </div>
  );
  if(step===1) return(
    <div className="panel"><Steps step={1}/>
      <div className="sec-label">Base package</div>
      <div className="pkg-grid">{PACKAGES.map(p=>(<div key={p.id} className={`pkg-card${pkg?.id===p.id?' pkg-card--sel':''}`} onClick={()=>{setPkg(p);if(p.id!=='custom')setCustomP('');}}><div className="pkg-name">{p.name}</div><div className="pkg-price">{p.id==='custom'?'Custom':fmt(prices[p.id]??0)}</div><div className="pkg-desc">{p.desc}</div></div>))}</div>
      {pkg?.id==='custom'&&<div className="field" style={{maxWidth:200,marginTop:12}}><label>Custom amount (AUD)</label><input type="number" min={0} step={0.01} value={customP} onChange={e=>setCustomP(e.target.value)} placeholder="0.00"/></div>}
      {pkg?.id==='custom'&&<div style={{marginTop:10}}><div className="sec-label">Delivery type</div><div className="pkg-grid" style={{gridTemplateColumns:'repeat(3,1fr)',marginTop:6}}>{[['digital','Digital'],['print','Print'],['both','Digital + Print']].map(([v,l])=>(<div key={v} className={`pkg-card${customPkgType===v?' pkg-card--sel':''}`} style={{padding:'10px 8px'}} onClick={()=>setCustomPkgType(v)}><div className="pkg-name" style={{fontSize:12}}>{l}</div></div>))}</div></div>}
      {pkg?.id==='custom'&&<div className="field" style={{maxWidth:180,marginTop:12}}><label>Number of images <span className="label-opt">(optional)</span></label><input type="number" min={1} step={1} value={customImageCount} onChange={e=>setCustomImageCount(e.target.value)} placeholder="e.g. 10"/></div>}
      <div className="sec-label" style={{marginTop:18}}>Add-ons</div>
      <div className="addon-list">{sessAddons.map(a=>{const qty=addonQtys[a.id]||0;const up=prices[a.id]??a.defaultPrice;return(<div key={a.id} className={`addon-item${qty>0?' addon-item--sel':''}`} style={{cursor:'default'}}><div className="addon-left">{a.isPrint&&<span className="badge badge--print" style={{fontSize:9,padding:'1px 4px',marginRight:4}}>Print</span>}{a.label}</div><div style={{display:'flex',alignItems:'center',gap:6,flexShrink:0}}><span className="addon-price">+{fmt(up)}</span><button className="qty-btn" onClick={()=>setAddonQty(a.id,qty-1)}>−</button><span className="qty-val">{qty}</span><button className="qty-btn" onClick={()=>setAddonQty(a.id,qty+1)}>+</button></div></div>);})}</div>
      {pkg&&pkgType!==basePkgType&&<div className="alert alert--info" style={{marginTop:8}}>Print add-on selected — booking will be classified as Digital + Print and appear in the print queue.</div>}
      <div className="total-bar"><div><div className="total-lbl">Total</div>{addonItems.length>0&&<div className="total-breakdown">{fmt(base)} {addonItems.map(a=>`+ ${fmt(a.price)}`).join(' ')}</div>}</div><div className="total-amt">{fmt(total)}</div></div>
      <div className="form-actions"><button className="btn" onClick={()=>setStep(0)}>Back</button><button className="btn btn-primary" onClick={nextStep}>Next: Delivery</button></div>
    </div>
  );
  const isDigital=pkgType==='digital'||pkgType==='both';
  return(
    <div className="panel"><Steps step={2}/>
      <div className="card" style={{marginBottom:16}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'flex-start'}}>
          <div><p style={{fontWeight:700,fontSize:15}}>{name}</p><p className="text-muted" style={{marginTop:3}}>{phone}{email?` · ${email}`:''}</p>{nums.length>0&&<p className="text-hint" style={{marginTop:3}}>Images: {nums.map(n=>'#'+n).join(', ')}</p>}</div>
          <div style={{textAlign:'right',flexShrink:0}}><span className={`badge badge--${pkg.id==='custom'?'custom':pkgType}`}>{pkg.name}{pkg.id!=='custom'&&pkgType!==basePkgType?' + Print':''}{pkg.id==='custom'?` (${pkgType==='both'?'D+Print':pkgType==='print'?'Print':'Digital'})`:''}</span><p style={{fontSize:22,fontWeight:800,marginTop:6,color:'var(--purple)'}}>{fmt(total)}</p></div>
        </div>
      </div>
      <p className="text-muted" style={{marginBottom:16}}>{isDigital?'Gallery link generated. Send after uploading photos.':'Print package. Invoice ready after booking.'}</p>
      <div className="form-actions" style={{justifyContent:'flex-start'}}><button className="btn" onClick={()=>setStep(1)}>Back</button><button className="btn btn-primary" disabled={saving} onClick={doSave}>{saving?'Saving...':'Create booking'}</button></div>
    </div>
  );
}

/* ── MESSAGE OVERRIDE EDITOR ── */
export function MessageOverrideEditor({booking:b,type,defaultWa,defaultEmailSubj,defaultEmailBody,onPatch}){
  const toast=useToast();const[open,setOpen]=useState(false);const[saving,setSaving]=useState(false);
  const ov=(b.msgOverride&&b.msgOverride[type])||{};
  const[wa,setWa]=useState(ov.wa||defaultWa);
  const[subj,setSubj]=useState(ov.emailSubj||defaultEmailSubj);
  const[body,setBody]=useState(ov.emailBody||defaultEmailBody);
  const hasOverride=!!(ov.wa||ov.emailSubj||ov.emailBody);
  async function save(){
    setSaving(true);
    const newOverride={...(b.msgOverride||{}),[type]:{wa,emailSubj:subj,emailBody:body}};
    await onPatch({msgOverride:newOverride});setSaving(false);setOpen(false);toast('Custom message saved');
  }
  async function reset(){
    setSaving(true);
    const newOverride={...(b.msgOverride||{})};delete newOverride[type];
    await onPatch({msgOverride:newOverride});setSaving(false);
    setWa(defaultWa);setSubj(defaultEmailSubj);setBody(defaultEmailBody);setOpen(false);toast('Reset to template');
  }
  if(!open) return(
    <div style={{marginTop:10,display:'flex',alignItems:'center',gap:8}}>
      <button className="btn btn-xs" onClick={()=>setOpen(true)}>{hasOverride?'Edit custom message':'Customize message for this client'}</button>
      {hasOverride&&<span className="badge badge--custom">Custom message active</span>}
    </div>
  );
  return(
    <div className="card" style={{marginTop:10}}>
      <div className="sec-label">Custom WhatsApp message</div>
      <textarea className="template-textarea" value={wa} onChange={e=>setWa(e.target.value)}/>
      <div className="sec-label" style={{marginTop:10}}>Custom email subject</div>
      <input value={subj} onChange={e=>setSubj(e.target.value)} style={{padding:'9px 11px',border:'1px solid var(--border2)',borderRadius:'var(--radius-sm)',background:'var(--surface)',outline:'none',fontSize:13,width:'100%'}}/>
      <div className="sec-label" style={{marginTop:10}}>Custom email body</div>
      <textarea className="template-textarea" value={body} onChange={e=>setBody(e.target.value)}/>
      <div className="form-actions">
        <button className="btn btn-sm" onClick={()=>setOpen(false)}>Cancel</button>
        {hasOverride&&<button className="btn btn-sm btn-danger" disabled={saving} onClick={reset}>Reset to template</button>}
        <button className="btn btn-sm btn-primary" disabled={saving} onClick={save}>{saving?'Saving...':'Save for this client'}</button>
      </div>
    </div>
  );
}

/* ── INVOICE VIEW ── */
export function InvoiceView({booking:b,settings,sessName,onPatch}){
  const toast=useToast();const s={...DEFAULT_SETTINGS,...settings};const invN=getInvNum(b);
  const tv=getTemplateVars(s);
  const bv={name:b.name.split(' ')[0],invoiceNum:invN,package:b.pkgName,total:fmt(b.total)};
  const defWa=s.invoiceMsgWa?interpolate(s.invoiceMsgWa,bv,tv):`Hi ${bv.name}! Invoice ${invN} — ${fmt(b.total)} from ${tv.company}. Thank you!`;
  const defSubj=s.invoiceMsgEmailSubj?interpolate(s.invoiceMsgEmailSubj,bv,tv):`Invoice ${invN} — ${tv.company}`;
  const defBody=s.invoiceMsgEmailBody?interpolate(s.invoiceMsgEmailBody,bv,tv):`Hi ${bv.name}!\n\nInvoice: ${invN}\nTotal: ${fmt(b.total)}\n\nThank you!`;
  const waMsg=resolveMsg(b.msgOverride?.invoice,'wa',defWa);
  const emailSubj=resolveMsg(b.msgOverride?.invoice,'emailSubj',defSubj);
  const emailBody=resolveMsg(b.msgOverride?.invoice,'emailBody',defBody);
  const waLink=`https://wa.me/${b.phone.replace(/\D/g,'')}?text=${encodeURIComponent(waMsg)}`;
  const logoSrc=s.headerLogo||s.logo||`data:image/png;base64,${DEFAULT_LOGO}`;
  const gst=s.gstEnabled?gstSplit(b.total,s.gstRate??10):null;
  function handlePDF(){try{downloadPDF(b,settings,sessName);toast('Invoice downloaded');}catch(e){console.error(e);toast('PDF error');}}
  return(
    <div>
      <div className="inv-wrap">
        <div className="inv-header">
          <div className="inv-logo" style={{background:s.headerLogo||s.logo?'transparent':'#000'}}><img src={logoSrc} alt=""/></div>
          <div className="inv-company"><p className="inv-company__name">{s.companyName||'Moments by RB'}</p><p className="inv-company__tag">{s.tagline}</p>{s.phone&&<p className="inv-company__contact">{s.phone}</p>}</div>
          <div className="inv-meta"><p className="inv-meta__num">{invN}</p><p className="inv-meta__date">{fmtDate(b.created)}</p>{sessName&&<p className="inv-meta__session">{sessName}</p>}</div>
        </div>
        <div className="inv-body">
          <div className="inv-billed"><p className="inv-section-label">Billed to</p><p className="inv-billed__name">{b.name}</p>{b.email&&<p className="inv-billed__detail">{b.email}</p>}<p className="inv-billed__detail">{b.phone}</p></div>
          <div style={{borderTop:'1px solid var(--border)',paddingTop:10}}>
            <div className="inv-row"><span>{b.pkgName}</span><span>{fmt(b.basePrice)}</span></div>
            {(b.addonItems||[]).map(a=><div key={a.id} className="inv-row"><span>{a.label}{a.qty>1?` ×${a.qty}`:''}</span><span>+{fmt(a.price)}</span></div>)}
            {b.nums?.length>0&&<p className="inv-nums">Images: {b.nums.map(n=>'#'+n).join(', ')}</p>}
            {gst&&<><div className="inv-row" style={{color:'var(--text3)'}}><span>Subtotal (ex. GST)</span><span>{fmt(gst.sub)}</span></div><div className="inv-row" style={{color:'var(--text3)'}}><span>GST ({s.gstRate??10}%)</span><span>{fmt(gst.gst)}</span></div></>}
            <div className="inv-total"><span>Total</span><span>{fmt(b.total)}</span></div>
          </div>
        </div>
        {s.footerNote&&<div className="inv-footer">{s.footerNote}</div>}
      </div>
      <div className="inv-actions">
        <button className="btn btn-primary" onClick={handlePDF}>Download PDF</button>
        <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn"><WaIcon/>Send on WhatsApp</a>
        {b.email&&<a href={`mailto:${b.email}?subject=${encodeURIComponent(emailSubj)}&body=${encodeURIComponent(emailBody)}`} className="btn"><EmailIcon/>Send by email</a>}
      </div>
      {onPatch&&<MessageOverrideEditor booking={b} type="invoice" defaultWa={defWa} defaultEmailSubj={defSubj} defaultEmailBody={defBody} onPatch={onPatch}/>}
    </div>
  );
}

/* ── GALLERY DELIVERY ── */
export function GalleryDelivery({booking:b,settings,onPatch}){
  const toast=useToast();const s={...DEFAULT_SETTINGS,...settings};
  const link=makeLink(b.id);const tv=getTemplateVars(s);
  const duration=durationFromBooking(b);
  const bv={name:b.name.split(' ')[0],link,expiry:fmtDate(new Date(b.expiry).getTime()),duration};
  const defWa=s.galleryMsgWa?interpolate(s.galleryMsgWa,bv,tv):`Hi ${bv.name}! Your photos are ready.\n\n${link}\n\nValid ${duration}.`;
  const defSubj=s.galleryMsgEmailSubj?interpolate(s.galleryMsgEmailSubj,bv,tv):`Your photos are ready — ${tv.company}`;
  const defBody=s.galleryMsgEmailBody?interpolate(s.galleryMsgEmailBody,bv,tv):`Hi ${bv.name}!\n\nYour gallery:\n${link}\n\nValid for ${duration}.`;
  const waMsg=resolveMsg(b.msgOverride?.gallery,'wa',defWa);
  const emailSubj=resolveMsg(b.msgOverride?.gallery,'emailSubj',defSubj);
  const emailBody=resolveMsg(b.msgOverride?.gallery,'emailBody',defBody);
  const waLink=`https://wa.me/${b.phone.replace(/\D/g,'')}?text=${encodeURIComponent(waMsg)}`;
  const[showQR,setShowQR]=useState(false);
  const hasPhotos=b.photos?.length>0;
  return(
    <div>
      <div className="sec-label">Gallery link</div>
      <div className="link-box"><span>{link}</span><button className="btn btn-sm" onClick={()=>{navigator.clipboard.writeText(link);toast('Link copied!');}}>Copy</button><button className="btn btn-sm" onClick={()=>window.open(link,'_blank')}>Preview link</button><button className="btn btn-sm" onClick={()=>setShowQR(true)}>QR code</button></div>
      <p className="text-hint" style={{marginTop:6}}>Expires {fmtDate(new Date(b.expiry).getTime())} · {daysLeft(b.expiry)} days · {b.galleryViews>0?`Opened ${b.galleryViews} time${b.galleryViews!==1?'s':''}`:''}</p>
      {!hasPhotos&&<div className="alert alert--warn" style={{marginTop:10}}>No photos uploaded yet.</div>}
      <div className="inv-actions" style={{marginTop:12}}>
        <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn"><WaIcon/>Send on WhatsApp</a>
        {b.email&&<a href={`mailto:${b.email}?subject=${encodeURIComponent(emailSubj)}&body=${encodeURIComponent(emailBody)}`} className="btn"><EmailIcon/>Send by email</a>}
      </div>
      {showQR&&<QRModal url={link} onClose={()=>setShowQR(false)}/>}
      {onPatch&&<MessageOverrideEditor booking={b} type="gallery" defaultWa={defWa} defaultEmailSubj={defSubj} defaultEmailBody={defBody} onPatch={onPatch}/>}
    </div>
  );
}

/* ── THERMAL RECEIPT ── */
export function printThermalReceipt(b,settings,sessName){
  const s={...DEFAULT_SETTINGS,...settings};const invN=getInvNum(b);
  const rows=(b.addonItems||[]).map(a=>`<tr><td>${a.label}${a.qty>1?` x${a.qty}`:''}</td><td style="text-align:right">A$${a.price.toFixed(2)}</td></tr>`).join('');
  const html=`<!DOCTYPE html><html><head><title>${invN}</title><style>
    *{margin:0;padding:0;box-sizing:border-box;}
    body{font-family:monospace;font-size:12px;width:80mm;padding:8px 4px;}
    h2{font-size:14px;text-align:center;margin-bottom:2px;}
    .sub{text-align:center;font-size:11px;color:#555;margin-bottom:8px;}
    .divider{border:none;border-top:1px dashed #000;margin:6px 0;}
    table{width:100%;border-collapse:collapse;}
    td{padding:2px 2px;vertical-align:top;}
    .total{font-size:14px;font-weight:bold;border-top:2px solid #000;margin-top:6px;padding-top:4px;}
    .footer{text-align:center;font-size:10px;margin-top:10px;}
    @media print{body{width:80mm;}@page{margin:0;size:80mm auto;}}
  </style></head><body>
    <h2>${s.companyName||'Moments by RB'}</h2>
    ${s.tagline?`<div class="sub">${s.tagline}</div>`:''}
    <hr class="divider">
    <table>
      <tr><td>Invoice</td><td style="text-align:right;font-family:monospace">${invN}</td></tr>
      <tr><td>Client</td><td style="text-align:right">${b.name}</td></tr>
      <tr><td>Date</td><td style="text-align:right">${new Date(b.created).toLocaleDateString('en-AU')}</td></tr>
      <tr><td>Time</td><td style="text-align:right">${new Date(b.created).toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'})}</td></tr>
      ${sessName?`<tr><td>Event</td><td style="text-align:right">${sessName}</td></tr>`:''}
      ${b.nums?.length>0?`<tr><td style="vertical-align:top">Images</td><td style="text-align:right;word-break:break-word">${b.nums.map(n=>'#'+n).join(', ')}</td></tr>`:''}
    </table>
    <hr class="divider">
    <table>
      <tr><td>${b.pkgName}</td><td style="text-align:right">A$${b.basePrice.toFixed(2)}</td></tr>
      ${rows}
    </table>
    <table class="total">
      <tr><td><b>TOTAL</b></td><td style="text-align:right"><b>A$${b.total.toFixed(2)}</b></td></tr>
      ${b.paid?'<tr><td colspan="2" style="text-align:center;color:#555">✓ Paid</td></tr>':''}
    </table>
    ${s.footerNote?`<div class="footer">${s.footerNote}</div>`:''}
  </body></html>`;
  const w=window.open('','_blank','width=400,height=600');if(!w)return;
  w.document.write(html);w.document.close();w.focus();setTimeout(()=>{w.print();},300);
}

/* ── BOOKING DETAIL ── */
export function BookingDetail({booking:init,sessions,settings,bookings,onBack,onRefresh,onEdit,onDuplicate}){
  const toast=useToast();
  const[b,setB]=useState(null);const[notes,setNotes]=useState('');const[saving,setSaving]=useState(false);const[notesSaving,setNotesSaving]=useState(false);const[syncing,setSyncing]=useState(false);const[photoSaving,setPhotoSaving]=useState(false);
  const[lightboxIdx,setLightboxIdx]=useState(null);

  // Always load the full booking (with photos) from DB before rendering.
  // The list query excludes photos to avoid timeouts, so we must re-fetch here.
  useEffect(()=>{
    setB(null);
    dbLoadBookingById(init.id).then(full=>{
      const bk=full||init;setB(bk);setNotes(bk.notes||'');
    }).catch(()=>{setB(init);setNotes(init.notes||'');});
  },[init.id]);

  if(!b) return(<div className="panel"><div style={{padding:30,textAlign:'center'}}><p className="text-hint">Loading booking...</p></div></div>);

  const isDigital=b.pkgType==='digital'||b.pkgType==='both';
  const sess=sessions.find(s=>s.id===b.sessionId);
  const returning=isReturning(b,bookings);
  const notesDirty=notes!==(b.notes||'');

  // Partial update — only writes the specific DB columns that changed.
  // Partial update — only writes the specific DB columns that changed.
  async function patch(changes){
    const nb={...b,...changes};setB(nb);setSaving(true);
    try{
      const dbCols={};
      if('paid' in changes)dbCols.paid=changes.paid;
      if('status' in changes)dbCols.status=changes.status;
      if('rush' in changes)dbCols.rush=changes.rush;
      if('notes' in changes)dbCols.notes=changes.notes;
      if('msgSentWa' in changes)dbCols.msg_sent_wa=changes.msgSentWa;
      if('msgSentEmail' in changes)dbCols.msg_sent_email=changes.msgSentEmail;
      if('photos' in changes)dbCols.photos=changes.photos;
      if('msgOverride' in changes)dbCols.msg_override=changes.msgOverride;
      if(Object.keys(dbCols).length>0)await dbPatchBooking(b.id,dbCols);
    }catch(e){console.error('patch failed:',e);toast('Save failed: '+(e?.message||'check connection'));}finally{setSaving(false);}
  }

  async function saveNotes(){
    setNotesSaving(true);
    const nb={...b,notes};setB(nb);
    try{await dbPatchBooking(b.id,{notes});toast('Notes saved');}
    catch{toast('Save failed — try again');}
    finally{setNotesSaving(false);}
  }
  async function handleSaveAll(){
    setSyncing(true);
    try{
      await dbPatchBooking(b.id,{notes});
      setB(prev=>({...prev,notes}));
      const fresh=await dbLoadBookingById(b.id);
      if(fresh){
        const localCount=(b.photos||[]).length;const remoteCount=(fresh.photos||[]).length;
        if(remoteCount===localCount){toast('✓ Saved — '+localCount+' photo'+(localCount!==1?'s':'')+' confirmed on gallery');}
        else{toast('⚠ '+localCount+' photos locally but '+remoteCount+' on server — try saving again');}
        setB(fresh);setNotes(fresh.notes||'');
      }else{toast('Saved');}
    }catch(e){toast('Error saving — check connection');}
    finally{setSyncing(false);}
  }
  async function handleSaveBack(){await handleSaveAll();onBack();}
  function handleBack(){
    if(notesDirty){if(!window.confirm('You have unsaved notes. Leave without saving?'))return;}
    onBack();
  }
  async function handlePhotoChange(newPhotos){
    setPhotoSaving(true);
    setB(prev=>({...prev,photos:newPhotos}));
    try{
      // 1. Upload any new files (marked _newData) to Storage
      const finalPhotos=[];
      for(const p of newPhotos){
        if(p._newData){
          const up=await storageUploadPhoto(b.id,p.name,p._newData);
          finalPhotos.push({id:p.id,name:p.name,path:up.path,url:up.url});
        }else{
          finalPhotos.push(p);
        }
      }
      // 2. Delete storage files that were removed from the list
      const keptPaths=new Set(photoPaths(finalPhotos));
      const removedPaths=photoPaths(b.photos).filter(pt=>!keptPaths.has(pt));
      if(removedPaths.length)await storageDeletePhotos(removedPaths);
      // 3. Save the tiny paths/urls array to the booking row
      await dbPatchBooking(b.id,{photos:finalPhotos});
      // 4. Verify
      const fresh=await dbLoadBookingById(b.id);
      if(fresh){
        const saved=(fresh.photos||[]).length;const local=finalPhotos.length;
        if(saved===local){toast('\u2713 '+local+' photo'+(local!==1?'s':'')+' saved to gallery');}
        else{toast('\u26a0 Only '+saved+'/'+local+' photos saved \u2014 try again');}
        setB(prev=>({...prev,photos:fresh.photos||[]}));
      }
    }catch(e){
      console.error('Photo save error:',e);
      toast('Photo save failed: '+(e?.message||'check connection'));
      try{const fresh=await dbLoadBookingById(b.id);if(fresh)setB(prev=>({...prev,photos:fresh.photos||[]}));}catch(_){}
    }finally{setPhotoSaving(false);}
  }
  async function handleClearAllPhotos(){
    setPhotoSaving(true);
    try{
      await storageDeleteBookingFolder(b.id);
      await dbPatchBooking(b.id,{photos:[]});
      setB(prev=>({...prev,photos:[]}));
      toast('All photos cleared');
    }catch(e){toast('Clear failed: '+(e?.message||''));}
    finally{setPhotoSaving(false);}
  }
  async function handleDelete(){if(!confirmTwice('Move this booking to Trash? You can restore it within 7 days from Settings → Backup.'))return;try{await safeOp(dbSoftDeleteBooking,b);await onRefresh();onBack();toast('Moved to Trash');}catch{toast('Error');}}
  async function handleClearAllPhotos(){await dbPatchBooking(b.id,{photos:[]});setB(prev=>({...prev,photos:[]}));toast('All photos cleared');}
  return(
    <div className="panel">
      <div className="back-row" style={{marginBottom:14}}>
        <button className="btn btn-sm" onClick={handleBack}>← Back to Bookings</button>
      </div>
      <div className="detail-header">
        <div className="detail-header__title">
          <span className="detail-name">{b.name}</span>
          {returning&&<span className="badge badge--returning">Returning</span>}
          {b.rush&&<span className="badge badge--rush">Rush</span>}
          <StatusDrop value={b.status} onChange={status=>{patch({status});toast('Status updated');}}/>
          <button className={`btn btn-xs ${b.paid?'btn-paid':'btn-unpaid'}`} onClick={()=>{patch({paid:!b.paid});toast(b.paid?'Marked unpaid':'Marked paid');}}>{b.paid?'Paid':'Unpaid'}</button>
          <button className={`btn btn-xs ${b.rush?'btn-rush--on':'btn-rush'}`} onClick={()=>{patch({rush:!b.rush});toast(b.rush?'Rush removed':'Marked rush');}}>Rush</button>
          <span className={`badge badge--${b.pkg==='custom'?'custom':b.pkgType}`}>{b.pkgName}</span>
          {saving&&<span className="text-hint" style={{fontSize:11}}>Saving...</span>}
        </div>
      </div>
      <div style={{display:'flex',gap:8,marginBottom:14,flexWrap:'wrap'}}>
        <button className="btn btn-sm" onClick={()=>onEdit(b)}>Edit booking</button>
        <button className="btn btn-sm" onClick={()=>onDuplicate(b)}>Duplicate booking</button>
        <button className="btn btn-sm" onClick={()=>printThermalReceipt(b,settings,sess?.name)}>🖨 Print receipt</button>
      </div>
      <div className="detail-stats">
        {[['Total',fmt(b.total)],['Images',`${b.nums?.length??0} no.`],['Invoice',getInvNum(b)]].map(([l,v])=>(<div key={l} className="card-sm"><p className="text-hint">{l}</p><p style={{fontWeight:700,marginTop:2,fontSize:12,fontFamily:l==='Invoice'?'monospace':'inherit'}}>{v}</p></div>))}
      </div>
      {sess&&<p className="text-hint" style={{marginBottom:4}}>{sess.name}{sess.date?` · ${fmtShort(sess.date)}`:''}{sess.location?` · ${sess.location}`:''}</p>}
      <p className="text-muted" style={{marginBottom:6}}>{b.phone}{b.email?` · ${b.email}`:''}</p>
      {b.galleryViews>0&&<p className="text-hint" style={{marginBottom:10}}>Gallery opened {b.galleryViews} time{b.galleryViews!==1?'s':''}</p>}
      <div style={{display:'flex',gap:8,marginBottom:14,alignItems:'center',flexWrap:'wrap'}}>
        <span className="text-hint">Msg sent:</span>
        <button className={`msg-icon${b.msgSentWa?' msg-icon--sent':''}`} title={b.msgSentWa?'WA sent':'Mark WA sent'} onClick={()=>{patch({msgSentWa:!b.msgSentWa});toast(b.msgSentWa?'WA unmarked':'WA marked sent');}}><WaIcon/></button>
        <button className={`msg-icon${b.msgSentEmail?' msg-icon--sent':''}`} title={b.msgSentEmail?'Email sent':'Mark email sent'} onClick={()=>{patch({msgSentEmail:!b.msgSentEmail});toast(b.msgSentEmail?'Email unmarked':'Email marked sent');}}><EmailIcon/></button>
      </div>
      {b.nums?.length>0&&<div style={{marginBottom:14}}><div className="sec-label">Image numbers</div><div className="nums-wrap">{b.nums.map(n=><span key={n} className="num-tag">#{n}</span>)}</div></div>}
      <div className="divider"/>
      <div className="sec-label">Operator notes <span style={{fontWeight:400,textTransform:'none',fontSize:11,letterSpacing:0}}>(not shown to clients)</span></div>
      <textarea className="notes-area" placeholder="e.g. paid cash, frame black, needs USB..." value={notes} onChange={e=>setNotes(e.target.value)}/>
      <div style={{marginTop:6,display:'flex',alignItems:'center',gap:8}}>
        <button className="btn btn-sm btn-primary" disabled={!notesDirty||notesSaving} onClick={saveNotes}>{notesSaving?'Saving...':'Save notes'}</button>
        {notesDirty&&!notesSaving&&<span className="text-hint">Unsaved changes</span>}
      </div>
      <div className="divider"/>
      <div className="sec-label">Photos</div>
      <PhotoUploader photos={b.photos??[]} onChange={handlePhotoChange} onPhotoClick={i=>setLightboxIdx(i)} onClearAll={handleClearAllPhotos} saving={photoSaving}/>
      {lightboxIdx!==null&&(b.photos||[]).length>0&&!photoSaving&&<Lightbox photos={b.photos} initialIdx={lightboxIdx} onClose={()=>setLightboxIdx(null)}/>}
      <div className="divider"/>
      {isDigital&&<><div className="sec-label">Gallery delivery</div><GalleryDelivery booking={b} settings={settings} onPatch={patch}/><div className="divider"/></>}
      <div className="sec-label">Invoice</div>
      <InvoiceView booking={b} settings={settings} sessName={sess?.name} onPatch={patch}/>
      <div className="divider"/>
      <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>
        <button className="btn btn-sm btn-primary" disabled={syncing} onClick={handleSaveAll}>{syncing?'Checking...':'Save changes'}</button>
        <button className="btn btn-sm btn-primary" disabled={syncing} onClick={handleSaveBack}>{syncing?'Saving...':'Save & back'}</button>
        <button className="btn btn-danger btn-sm" onClick={handleDelete}>Move to Trash</button>
      </div>
    </div>
  );
}

/* ── BOOKING EDIT FORM ── */
export function BookingEditForm({booking:b,sessions,settings,onSave,onCancel}){
  const toast=useToast();
  const allSessions=sessions;
  const[sessionId,setSessId]=useState(b.sessionId);
  const[name,setName]=useState(b.name);const[phone,setPhone]=useState(b.phone);const[email,setEmail]=useState(b.email||'');
  const[numIn,setNumIn]=useState('');const[nums,setNums]=useState(b.nums||[]);
  const[pkgId,setPkgId]=useState(b.pkg);const[customP,setCustomP]=useState(b.pkg==='custom'?String(b.basePrice):'');
  const[customPkgType,setCustomPkgType]=useState(b.pkg==='custom'?b.pkgType:'digital');
  const[addonQtys,setAddonQtys]=useState(()=>{const m={};(b.addonItems||[]).forEach(a=>{m[a.id]=(a.qty||1);});return m;});
  const[saving,setSaving]=useState(false);
  const curSess=allSessions.find(s=>s.id===sessionId);
  const prices={...DEFAULT_PRICES,...(curSess?.prices??{})};
  const sessAddons=getSessionAddons(curSess,settings);
  const pkg=PACKAGES.find(p=>p.id===pkgId);
  const base=pkgId==='custom'?(parseFloat(customP)||0):(prices[pkgId]??0);
  const addonItems=sessAddons.filter(a=>(addonQtys[a.id]||0)>0).map(a=>{const qty=addonQtys[a.id]||1;const price=prices[a.id]??a.defaultPrice;return{id:a.id,label:a.label,price:price*qty,qty,isPrint:a.isPrint};});
  const total=base+addonItems.reduce((s,a)=>s+a.price,0);
  const basePkgType=pkg?.type||'digital';
  const pkgType=pkgId==='custom'?customPkgType:computePkgType(basePkgType,addonQtys,sessAddons);
  function addNum(){const parts=numIn.trim().split(/[\s,]+/).filter(s=>/^\d{1,5}$/.test(s));if(!parts.length){toast('Enter valid image numbers');return;}setNums(p=>[...new Set([...p,...parts])]);setNumIn('');}
  function setAddonQty(id,qty){setAddonQtys(p=>({...p,[id]:Math.max(0,Math.min(10,qty))}));}
  async function doSave(){
    if(!name.trim()){toast('Enter client name');return;}if(!phone.trim()){toast('Enter phone number');return;}if(!pkg){toast('Select a package');return;}
    if(pkgId==='custom'&&!customP){toast('Enter custom price');return;}
    setSaving(true);
    try{
      await onSave({...b,sessionId,name:name.trim(),phone:phone.trim(),email:email.trim(),nums,pkg:pkgId,pkgName:pkg.name,pkgType,basePrice:base,addonItems,addonTotal:addonItems.reduce((s,a)=>s+a.price,0),total});
      toast('Booking updated');
    }finally{setSaving(false);}
  }
  return(
    <div className="panel">
      <div className="back-row"><button className="btn btn-sm" onClick={onCancel}>Cancel</button><span style={{fontWeight:700,fontSize:15}}>Edit booking</span></div>
      <div style={{display:'flex',flexDirection:'column',gap:14}}>
        <div className="field"><label>Session</label><select value={sessionId} onChange={e=>setSessId(e.target.value)}>{allSessions.map(s=><option key={s.id} value={s.id}>{s.name}{s.date?` — ${fmtShort(s.date)}`:''}{s.archived?' (archived)':''}</option>)}</select></div>
        <div className="row2">
          <div className="field"><label>Client name</label><input value={name} onChange={e=>setName(e.target.value)}/></div>
          <div className="field"><label>WhatsApp number</label><input value={phone} onChange={e=>setPhone(e.target.value)}/></div>
        </div>
        <div className="field"><label>Email <span className="label-opt">(optional)</span></label><input value={email} onChange={e=>setEmail(e.target.value)}/></div>
        <div><div className="sec-label">Image numbers</div><div className="num-input-row"><input value={numIn} onChange={e=>setNumIn(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addNum()} placeholder="001, 002 — comma or Enter"/><button className="btn btn-sm" onClick={addNum}>Add</button></div>{nums.length>0&&<div className="nums-wrap">{nums.map(n=><span key={n} className="num-tag">#{n}<button onClick={()=>setNums(p=>p.filter(x=>x!==n))}>×</button></span>)}</div>}</div>
        <div className="sec-label">Package</div>
        <div className="pkg-grid">{PACKAGES.map(p=>(<div key={p.id} className={`pkg-card${pkgId===p.id?' pkg-card--sel':''}`} onClick={()=>{setPkgId(p.id);if(p.id!=='custom')setCustomP('');}}><div className="pkg-name">{p.name}</div><div className="pkg-price">{p.id==='custom'?'Custom':fmt(prices[p.id]??0)}</div></div>))}</div>
        {pkgId==='custom'&&<div className="field" style={{maxWidth:200}}><label>Custom amount (AUD)</label><input type="number" min={0} step={0.01} value={customP} onChange={e=>setCustomP(e.target.value)}/></div>}
        {pkgId==='custom'&&<div><div className="sec-label">Delivery type</div><div className="pkg-grid" style={{gridTemplateColumns:'repeat(3,1fr)',marginTop:6}}>{[['digital','Digital'],['print','Print'],['both','Digital + Print']].map(([v,l])=>(<div key={v} className={`pkg-card${customPkgType===v?' pkg-card--sel':''}`} style={{padding:'10px 8px'}} onClick={()=>setCustomPkgType(v)}><div className="pkg-name" style={{fontSize:12}}>{l}</div></div>))}</div></div>}
        <div className="sec-label">Add-ons</div>
        <div className="addon-list">{sessAddons.map(a=>{const qty=addonQtys[a.id]||0;const up=prices[a.id]??a.defaultPrice;return(<div key={a.id} className={`addon-item${qty>0?' addon-item--sel':''}`} style={{cursor:'default'}}><div className="addon-left">{a.isPrint&&<span className="badge badge--print" style={{fontSize:9,padding:'1px 4px',marginRight:4}}>Print</span>}{a.label}</div><div style={{display:'flex',alignItems:'center',gap:6,flexShrink:0}}><span className="addon-price">+{fmt(up)}</span><button className="qty-btn" onClick={()=>setAddonQty(a.id,qty-1)}>−</button><span className="qty-val">{qty}</span><button className="qty-btn" onClick={()=>setAddonQty(a.id,qty+1)}>+</button></div></div>);})}</div>
        <div className="total-bar"><div><div className="total-lbl">New total</div>{addonItems.length>0&&<div className="total-breakdown">{fmt(base)} {addonItems.map(a=>`+ ${fmt(a.price)}`).join(' ')}</div>}{total!==b.total&&<div className="total-breakdown">Was {fmt(b.total)}</div>}</div><div className="total-amt">{fmt(total)}</div></div>
        <div className="alert alert--info">Invoice number stays the same ({getInvNum(b)}). Re-send the invoice to the client if the total changed.</div>
        <div className="form-actions"><button className="btn" onClick={onCancel}>Cancel</button><button className="btn btn-primary" disabled={saving} onClick={doSave}>{saving?'Saving...':'Save changes'}</button></div>
      </div>
    </div>
  );
}

/* ── SESSION FORM ── */
export function SessionForm({onSave,onCancel,editSess}){
  const toast=useToast();const es=editSess;const isCopy=!!es?._isCopy;
  const[name,setName]=useState(es?.name??'');const[date,setDate]=useState(isCopy?'':(es?.date??''));const[time,setTime]=useState(es?.time??'');
  const[loc,setLoc]=useState(es?.location??'');const[poster,setPoster]=useState(es?.poster??'');
  const[prices,setPrices]=useState({...DEFAULT_PRICES,...(es?.prices??{})});
  const[capacity,setCapacity]=useState(es?.capacity||'');
  const[notes,setNotes]=useState(es?.notes||'');
  const[revenueTarget,setRevenueTarget]=useState(es?.revenueTarget||'');
  const[color,setColor]=useState(es?.color||null);
  const[expiryDays,setExpiryDays]=useState(es?.expiryDays||14);
  const[customExpiry,setCustomExpiry]=useState(![7,14,21,28].includes(es?.expiryDays||14));
  const[customAddons,setCustomAddons]=useState(es?.customAddons||[]);
  const[caLabel,setCaLabel]=useState('');const[caPrice,setCaPrice]=useState('');const[caIsPrint,setCaIsPrint]=useState(false);
  const[saving,setSaving]=useState(false);const posterRef=useRef();
  async function handlePoster(files){const f=files[0];if(!f||!f.type.startsWith('image/'))return;const raw=await toBase64(f);setPoster(await compressImage(raw,600,0.85));}
  function setP(k,v){setPrices(p=>({...p,[k]:parseFloat(v)||0}));}
  function addCustomAddon(){
    const label=caLabel.trim();const price=parseFloat(caPrice);
    if(!label){toast('Enter an add-on name');return;}
    if(isNaN(price)||price<0){toast('Enter a valid price');return;}
    setCustomAddons(p=>[...p,{id:'custom_'+uid(),label,price,isPrint:caIsPrint}]);setCaLabel('');setCaPrice('');setCaIsPrint(false);
  }
  function removeCustomAddon(id){setCustomAddons(p=>p.filter(a=>a.id!==id));}
  async function doSave(){
    if(!name.trim()){toast('Enter session name');return;}setSaving(true);
    const id=isCopy?uid():(es?.id??uid());
    const created=isCopy?Date.now():(es?.created??Date.now());
    await onSave({id,name:name.trim(),date,time,location:loc.trim(),poster,prices,capacity:capacity?parseInt(capacity):null,notes,revenueTarget:revenueTarget?parseFloat(revenueTarget):null,customAddons,color:color||null,expiryDays:expiryDays||14,archived:isCopy?false:(es?.archived??false),deleted:false,deletedAt:null,created});
    setSaving(false);
  }
  return(
    <div className="panel">
      <div className="back-row"><button className="btn btn-sm" onClick={onCancel}>Back</button><span style={{fontWeight:700,fontSize:15}}>{isCopy?'Duplicate session':es?'Edit session':'New session'}</span></div>
      {isCopy&&<div className="alert alert--info" style={{marginBottom:14}}>Creating a copy of "{es.name.replace(/ \(Copy\)$/,'')}" with the same pricing and add-ons. Set a new date below.</div>}
      <div className="card" style={{marginBottom:14}}>
        <h3 style={{marginBottom:14}}>Event details</h3>
        <div style={{display:'flex',flexDirection:'column',gap:12}}>
          <div className="field"><label>Session name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Autumn Gala 2026"/></div>
          <div className="row3"><div className="field"><label>Date</label><input type="date" value={date} onChange={e=>setDate(e.target.value)}/></div><div className="field"><label>Time</label><input type="time" value={time} onChange={e=>setTime(e.target.value)}/></div><div className="field"><label>Location</label><input value={loc} onChange={e=>setLoc(e.target.value)} placeholder="Venue name"/></div></div>
          <div className="row2"><div className="field"><label>Max bookings <span className="label-opt">(capacity)</span></label><input type="number" min={1} value={capacity} onChange={e=>setCapacity(e.target.value)} placeholder="Unlimited"/></div><div className="field"><label>Revenue target (AUD) <span className="label-opt">(optional)</span></label><input type="number" min={0} step={1} value={revenueTarget} onChange={e=>setRevenueTarget(e.target.value)} placeholder="e.g. 2000"/></div></div>
          <div className="field"><label>Gallery link expiry</label>
            <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:4}}>
              {[[7,'1 week'],[14,'2 weeks'],[21,'3 weeks'],[28,'4 weeks']].map(([d,l])=>(
                <button key={d} type="button" className={`filter-pill${!customExpiry&&expiryDays===d?' filter-pill--on':''}`} onClick={()=>{setExpiryDays(d);setCustomExpiry(false);}}>{l}</button>
              ))}
              <button type="button" className={`filter-pill${customExpiry?' filter-pill--on':''}`} onClick={()=>setCustomExpiry(true)}>Custom</button>
            </div>
            {customExpiry&&<div style={{display:'flex',alignItems:'center',gap:8,marginTop:8}}><input type="number" min={1} max={90} value={expiryDays} onChange={e=>setExpiryDays(parseInt(e.target.value)||14)} style={{width:70,padding:'6px 8px',border:'1px solid var(--border2)',borderRadius:'var(--radius-sm)',background:'var(--surface)',color:'var(--text)'}}/><span className="text-hint">days ({durationLabel(expiryDays)})</span></div>}
            {!customExpiry&&<p className="text-hint" style={{marginTop:6}}>Gallery links for bookings in this event will expire after {durationLabel(expiryDays)}. Photos are wiped automatically after expiry.</p>}
          </div>
          <div className="field"><label>Session notes <span className="label-opt">(operator only)</span></label><input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="e.g. venue coordinator: Jane 0412 345 678"/></div>
          <div className="field"><label>Event colour <span className="label-opt">(appears on booking list)</span></label>
            <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:4}}>
              {ADDON_COLORS.map(c=><div key={c} onClick={()=>setColor(color===c?null:c)} style={{width:28,height:28,borderRadius:'50%',background:c,cursor:'pointer',border:color===c?'3px solid var(--text)':'3px solid transparent',boxSizing:'border-box'}}/>)}
              {color&&<button className="btn btn-xs btn-danger" style={{alignSelf:'center'}} onClick={()=>setColor(null)}>Clear</button>}
            </div>
          </div>
          <div className="field"><label>Event poster <span className="label-opt">(optional)</span></label>
            <div style={{display:'flex',alignItems:'center',gap:14}}><div className="poster-upload" onClick={()=>posterRef.current.click()}>{poster?<img src={poster} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}}/>:<span className="text-hint" style={{fontSize:10}}>Upload</span>}</div><div><p className="text-muted">{poster?'Click to change':'Click to upload'}</p>{poster&&<button className="btn btn-xs btn-danger" style={{marginTop:6}} onClick={()=>setPoster('')}>Remove</button>}</div></div>
            <input ref={posterRef} type="file" accept="image/*" style={{display:'none'}} onChange={e=>handlePoster(e.target.files)}/>
          </div>
        </div>
      </div>
      <div className="card" style={{marginBottom:14}}>
        <h3 style={{marginBottom:4}}>Session pricing</h3>
        <p className="text-hint" style={{marginBottom:12}}>Override defaults for this event only.</p>
        <div className="sec-label">Packages</div>
        {PACKAGES.filter(p=>p.id!=='custom').map(p=>(<div key={p.id} className="price-row"><span>{p.name}</span><div style={{display:'flex',alignItems:'center',gap:6}}><span className="text-hint">A$</span><input type="number" min={0} step={0.01} className="price-input" value={prices[p.id]??0} onChange={e=>setP(p.id,e.target.value)}/></div></div>))}
        <div className="sec-label" style={{marginTop:12}}>Add-ons</div>
        {ADDONS.map(a=>(<div key={a.id} className="price-row"><span>{a.label}</span><div style={{display:'flex',alignItems:'center',gap:6}}><span className="text-hint">A$</span><input type="number" min={0} step={0.01} className="price-input" value={prices[a.id]??a.defaultPrice} onChange={e=>setP(a.id,e.target.value)}/></div></div>))}
      </div>
      <div className="card" style={{marginBottom:14}}>
        <h3 style={{marginBottom:4}}>Custom add-ons</h3>
        <p className="text-hint" style={{marginBottom:12}}>One-off extras for this session only — e.g. "Photo magnet" or "USB copy".</p>
        {customAddons.length>0&&customAddons.map(a=>(<div key={a.id} className="price-row"><span>{a.label}</span><div style={{display:'flex',alignItems:'center',gap:10}}><span style={{fontWeight:600}}>{fmt(a.price)}</span><button className="btn btn-xs btn-danger" onClick={()=>removeCustomAddon(a.id)}>Remove</button></div></div>))}
        <div className="row2" style={{marginTop:customAddons.length>0?12:0,alignItems:'flex-end'}}>
          <div className="field"><label>Add-on name</label><input value={caLabel} onChange={e=>setCaLabel(e.target.value)} placeholder="e.g. Photo magnet"/></div>
          <div style={{display:'flex',gap:8,alignItems:'flex-end'}}>
            <div className="field" style={{flex:1}}><label>Price (AUD)</label><input type="number" min={0} step={0.01} value={caPrice} onChange={e=>setCaPrice(e.target.value)} placeholder="0.00"/></div>
            <button className="btn btn-sm" style={{marginBottom:1}} onClick={addCustomAddon}>Add</button>
          </div>
        </div>
        <div className="toggle-row" style={{marginTop:8}}>
          <span style={{fontSize:13}}>This add-on requires printing (sends to print queue)</span>
          <button className={`toggle${caIsPrint?' toggle--on':''}`} onClick={()=>setCaIsPrint(p=>!p)}/>
        </div>
      </div>
      <div className="form-actions"><button className="btn" onClick={onCancel}>Cancel</button><button className="btn btn-primary" disabled={saving} onClick={doSave}>{saving?'Saving...':(isCopy?'Create copy':es?'Save changes':'Create session')}</button></div>
    </div>
  );
}
