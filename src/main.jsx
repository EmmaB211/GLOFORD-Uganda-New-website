import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Link, Routes, Route, useParams, useLocation, Navigate } from 'react-router-dom';
import '../public/css/style.css';

const base = import.meta.env.BASE_URL;
const asset = path => path ? (/^https?:\/\//i.test(path)?path:`${base}${path.startsWith('/')?path.slice(1):path}`) : '';
async function readJson(path) { const r=await fetch(asset(`data/${path}`)); if(!r.ok) throw new Error('Static JSON unavailable'); return r.json(); }
async function loadContent(){const out={};for(const type of ['site','pages','programmes','news','staff','partners','reports']){try{const r=await fetch(`/api/content/${type}`);if(r.ok){out[type]=(await r.json()).content;continue}}catch{};out[type]=await readJson(`${type}.json`)}return out}

function Layout({data,children}){
  const [open,setOpen]=useState(false);
  const [openDropdown,setOpenDropdown]=useState('');
  const navRef=React.useRef(null);
  const loc=useLocation();
  const about=data.pages?.about||{};
  const programmes=data.programmes?.length?data.programmes:Array.from({length:6},(_,index)=>({n:index+1,title:''}));
  useEffect(()=>{
    setOpen(false);
    setOpenDropdown('');
    if(loc.hash){
      document.getElementById(decodeURIComponent(loc.hash.slice(1)))?.scrollIntoView();
    }else{
      window.scrollTo(0,0);
    }
  },[loc.pathname,loc.hash]);
  useEffect(()=>{
    if(!open&&!openDropdown)return undefined;
    const closeOnOutsideTap=event=>{
      if(!navRef.current?.contains(event.target)){
        setOpen(false);
        setOpenDropdown('');
      }
    };
    const closeOnEscape=event=>{
      if(event.key==='Escape'){
        setOpen(false);
        setOpenDropdown('');
      }
    };
    document.addEventListener('pointerdown',closeOnOutsideTap);
    document.addEventListener('keydown',closeOnEscape);
    return ()=>{
      document.removeEventListener('pointerdown',closeOnOutsideTap);
      document.removeEventListener('keydown',closeOnEscape);
    };
  },[open,openDropdown]);
  const s=data.site||{};
  const whatsapp=s.whatsapp||String(s.phone||'').replace(/\D/g,'');
  const pages=[
    {path:'/',label:'Home'},
    {path:'/about',label:'About',children:[
      {path:'/about#who',label:about.whoTitle||'Who we are'},
      {path:'/about#vision',label:about.visionTitle||'Our vision'},
      {path:'/about#mission',label:about.missionTitle||'Our mission'},
      ...(about.mandateText?[{path:'/about#mandate',label:about.mandateTitle||'Our core mandate'}]:[]),
      ...(about.values?.length?[{path:'/about#values',label:about.valuesTitle||'Our core values'}]:[]),
      ...(about.creedText?[{path:'/about#foundation',label:about.creedTitle||'Our Christian foundation'}]:[])
    ]},
    {path:'/programmes',label:'Programmes',children:programmes.map(programme=>({path:`/cospa/${programme.n}`,label:`CoSPA ${programme.n}${programme.title?`: ${programme.title}`:''}`}))},
    {path:'/team',label:'Team'},
    {path:'/partners',label:'Partners'},
    {path:'/news',label:'News'},
    {path:'/reports',label:'Reports'},
    {path:'/get-involved',label:'Get involved',children:[
      {path:'/get-involved#donate',label:'Donate'},
      {path:'/get-involved#volunteer',label:'Volunteer'},
      {path:'/get-involved#partner',label:'Partner with us'}
    ]},
    {path:'/contact',label:'Contact',children:[{path:'/suggestions',label:'Suggestion box'}]}
  ];
  const closeMenus=()=>{setOpen(false);setOpenDropdown('')};
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <div className="top"><div className="wrap">
      <div className="top-contact"><a href={`tel:${s.phone||''}`}>{s.phone}</a><a href={`mailto:${s.email||''}`}>{s.email}</a></div>
      <div className="soc" aria-label="GLOFORD social media">{(s.social||[]).map(([name,url])=><a key={name} href={url} target="_blank" rel="noopener noreferrer" aria-label={`GLOFORD on ${name}`}>{name}</a>)}</div>
    </div></div>
    <header className="main"><div className="wrap">
      <Link className="brand" to="/"><img src={asset('img/logo.png')} alt="GLOFORD logo"/><span>GLOFORD Uganda</span></Link>
      <button className="burger" aria-label="Menu" aria-expanded={open} onClick={()=>setOpen(!open)}>☰</button>
      <nav ref={navRef} className={open?'open':''} aria-label="Main navigation"><ul>
        {pages.map(({path,label,children})=><li key={path} className={children?'has-dropdown':undefined}>
          <div className="nav-entry">
            <NavLink to={path} end={path==='/'} onClick={closeMenus} className={({isActive})=>isActive||(path==='/programmes'&&loc.pathname.startsWith('/cospa/'))||(path==='/contact'&&loc.pathname==='/suggestions')?'on':''}>{label}</NavLink>
            {children&&<button className="nav-dropdown-toggle" type="button" aria-label={`${openDropdown===path?'Hide':'Show'} ${label} submenu`} aria-expanded={openDropdown===path} aria-controls={`submenu-${label.toLowerCase().replace(/\s+/g,'-')}`} onClick={()=>setOpenDropdown(openDropdown===path?'':path)}>⌄</button>}
          </div>
          {children&&<ul id={`submenu-${label.toLowerCase().replace(/\s+/g,'-')}`} className={`dropdown-menu${openDropdown===path?' is-open':''}`}>
            {children.map(child=><li key={child.path}><Link to={child.path} onClick={closeMenus}>{child.label}</Link></li>)}
          </ul>}
        </li>)}
        <li><Link className="btn" to="/get-involved#donate" onClick={closeMenus}>Donate</Link></li>
      </ul></nav>
    </div></header>
    <div className="ribbon"/><main id="main">{children}</main>
    <footer><div className="ribbon"/><div className="wrap">
      <div><h3>{s.name||'GLOFORD Uganda'}</h3><p>{s.tagline}</p></div>
      <div><h3>Explore</h3>{pages.map(({path,label})=><Link key={path} to={path}>{label}</Link>)}<Link to="/suggestions">Suggestion box</Link><Link to="/privacy">Privacy</Link></div>
      <div><h3>Contact</h3><p>{s.address}</p><a href={`mailto:${s.email||''}`}>{s.email}</a></div>
      <div><h3>Stay informed</h3><SubscriptionForm/></div>
    </div><div className="copy">© {new Date().getFullYear()} GLOFORD Uganda. All rights reserved.</div></footer>
    <Link className="sugg" to="/suggestions" aria-label="Open suggestion box">💡 Suggestion box</Link>
    <a className="wa" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" aria-label="Contact GLOFORD on WhatsApp">WhatsApp us</a>
  </>;
}

function PageHead({title,subtitle}){return <section className="pagehead"><div className="wrap"><h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div></section>}
function PreviewBanner({preview}){return preview?<div className="preview-banner">Static preview: content is read from checked-in JSON. API-only forms and admin features are unavailable.</div>:null}
function CoSPACards({programmes}){return <div className="grid g3">{programmes.map(p=><div className="cospa" key={p.n}><div className="hd" style={{background:p.color,color:p.ink}}><i>{p.icon}</i><span>CoSPA {p.n}: {p.title}</span></div><div className="bd"><p>{p.text}</p><Link className="more" to={`/cospa/${p.n}`}>See what we do</Link></div></div>)}</div>}
function NewsGrid({items}){return <div className="news">{items.map((n,i)=><article key={i}>{n.img&&<img src={asset(n.img)} alt=""/>}<div className="t"><span className="pill">{n.tag}</span><h3 style={{marginTop:10}}>{n.title}</h3><p>{n.text}</p><small>{new Date(`${n.date}T00:00:00`).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}</small></div></article>)}</div>}
function LeaderMessages({title,messages=[]}){if(!messages.length)return null;return <section className="sec dark"><div className="wrap"><h2>{title||'Messages from our leaders'}</h2><div className="grid g2 leader-messages">{messages.map(message=><article className="leader-message" key={message.role}>{message.photo?<img className="leader-avatar" src={asset(message.photo)} alt={`${message.name}, ${message.role}`}/>:<div className="leader-avatar" aria-hidden="true">{message.name.split(' ').filter(part=>/^[A-Z]/.test(part)).slice(0,2).map(part=>part[0]).join('')}</div>}<div><h3>Message from {message.role}, {message.name}</h3><p className="leader-intro">{message.intro}</p><details><summary>Read the full message</summary><div className="leader-full-message">{message.greeting&&<p><strong>{message.greeting}</strong></p>}{message.message.split(/\n{2,}/).map((paragraph,index)=><p key={index}>{paragraph}</p>)}</div></details></div></article>)}</div></div></section>}
function CountUp({value,group=true}) {
  const ref=React.useRef(null);
  const [count,setCount]=useState(0);
  useEffect(()=>{
    const node=ref.current;
    if(!node)return undefined;
    const target=Number(value);
    if(!Number.isFinite(target)){setCount(value);return undefined}
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setCount(target);return undefined}
    let frame;
    let observer;
    const start=()=>{
      const started=performance.now();
      const duration=1400;
      const tick=now=>{
        const progress=Math.min(1,(now-started)/duration);
        setCount(Math.round(target*(1-Math.pow(1-progress,3))));
        if(progress<1)frame=requestAnimationFrame(tick);
      };
      frame=requestAnimationFrame(tick);
      observer?.disconnect();
    };
    if('IntersectionObserver' in window){
      observer=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.isIntersecting))start();
      },{threshold:0.35});
      observer.observe(node);
    }else start();
    return ()=>{observer?.disconnect();if(frame)cancelAnimationFrame(frame)};
  },[value]);
  return <b ref={ref}>{typeof count==='number'?(group?count.toLocaleString('en-US'):count):count}</b>;
}

const defaultHeroSlides=[
  {src:'img/onyut-session.jpg',alt:'Pupils taking part in a school health session'},
  {src:'img/team-coaches.jpg',alt:'Young footballers with their coaches'},
  {src:'img/barowo-discussion.jpg',alt:'Pupils taking part in a group discussion'},
  {src:'img/football-match.jpg',alt:'Children playing a football match'},
  {src:'img/tournament.jpg',alt:'Community members gathered at a youth tournament'}
];
function HeroSlider({slides:configuredSlides}){
  const slides=(Array.isArray(configuredSlides)&&configuredSlides.length?configuredSlides:defaultHeroSlides)
    .filter(slide=>slide&&typeof slide.src==='string').slice(0,6);
  const [index,setIndex]=useState(0);
  const [leaving,setLeaving]=useState(null);
  const [paused,setPaused]=useState(false);
  const timer=React.useRef(null);
  const showSlide=next=>{
    if(slides.length<2)return;
    setLeaving(index);
    setIndex((next+slides.length)%slides.length);
    window.clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>setLeaving(null),850);
  };
  useEffect(()=>{
    if(paused||slides.length<2)return undefined;
    const interval=window.setInterval(()=>showSlide(index+1),6000);
    return ()=>window.clearInterval(interval);
  },[index,paused,slides.length]);
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  if(!slides.length)return <div className="arch"/>;
  return <div className="hero-carousel" role="region" aria-roledescription="carousel" aria-label="GLOFORD in the community" onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setPaused(false)}}>
    <div className="arch" aria-live="polite">
      {leaving!==null&&leaving!==index&&<img key={`out-${leaving}`} className="hero-slide hero-slide-out" src={asset(slides[leaving].src)} alt="" aria-hidden="true"/>}
      <img key={index} className="hero-slide hero-slide-in" src={asset(slides[index].src)} alt={slides[index].alt||'GLOFORD community programme'} />
    </div>
    {slides.length>1&&<div className="hero-controls">
      <button type="button" className="hero-arrow" aria-label="Previous photo" onClick={()=>showSlide(index-1)}>‹</button>
      <div className="hero-dots" role="group" aria-label="Choose a photo">{slides.map((slide,i)=><button type="button" key={`${slide.src}-${i}`} className={`hero-dot${i===index?' active':''}`} aria-label={`Show photo ${i+1} of ${slides.length}`} aria-current={i===index?'true':undefined} onClick={()=>showSlide(i)} />)}</div>
      <button type="button" className="hero-arrow" aria-label="Next photo" onClick={()=>showSlide(index+1)}>›</button>
    </div>}
  </div>;
}

async function submitForm(type,form,setStatus){const fd=new FormData(form);fd.append('type',type);try{const r=await fetch('/api/submissions',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:new URLSearchParams(fd)});const j=await r.json();setStatus({ok:j.ok,text:j.message||j.error||'Unexpected response.'});if(j.ok)form.reset()}catch{setStatus({ok:false,text:'The API is unavailable. This submission was not saved.'})}}
function FormMessage({status}){return status?<div className={`msg ${status.ok?'ok':'bad'}`}>{status.text}</div>:null}
function SubscriptionForm(){const [status,setStatus]=useState(null);return <form onSubmit={e=>{e.preventDefault();submitForm('newsletter',e.currentTarget,setStatus)}}><input className="hp" name="website" tabIndex="-1"/><input type="email" name="email" required placeholder="Your email" aria-label="Email"/><button className="btn" type="submit">Subscribe</button><FormMessage status={status}/></form>}

function Home({data,preview}){const copy=data.pages?.home||{};const news=[...(data.news||[])].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);return <><PreviewBanner preview={preview}/><section className="hero"><div className="wrap"><div><h1>{copy.title||'Raising the next generation of leaders'}</h1><p>{copy.intro||'GLOFORD Uganda works with young people and communities in Lira and across Northern Uganda.'}</p><div className="cta"><Link className="btn" to="/get-involved#donate">Donate</Link><Link className="btn alt" to="/programmes">Explore our programmes</Link></div></div><HeroSlider slides={data.site?.heroSlides}/></div></section><div className="wrap"><div className="stats"><div><CountUp value={2010} group={false}/><span>Serving communities since</span></div><div><CountUp value={6}/><span>Core programme areas</span></div><div><CountUp value={400000}/><span>People to empower by 2028</span></div><div><CountUp value={11}/><span>Schools in Kick for Life</span></div></div></div>{copy.welcomeText&&<section className="sec"><div className="wrap welcome-copy"><div><p className="script">Our purpose</p><h2>{copy.welcomeTitle}</h2><p className="lead">{copy.welcomeText}</p></div>{copy.missionStatement&&<blockquote><strong>Our mission</strong><p>{copy.missionStatement}</p></blockquote>}</div></section>}<LeaderMessages title={copy.leaderMessagesTitle} messages={copy.leaderMessages}/><section className="sec"><div className="wrap"><h2>{copy.programmesTitle||'Six programme areas, one purpose'}</h2><CoSPACards programmes={data.programmes||[]}/></div></section><section className="sec soft"><div className="wrap split"><div><h2>{copy.spotlightTitle||'Education that reaches the whole child'}</h2><p>{copy.spotlightText||'Children learn about hygiene and menstrual health and build teamwork and confidence through sport.'}</p><Link className="btn out" to="/cospa/2">See CoSPA 2 in detail</Link></div><img src={asset('img/team-coaches.jpg')} alt="Young footballers and coaches"/></div></section><section className="sec"><div className="wrap"><h2>{copy.newsTitle||'Latest news'}</h2><NewsGrid items={news}/><p style={{marginTop:24}}><Link className="btn out" to="/news">All news</Link></p></div></section></>}
function About({data,preview}){
  const c=data.pages?.about||{};
  return <>
    <PreviewBanner preview={preview}/>
    <PageHead title={c.title||'About GLOFORD Uganda'} subtitle={c.subtitle||'Vision, values and the people behind our work.'}/>
    <section className="sec" id="who"><div className="wrap split">
      <div><h2>{c.whoTitle||'Who we are'}</h2><p className="lead">{c.whoText||'GLOFORD Uganda is a not-for-profit, community-based organisation serving the Lango and Northern regions since 2010.'}</p></div>
      <img src={asset(c.image||'img/tournament.jpg')} alt={c.imageAlt||'Community tournament'}/>
    </div></section>
    <section className="sec soft"><div className="wrap grid g2">
      <div className="card" id="vision"><h3>{c.visionTitle||'Our vision'}</h3><p>{c.visionText||'A community where young people realize their full potential.'}</p></div>
      <div className="card" id="mission"><h3>{c.missionTitle||'Our mission'}</h3><p>{c.missionText||'Inspire and educate young people through leadership, talent development, entrepreneurship, farming and health.'}</p></div>
    </div></section>
    {c.mandateText&&<section className="sec" id="mandate"><div className="wrap"><h2>{c.mandateTitle||'Our core mandate'}</h2><p className="lead">{c.mandateText}</p></div></section>}
    {Array.isArray(c.values)&&c.values.length>0&&<section className="sec soft" id="values"><div className="wrap"><h2>{c.valuesTitle||'Our core values'}</h2><div className="grid g3">{c.values.map(value=><article className="card" key={value.title}><h3>{value.title}</h3><p>{value.text}</p></article>)}</div></div></section>}
    {c.creedText&&<section className="sec" id="foundation"><div className="wrap creed-copy"><h2>{c.creedTitle||'Our Christian foundation'}</h2><p className="lead">{c.creedText}</p></div></section>}
    <section className="sec soft"><div className="wrap leader-note"><p className="script">A message from our leadership</p><h2>{c.leaderName||'Dr. Morris Chris Ongom'}</h2><p>{c.leaderRole||'Chief Executive Officer'}, GLOFORD Uganda</p><Link className="btn out" to="/get-involved">Join our work</Link></div></section>
  </>;
}
function Programmes({data,preview}){const c=data.pages?.programmes||{};const images=c.images||[{src:'img/barowo-discussion.jpg',alt:'Pupil discussion'},{src:'img/football-match.jpg',alt:'Football match'}];return <><PreviewBanner preview={preview}/><PageHead title={c.title||'Our programmes'} subtitle={c.subtitle||'Six programme areas that work together for resilient communities.'}/><section className="sec"><div className="wrap"><CoSPACards programmes={data.programmes||[]}/></div></section><section className="sec soft" id="cospa2"><div className="wrap"><h2>{c.cospa2Title||'CoSPA 2: Education, Talent Development and Child Safeguarding'}</h2><p className="lead">{c.cospa2Text||'We expand equitable learning opportunities and promote safe, inclusive environments.'}</p><div className="grid g2" style={{marginTop:28}}>{images.slice(0,2).map((image,i)=><img key={i} src={asset(image.src)} alt={image.alt||''}/>)}</div></div></section></>}
function CoSPADetail({data}){const {n}=useParams();const num=Number(n);const programme=(data.programmes||[]).find(item=>Number(item.n)===num);if(num<1||num>6||!programme)return <PageHead title="Programme not found"/>;return <><PageHead title={`CoSPA ${num}: ${programme.title}`} subtitle="Core Strategic Programme Area"/><section className="sec"><div className="wrap"><p className="lead">{programme.text}</p>{num===2?<div className="grid g3"><div className="card"><h3>School WASH</h3><p>SWaSSH4A Phase II in Lira and Kole: 19 reports and 2,467 pupil participations.</p></div><div className="card"><h3>Kick for Life</h3><p>Sport development for 11 schools in Lira City and Lira District.</p></div><div className="card"><h3>Safeguarding</h3><p>Trained coaches, first aid preparedness and accessible feedback channels.</p></div></div>:<div className="card"><p>Programme details are available from GLOFORD's strategic plan and programme team.</p></div>}</div></section></>}
function TeamPhoto({photo,name}){const [missing,setMissing]=useState(false);return missing?<div className="team-photo-placeholder" role="img" aria-label={`${name} photo unavailable`}><span aria-hidden="true">📷</span><small>Photo coming soon</small></div>:<img className="team-photo" src={asset(photo)} alt={name} onError={()=>setMissing(true)}/>;}
function Team({data,preview}){const c=data.pages?.team||{};return <><PreviewBanner preview={preview}/><PageHead title={c.title||'Our team'} subtitle={c.subtitle||'The people who make GLOFORD work.'}/><section className="sec"><div className="wrap">{(data.staff||[]).map(g=><section key={g.group}><h2>{g.group}</h2><div className="grid g3">{g.people.map((p,index)=><div className="card" key={`${p.name}-${index}`}><TeamPhoto photo={p.photo} name={p.name}/><h3>{p.name}</h3><span className="pill">{p.role}</span><p>{p.bio}</p>{Array.isArray(p.socialLinks)&&p.socialLinks.length>0&&<div className="team-socials" aria-label={`${p.name} social media`}>{p.socialLinks.filter(link=>link.url).map((link,index)=><a key={`${link.platform}-${index}`} href={link.url} target="_blank" rel="noopener noreferrer">{link.platform}</a>)}</div>}</div>)}</div></section>)}</div></section></>}
function Partners({data,preview}){const c=data.pages?.partners||{};return <><PreviewBanner preview={preview}/><PageHead title={c.title||'Our partners'} subtitle={c.subtitle||'Organisations and communities standing with GLOFORD.'}/><section className="sec"><div className="wrap">{(data.partners||[]).map(g=><section key={g.group}><h2>{g.group}</h2><div className="grid g3">{g.items.map(i=><div className="card" key={i.name}><h3>{i.name}</h3><p>{i.role}</p></div>)}</div></section>)}</div></section></>}
function News({data,preview}){const c=data.pages?.news||{};return <><PreviewBanner preview={preview}/><PageHead title={c.title||'News and updates'} subtitle={c.subtitle||'Stories and verified programme updates.'}/><section className="sec"><div className="wrap"><NewsGrid items={[...(data.news||[])].sort((a,b)=>b.date.localeCompare(a.date))}/></div></section></>}
function Reports({data,preview}){const reports=Array.isArray(data.reports)?data.reports:[];return <><PreviewBanner preview={preview}/><PageHead title="Reports" subtitle="Public programme reports and resources from GLOFORD Uganda."/><section className="sec"><div className="wrap">{reports.length?<div className="grid g2">{reports.map(report=><article className="card report-card" key={report.id}><h2>{report.title}</h2>{report.date&&<small>{new Date(`${report.date}T00:00:00`).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}</small>}{report.description&&<p>{report.description}</p>}<a className="btn" href={asset(report.file)} download>Download PDF</a></article>)}</div>:<p>No reports have been published yet.</p>}</div></section></>}
function Contact({data}){const [status,setStatus]=useState(null);const c=data.pages?.contact||{};const site=data.site||{};return <><PageHead title={c.title||'Contact us'} subtitle={c.subtitle||'We would love to hear from you.'}/><section className="sec"><div className="wrap"><div className="split"><div><h2>{c.sectionTitle||'Visit or write'}</h2><h3>Global Forum for Development - GLOFORD</h3><p>{site.address}</p><p>Coordinates: 2.2578029, 32.8944172</p><p><a className="btn out" href="https://maps.app.goo.gl/GmTfDN3aRKgxY69X8" target="_blank" rel="noopener noreferrer">📍 View our location on Google Maps</a></p><p><a href={`tel:${site.phone||''}`}>{site.phone}</a></p><p><a href={`mailto:${site.email||''}`}>{site.email}</a></p></div><form onSubmit={e=>{e.preventDefault();submitForm('contact',e.currentTarget,setStatus)}}><input className="hp" name="website" tabIndex="-1"/><label>Full name<input name="name" required/></label><label>Email<input name="email" type="email" required/></label><label>Subject<input name="subject"/></label><label>Message<textarea name="message" required/></label><button className="btn" type="submit">Send message</button><FormMessage status={status}/></form></div><div className="contact-map"><iframe title="Global Forum for Development - GLOFORD map location" src="https://maps.google.com/maps?q=2.2578029%2C32.8944172&z=17&output=embed" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen></iframe></div></div></section></>}
function GetInvolved({data,preview}){const [status,setStatus]=useState(null);const methods=data.site?.donate?.methods||[];const c=data.pages?.getInvolved||{};return <><PreviewBanner preview={preview}/><PageHead title={c.title||'Get involved'} subtitle={c.subtitle||'Give, volunteer or partner with us.'}/><section className="sec" id="donate"><div className="wrap"><h2>{c.donateTitle||'Donate'}</h2><div className="grid g3">{methods.map(m=><div className="card" key={m[0]}><h3>{m[0]}</h3><p>{m[1]}</p></div>)}</div></div></section><section className="sec soft" id="volunteer"><div className="wrap split"><div><h2>{c.volunteerTitle||'Volunteer'}</h2><p>{c.volunteerText||'Share your skills with schools and community projects.'}</p></div><form onSubmit={e=>{e.preventDefault();submitForm('volunteer',e.currentTarget,setStatus)}}><input className="hp" name="website" tabIndex="-1"/><label>Full name<input name="name" required/></label><label>Email<input name="email" type="email" required/></label><label>Phone<input name="phone"/></label><label>How would you like to help?<textarea name="message"/></label><button className="btn" type="submit">Send interest</button><FormMessage status={status}/></form></div></section><section className="sec" id="partner"><div className="wrap split"><div><h2>{c.partnerTitle||'Partner with us'}</h2><p>{c.partnerText||'Tell us about your organisation and interests.'}</p></div><form onSubmit={e=>{e.preventDefault();submitForm('partner',e.currentTarget,setStatus)}}><input className="hp" name="website" tabIndex="-1"/><label>Contact name<input name="name" required/></label><label>Organisation<input name="organisation"/></label><label>Email<input name="email" type="email" required/></label><label>Areas of interest<textarea name="message"/></label><button className="btn" type="submit">Start a conversation</button><FormMessage status={status}/></form></div></section></>}
function Suggestions({data}){const [anonymous,setAnonymous]=useState(true);const [status,setStatus]=useState(null);const c=data.pages?.suggestions||{};return <><PageHead title={c.title||'Suggestion box'} subtitle={c.subtitle||'Your voice shapes our work.'}/><section className="sec"><div className="wrap"><div className="split"><div><h2>{c.sectionTitle||'Tell us what we should hear'}</h2><p>{c.intro||'You can stay anonymous. Every message is read by the team.'}</p>{Array.isArray(c.steps)&&<div className="suggestion-steps">{c.steps.map((step,index)=><article key={step.title}><span>{index+1}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></article>)}</div>}<p className="urgent">{c.urgent||'If a child is in danger, contact emergency services or Sauti 116 immediately.'}</p></div><form onSubmit={e=>{e.preventDefault();submitForm('suggestion',e.currentTarget,setStatus)}}><input className="hp" name="website" tabIndex="-1"/><label>Category<select name="kind"><option>Suggestion or idea</option><option>Compliment</option><option>Complaint</option><option>Safeguarding or protection concern</option><option>Other</option></select></label><label>About area<select name="about"><option>General</option><option>CoSPA 1</option><option>CoSPA 2</option><option>CoSPA 3</option><option>CoSPA 4</option><option>CoSPA 5</option><option>CoSPA 6</option><option>This website</option></select></label><label>Message<textarea name="message" required/></label><label><input type="checkbox" name="anonymous" checked={anonymous} onChange={e=>setAnonymous(e.target.checked)}/> Send anonymously</label>{!anonymous&&<><label>Name<input name="name"/></label><label>Email<input name="email" type="email"/></label><label>Phone<input name="phone"/></label></>}<button className="btn" type="submit">Send to the suggestion box</button><FormMessage status={status}/></form></div></div></section></>}
function Privacy({data}){const c=data.pages?.privacy||{};return <><PageHead title={c.title||'Privacy notice'} subtitle={c.subtitle}/><section className="sec"><div className="wrap"><h2>{c.collectionTitle||'Information we collect'}</h2><p>{c.collectionText||'We collect form details needed to respond to enquiries and manage programmes. Anonymous suggestions are stored without identity fields.'}</p><h2>{c.rightsTitle||'Retention and rights'}</h2><p>{c.rightsText||'Contact GLOFORD to request correction or deletion of personal information.'}</p></div></section></>}
function NotFound(){return <><PageHead title="Page not found"/><section className="sec"><div className="wrap"><Link className="btn" to="/">Return home</Link></div></section></>}

function App(){const [data,setData]=useState({});const [preview,setPreview]=useState(false);useEffect(()=>{let live=false;fetch('/api/content/site').then(r=>{live=r.ok}).catch(()=>{}).finally(async()=>{const d=await loadContent();setData(d);setPreview(!live)})},[]);const props={data,preview};return <BrowserRouter basename={base}><Layout data={data}><Routes><Route path="/" element={<Home {...props}/>}/><Route path="/about" element={<About {...props}/>}/><Route path="/programmes" element={<Programmes {...props}/>}/><Route path="/cospa/:n" element={<CoSPADetail {...props}/>}/><Route path="/team" element={<Team {...props}/>}/><Route path="/partners" element={<Partners {...props}/>}/><Route path="/news" element={<News {...props}/>}/><Route path="/reports" element={<Reports {...props}/>}/><Route path="/get-involved" element={<GetInvolved {...props}/>}/><Route path="/contact" element={<Contact {...props}/>}/><Route path="/suggestions" element={<Suggestions {...props}/>}/><Route path="/privacy" element={<Privacy {...props}/>}/>{['index.html','about.html','programmes.html','team.html','partners.html','news.html','reports.html','get-involved.html','contact.html','suggestions.html','privacy.html'].map(p=>{const map={'index.html':'/','about.html':'/about','programmes.html':'/programmes','team.html':'/team','partners.html':'/partners','news.html':'/news','reports.html':'/reports','get-involved.html':'/get-involved','contact.html':'/contact','suggestions.html':'/suggestions','privacy.html':'/privacy'};return <Route key={p} path={`/${p}`} element={<LegacyRedirect to={map[p]}/>}/>})}<Route path="*" element={<NotFound/>}/></Routes></Layout></BrowserRouter>}
function LegacyRedirect({to}){return <Navigate replace to={to}/>}

createRoot(document.getElementById('root')).render(<App/>);
