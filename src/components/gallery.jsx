import React,{useState,useEffect,useRef,useCallback,createContext,useContext} from 'react';
import {DEFAULT_LOGO,DEFAULT_SETTINGS,daysLeft,dbIncrementGalleryViews,dbLoadBookingById,dbLoadSettings,photoSrc} from '../lib/core.jsx';
import {Lightbox} from './ui.jsx';

/* ── CLIENT GALLERY ── */
export function ClientGallery({galleryId}){
  const[gallery,setGallery]=useState(null);const[gs,setGs]=useState(null);const[expired,setExpired]=useState(false);const[loading,setLoading]=useState(true);const[picked,setPicked]=useState(new Set());const[lightboxIdx,setLightboxIdx]=useState(null);
  useEffect(()=>{
    async function load(){
      const[g,set]=await Promise.all([dbLoadBookingById(galleryId),dbLoadSettings()]);setGs(set);
      if(!g){setLoading(false);return;}
      if(new Date(g.expiry)<new Date()){setExpired(true);setLoading(false);return;}
      setGallery(g);setLoading(false);
      dbIncrementGalleryViews(galleryId);
    }
    load();
  },[galleryId]);
  function toggle(id){setPicked(p=>{const n=new Set(p);n.has(id)?n.delete(id):n.add(id);return n;});}
  function download(photos){photos.forEach((p,i)=>setTimeout(()=>{const a=document.createElement('a');const nm=p.name||`photo-${i+1}.jpg`;a.href=p.url?`${p.url}?download=${encodeURIComponent(nm)}`:photoSrc(p);a.download=nm;document.body.appendChild(a);a.click();document.body.removeChild(a);},i*130));}
  async function saveToPhotos(photos){try{const files=await Promise.all(photos.map(async(p,i)=>{const res=await fetch(photoSrc(p));const blob=await res.blob();return new File([blob],p.name||`photo-${i+1}.jpg`,{type:'image/jpeg'});}));await navigator.share({files,title:'Moments by RB'});}catch(e){if(e.name!=='AbortError')console.error(e);}}
  const s={...DEFAULT_SETTINGS,...gs};const brandLogo=s.headerLogo||s.logo||`data:image/png;base64,${DEFAULT_LOGO}`;
  if(loading) return <div className="spin"><div className="app-logo"><img src={`data:image/png;base64,${DEFAULT_LOGO}`} alt=""/></div><p className="text-muted">Loading gallery...</p></div>;
  if(expired) return(<div><div className="gallery-brand"><img src={brandLogo} className="gallery-brand__logo" alt=""/><p className="gallery-brand__name">{s.companyName}</p></div><div style={{textAlign:'center',padding:'4rem 1rem'}}><p style={{fontSize:44,marginBottom:12}}>⏱</p><p style={{fontWeight:700,fontSize:17,marginBottom:6}}>Link expired</p><p className="text-muted">Contact your photographer for a new link.</p></div></div>);
  if(!gallery) return(<div><div className="gallery-brand"><img src={brandLogo} className="gallery-brand__logo" alt=""/><p className="gallery-brand__name">{s.companyName}</p></div><div style={{textAlign:'center',padding:'4rem 1rem'}}><p style={{fontSize:44,marginBottom:12}}>🔍</p><p style={{fontWeight:700,fontSize:17,marginBottom:6}}>Gallery not found</p><p className="text-muted">This link may be invalid or removed.</p></div></div>);
  const exp=daysLeft(gallery.expiry);const hasPhotos=gallery.photos?.length>0;
  return(
    <div style={{maxWidth:700,margin:'0 auto'}}>
      <div className="gallery-brand"><img src={brandLogo} className="gallery-brand__logo" alt=""/><p className="gallery-brand__name">{s.companyName}</p>{s.tagline&&<p className="gallery-brand__tag">{s.tagline}</p>}</div>
      {s.galleryCreditEnabled&&s.galleryCredit&&<div className="gallery-credit">{s.galleryCredit}</div>}
      <div className="gallery-welcome">
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12}}>
          <div><p style={{fontWeight:700,fontSize:15}}>Hi {gallery.name.split(' ')[0]}!</p><p className="text-muted" style={{marginTop:3}}>Your photos are ready to download.</p></div>
          <div style={{textAlign:'right',flexShrink:0}}><p className="text-hint">Expires in</p><p style={{fontWeight:700,color:exp<=7?'var(--amber)':'var(--text)'}}>{exp} day{exp!==1?'s':''}</p></div>
        </div>
        {exp<=7&&<div className="alert alert--warn" style={{marginTop:10}}>Link expires in {exp} days.</div>}
      </div>
      <div style={{padding:'0 16px'}}>
        {!hasPhotos?(<div className="empty"><p style={{fontSize:32,marginBottom:8}}>⏳</p><p>Photos being prepared. Check back shortly.</p></div>):(
          <>
            <div className="dl-bar">
              <span style={{fontSize:13,flex:1}}>{picked.size>0?`${picked.size} selected`:`${gallery.photos.length} photos`}</span>
              <button className="btn btn-sm" onClick={()=>setPicked(new Set(gallery.photos.map(p=>p.id)))}>Select all</button>
              {picked.size>0&&<button className="btn btn-sm" onClick={()=>setPicked(new Set())}>Clear</button>}
              {picked.size>0?<button className="btn btn-primary btn-sm" onClick={()=>download(gallery.photos.filter(p=>picked.has(p.id)))}>Download {picked.size}</button>:<button className="btn btn-sm" onClick={()=>download(gallery.photos)}>Download all</button>}
              {'share' in navigator&&<button className="btn btn-sm" onClick={()=>saveToPhotos(picked.size>0?gallery.photos.filter(p=>picked.has(p.id)):gallery.photos)}>Save to Photos</button>}
            </div>
            <div className="gallery-grid">
              {gallery.photos.map((p,i)=>(<div key={p.id} className={`gallery-item${picked.has(p.id)?' gallery-item--picked':''}`} onClick={()=>{toggle(p.id);setLightboxIdx(i);}}>
                <img src={photoSrc(p)} alt=""/>
                {picked.has(p.id)&&<div className="gallery-item__check">✓</div>}
              </div>))}
            </div>
            <p className="text-hint" style={{textAlign:'center',marginTop:10}}>Tap to select · Downloads save to your device</p>
          </>
        )}
        <div className="gallery-footer"><p>{s.footerNote}</p></div>
      </div>
      {lightboxIdx!==null&&hasPhotos&&<Lightbox photos={gallery.photos} initialIdx={lightboxIdx} onClose={()=>setLightboxIdx(null)}/>}
    </div>
  );
}

