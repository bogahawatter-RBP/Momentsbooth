import React,{useState,useEffect,useRef,useCallback,createContext,useContext} from 'react';
import {DEFAULT_LOGO,STATUS_OPTS,authSignIn,photoSrc,readImgs} from '../lib/core.jsx';

/* ── TOAST ── */
export const ToastCtx=createContext(null);
export function ToastProvider({children}){const[msg,setMsg]=useState(null);const show=useCallback(m=>{setMsg(m);setTimeout(()=>setMsg(null),2600);},[]);return <ToastCtx.Provider value={show}>{children}{msg&&<div className="toast">{msg}</div>}</ToastCtx.Provider>;}
export const useToast=()=>useContext(ToastCtx);

/* ── ICONS ── */
export const WaIcon=()=><svg viewBox="0 0 24 24" width="14" height="14" fill="#25D366"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>;
export const EmailIcon=()=><svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>;

/* ── PIN SCREEN ── */
export function PinScreen({storedPin,type='operator',onUnlock,onCancel}){
  const[pin,setPin]=useState('');const[error,setError]=useState(false);const inputRef=useRef();
  useEffect(()=>{setTimeout(()=>inputRef.current?.focus(),100);},[]);
  function handleChange(e){
    const val=e.target.value.replace(/\D/g,'').slice(0,4);
    setPin(val);setError(false);
    if(val.length===4){
      if(val===storedPin){onUnlock();}
      else{setError(true);setTimeout(()=>{setPin('');setError(false);inputRef.current?.focus();},800);}
    }
  }
  return(
    <div className="pin-screen">
      <img src={`data:image/png;base64,${DEFAULT_LOGO}`} className="pin-logo" alt=""/>
      {type==='admin'&&<span className="pin-admin-badge">Admin access</span>}
      <p className="pin-title">{type==='admin'?'Enter admin PIN':'Enter PIN to continue'}</p>
      <input ref={inputRef} type="password" inputMode="numeric" pattern="[0-9]*" className={`pin-input${error?' pin-input--error':''}`} value={pin} onChange={handleChange} maxLength={4} placeholder="    " autoFocus/>
      {error&&<p className="pin-error">Incorrect PIN — try again</p>}
      {onCancel&&<button className="btn btn-sm" style={{background:'rgba(255,255,255,.1)',color:'rgba(255,255,255,.7)',border:'1px solid rgba(255,255,255,.15)',marginTop:4}} onClick={onCancel}>Cancel</button>}
    </div>
  );
}

/* ── LOGIN SCREEN ── */
export function LoginScreen({onLogin}){
  const[email,setEmail]=useState('');const[pw,setPw]=useState('');const[err,setErr]=useState('');const[busy,setBusy]=useState(false);
  async function doLogin(){
    if(!email.trim()||!pw){setErr('Enter email and password');return;}
    setBusy(true);setErr('');
    try{const session=await authSignIn(email.trim(),pw);onLogin(session);}
    catch(e){setErr(e?.message==='Invalid login credentials'?'Wrong email or password':(e?.message||'Login failed'));}
    finally{setBusy(false);}
  }
  return(
    <div className="spin">
      <div className="app-logo"><img src={`data:image/png;base64,${DEFAULT_LOGO}`} alt=""/></div>
      <p style={{fontWeight:700,fontSize:16}}>Operator login</p>
      <div style={{display:'flex',flexDirection:'column',gap:10,width:280}}>
        <input type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} onKeyDown={e=>e.key==='Enter'&&doLogin()} autoFocus style={{padding:'11px 13px',border:'1px solid var(--border2)',borderRadius:'var(--radius-sm)',background:'var(--surface)',color:'var(--text)',fontSize:14,outline:'none'}}/>
        <input type="password" placeholder="Password" value={pw} onChange={e=>setPw(e.target.value)} onKeyDown={e=>e.key==='Enter'&&doLogin()} style={{padding:'11px 13px',border:'1px solid var(--border2)',borderRadius:'var(--radius-sm)',background:'var(--surface)',color:'var(--text)',fontSize:14,outline:'none'}}/>
        {err&&<p style={{color:'var(--red)',fontSize:13}}>{err}</p>}
        <button className="btn btn-primary" disabled={busy} onClick={doLogin}>{busy?'Signing in...':'Sign in'}</button>
      </div>
    </div>
  );
}

/* ── LIGHTBOX ── */
export function Lightbox({photos,initialIdx=0,onClose}){
  const[idx,setIdx]=useState(initialIdx);
  useEffect(()=>{
    function onKey(e){if(e.key==='Escape')onClose();else if(e.key==='ArrowLeft')setIdx(i=>Math.max(0,i-1));else if(e.key==='ArrowRight')setIdx(i=>Math.min(photos.length-1,i+1));}
    document.addEventListener('keydown',onKey);return()=>document.removeEventListener('keydown',onKey);
  },[photos.length,onClose]);
  return(
    <div className="lightbox" onClick={onClose}>
      <button className="lightbox__close" onClick={onClose}>×</button>
      <img className="lightbox__img" src={photoSrc(photos[idx])} alt="" onClick={e=>e.stopPropagation()}/>
      {photos.length>1&&<>
        <button className="lightbox__prev" disabled={idx===0} onClick={e=>{e.stopPropagation();setIdx(i=>Math.max(0,i-1));}}>‹</button>
        <button className="lightbox__next" disabled={idx===photos.length-1} onClick={e=>{e.stopPropagation();setIdx(i=>Math.min(photos.length-1,i+1));}}>›</button>
        <div className="lightbox__count">{idx+1} / {photos.length}</div>
      </>}
    </div>
  );
}

/* ── QR MODAL ── */
export function QRModal({url,onClose}){
  const qrSrc=`https://api.qrserver.com/v1/create-qr-code/?size=220x220&bgcolor=ffffff&color=000000&qzone=2&data=${encodeURIComponent(url)}`;
  return(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={e=>e.stopPropagation()}>
        <h3>Gallery QR Code</h3>
        <img src={qrSrc} alt="QR Code" style={{width:220,height:220,borderRadius:4,background:'#fff'}}/>
        <p className="text-hint">Client scans to open their gallery</p>
        <div style={{display:'flex',gap:8}}>
          <button className="btn btn-sm" onClick={()=>navigator.clipboard.writeText(url)}>Copy link</button>
          <button className="btn btn-sm" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

/* ── STEPS ── */
export function Steps({step}){const labels=['Details','Package','Delivery'];return(<div className="steps">{labels.map((l,i)=>(<span key={l} className="step-item"><span className={`step-dot ${i<step?'done':i===step?'active':'pending'}`}>{i<step?'✓':i+1}</span><span className={`step-label${i===step?' step-label--active':''}`}>{l}</span>{i<labels.length-1&&<span className="step-line"/>}</span>))}</div>);}

/* ── STATUS DROPDOWN ── */
export function StatusDrop({value,onChange}){return(<select className={`status-select status-select--${value}`} value={value} onClick={e=>e.stopPropagation()} onChange={e=>onChange(e.target.value)}>{STATUS_OPTS.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select>);}

/* ── PHOTO UPLOADER ── */
export function PhotoUploader({photos=[],onChange,onPhotoClick,onClearAll,saving=false}){
  const ref=useRef();const[drag,setDrag]=useState(false);const[processing,setProcessing]=useState(false);
  function uniqueName(name,existing){
    const dot=name.lastIndexOf('.');
    const base=dot>0?name.slice(0,dot):name;const ext=dot>0?name.slice(dot):'';
    let n=2;let candidate=`${base} (${n})${ext}`;
    while(existing.has(candidate)){n++;candidate=`${base} (${n})${ext}`;}
    return candidate;
  }
  async function handle(fl){
    if(processing||saving)return;
    setProcessing(true);
    try{
      const imgs=await readImgs(fl);
      const merged=[...photos];
      const names=new Set(merged.map(p=>p.name).filter(Boolean));
      for(const newImg of imgs){
        const idx=merged.findIndex(p=>p.name&&p.name===newImg.name);
        if(idx>=0){
          const replace=window.confirm(`"${newImg.name}" already exists in this booking.\n\nOK = Replace the existing photo\nCancel = Keep both (new file is renamed)`);
          if(replace){
            merged[idx]={...merged[idx],_newData:newImg.data};
          }else{
            const newName=uniqueName(newImg.name,names);
            names.add(newName);
            merged.push({id:newImg.id,name:newName,_newData:newImg.data});
          }
        }else{
          names.add(newImg.name);
          merged.push({id:newImg.id,name:newImg.name,_newData:newImg.data});
        }
      }
      onChange(merged);
    }finally{setProcessing(false);}
  }
  async function handleClearAll(){
    if(!window.confirm(`Remove all ${photos.length} photo${photos.length!==1?'s':''}? This will also clear them from the database.`))return;
    if(!window.confirm('Are you sure? This cannot be undone.'))return;
    onChange([]);if(onClearAll)await onClearAll();
  }
  const[selMode,setSelMode]=useState(false);const[sel,setSel]=useState(new Set());
  function toggleSel(i){setSel(p=>{const s=new Set(p);if(s.has(i))s.delete(i);else s.add(i);return s;});}
  function exitSelMode(){setSelMode(false);setSel(new Set());}
  async function deleteSelected(){
    if(!sel.size)return;
    if(!window.confirm(`Delete ${sel.size} selected photo${sel.size!==1?'s':''}? They will also be removed from the gallery.`))return;
    const remaining=photos.filter((_,i)=>!sel.has(i));
    exitSelMode();
    onChange(remaining); // one batch: single storage remove + single DB write
  }
  const busy=processing||saving;
  const statusText=saving?'Saving to database...':(processing?'Processing photos...':(photos.length>0?`${photos.length} photo${photos.length!==1?'s':''} — click or drag to add more`:'Click or drag photos here'));
  return(
    <div>
      <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:6,flexWrap:'wrap'}}>
        <div className={`upload-zone${drag?' upload-zone--drag':''}${busy?' upload-zone--busy':''}`} style={{flex:1,margin:0,minWidth:180}} onClick={()=>!busy&&!selMode&&ref.current.click()} onDragOver={e=>{e.preventDefault();if(!busy)setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);if(!busy)handle(e.dataTransfer.files);}}>
          {busy&&<span className="upload-spinner"/>}{statusText}
        </div>
        {photos.length>0&&!busy&&!selMode&&<button className="btn btn-sm" onClick={()=>setSelMode(true)}>Select</button>}
        {photos.length>0&&!busy&&!selMode&&<button className="btn btn-sm btn-danger" onClick={handleClearAll}>Clear all</button>}
        {selMode&&!busy&&<>
          <button className="btn btn-sm" onClick={()=>setSel(new Set(photos.map((_,i)=>i)))}>All</button>
          <button className="btn btn-sm btn-danger" disabled={!sel.size} onClick={deleteSelected}>Delete selected ({sel.size})</button>
          <button className="btn btn-sm" onClick={exitSelMode}>Cancel</button>
        </>}
      </div>
      <input ref={ref} type="file" accept="image/*" multiple style={{display:'none'}} onChange={e=>handle(e.target.files)}/>
      {photos.length>0&&(
        <div className="photo-thumbs">
          {photos.map((p,i)=>(
            <div key={p.id||i} style={{display:'flex',flexDirection:'column',gap:2}}>
              <div className={`photo-thumb${selMode&&sel.has(i)?' photo-thumb--sel':''}`} onClick={()=>{if(selMode){toggleSel(i);}else if(onPhotoClick){onPhotoClick(i);}}}>
                <img src={photoSrc(p)} alt={p.name||''}/>
                {selMode&&<span className={`photo-thumb__chk${sel.has(i)?' photo-thumb__chk--on':''}`}>{sel.has(i)?'✓':''}</span>}
                {!selMode&&!busy&&<button className="photo-thumb__del" onClick={e=>{e.stopPropagation();onChange(photos.filter((_,j)=>j!==i));}}>×</button>}
              </div>
              {p.name&&<span className="photo-thumb__name" title={p.name}>{p.name}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── CLIENT AUTOFILL ── */
export function ClientAutofill({value,onChange,onSelect,bookings}){
  const[open,setOpen]=useState(false);const[results,setResults]=useState([]);
  useEffect(()=>{
    if(value.length<2){setResults([]);setOpen(false);return;}
    const q=value.toLowerCase();const seen=new Set();
    const matches=bookings.filter(b=>(b.name.toLowerCase().includes(q)||b.phone.includes(q))&&!seen.has(b.phone)&&seen.add(b.phone)).slice(0,5);
    setResults(matches);setOpen(matches.length>0);
  },[value,bookings]);
  return(
    <div className="autofill-wrap">
      <input value={value} onChange={e=>onChange(e.target.value.replace(/[^a-zA-Z\s'-]/g,''))} onBlur={()=>setTimeout(()=>setOpen(false),200)} placeholder="e.g. Sarah Johnson"/>
      {open&&(<div className="autofill-dropdown">{results.map(b=>(<div key={b.id} className="autofill-item" onClick={()=>{onSelect(b);setOpen(false);}}><span className="autofill-name">{b.name}</span><span className="autofill-detail">{b.phone}{b.email?` · ${b.email}`:''}</span></div>))}</div>)}
    </div>
  );
}

/* ── TEMPLATE FIELD ── */
export function TemplateField({label,value,onChange,vars,multiline=true}){
  const insert=v=>onChange(value+`{${v}}`);
  return(
    <div className="template-field">
      <div className="sec-label">{label}</div>
      {multiline?<textarea className="template-textarea" value={value} onChange={e=>onChange(e.target.value)}/>:<input value={value} onChange={e=>onChange(e.target.value)} style={{padding:'9px 11px',border:'1px solid var(--border2)',borderRadius:'var(--radius-sm)',background:'var(--surface)',outline:'none',fontSize:13,fontFamily:"'SF Mono',monospace"}}/>}
      <div className="template-vars">{vars.map(v=><span key={v} className="template-var" onClick={()=>insert(v)}>{`{${v}}`}</span>)}</div>
    </div>
  );
}
