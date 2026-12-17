(async()=>{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));
const get=u=>fetch(u).then(r=>r.json()).catch(()=>null);
const S=await get('data/site.json')||{},P=await get('data/programmes.json')||[],N=await get('data/news.json')||[],ST=await get('data/staff.json')||[],PT=await get('data/partners.json')||[];
const pages=[["index.html","Home"],["about.html","About us"],["programmes.html","Programmes"],["team.html","Team"],["partners.html","Partners"],["news.html","News"],["get-involved.html","Get involved"],["contact.html","Contact"]];
const cur=location.pathname.split('/').pop()||'index.html';
const soc=(S.social||[]).map(s=>`<a href="${s[1]}" target="_blank" rel="noopener">${s[0]}</a>`).join('');
$('#site-header').innerHTML=`<a class="skip" href="#main">Skip to content</a>
<div class="top"><div class="wrap"><div><a href="tel:${S.phone}">${S.phone}</a><a href="mailto:${S.email}">${S.email}</a></div><div class="soc">${soc}</div></div></div>
<header class="main"><div class="wrap"><a class="brand" href="index.html"><img src="img/logo.png" alt="GLOFORD logo"><span>GLOFORD Uganda</span></a>
<button class="burger" aria-label="Menu" aria-expanded="false">☰</button>
<nav aria-label="Main"><ul>${pages.map(p=>`<li><a href="${p[0]}" class="${p[0]==cur?'on':''}">${p[1]}</a></li>`).join('')}<li><a class="btn" href="get-involved.html#donate">Donate</a></li></ul></nav></div></header><div class="ribbon"></div>`;
$('#site-footer').innerHTML=`<div class="ribbon"></div><div class="wrap"><div><h3>${S.name}</h3><p>${S.tagline}.</p><div>${soc}</div></div>
<div><h3>Explore</h3>${pages.map(p=>`<a href="${p[0]}">${p[1]}</a>`).join('')}<a href="suggestions.html">Suggestion box</a></div>
<div><h3>Contact</h3><p>${S.address}</p><a href="tel:${S.phone}">${S.phone}</a><a href="mailto:${S.email}">${S.email}</a></div>
<div><h3>Stay informed</h3><p>Impact stories and updates, a few times a year.</p><form data-form="newsletter"><input class="hp" name="website" tabindex="-1" autocomplete="off"><input type="email" name="email" placeholder="Your email" aria-label="Email" required><button class="btn" type="submit">Subscribe</button><div class="msg"></div></form></div></div>
<div class="copy">© ${new Date().getFullYear()} ${S.full} (GLOFORD Uganda). All rights reserved.</div>
<a class="sugg" href="suggestions.html">💡 Suggestion box</a><a class="wa" href="https://wa.me/${S.whatsapp}" target="_blank" rel="noopener">WhatsApp us</a>`;
const nav=$('nav'),b=$('.burger');b.onclick=()=>{const o=nav.classList.toggle('open');b.setAttribute('aria-expanded',o)};
$$('nav a').forEach(a=>a.addEventListener('click',()=>nav.classList.remove('open')));
// programme cards
$$('[data-cospas]').forEach(el=>{el.innerHTML=P.map(p=>`<div class="cospa"><div class="hd" style="background:${p.color};color:${p.ink}"><i>${p.icon}</i><span>CoSPA ${p.n}: ${p.title}</span></div><div class="bd"><p>${p.text}</p>${p.link?`<a class="more" href="${p.link}">See what we do</a>`:''}</div></div>`).join('')});
// news
const fmt=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
$$('[data-news]').forEach(el=>{const n=+el.dataset.news||99;el.innerHTML=[...N].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,n).map(x=>`<article>${x.img?`<img src="${esc(x.img)}" alt="" loading="lazy">`:''}<div class="t"><span class="pill">${esc(x.tag)}</span><h3 style="margin-top:10px">${esc(x.title)}</h3><p>${esc(x.text)}</p><small>${fmt(x.date)}</small></div></article>`).join('')});
// donate
$$('[data-donate]').forEach(el=>{const d=S.donate||{};el.innerHTML=(d.methods||[]).map(m=>`<div class="card"><h3>${m[0]}</h3><p>${m[1]}</p></div>`).join('')});

// staff and partners
const ph=(f,c)=>`<img class="${c}" data-ph="${c}" data-file="${f}" src="${f}" alt="">`;
$$('[data-staff]').forEach(el=>{el.innerHTML=ST.map(g=>`<h2>${g.group}</h2><div class="grid g4 staff">${g.people.map(p=>`<div class="person">${ph(p.photo,'avatar').replace('alt=""',`alt="${p.name}"`)}<h3>${p.name}</h3><span class="pill">${p.role}</span><p>${p.bio||''}</p></div>`).join('')}</div>`).join('')});
$$('[data-partners]').forEach(el=>{el.innerHTML=PT.map(g=>`<h2>${g.group}</h2><div class="grid g3 partners">${g.items.map(i=>`<div class="partner"><img class="logo" data-ph="logo" data-name="${i.name}" data-file="${i.logo}" src="${i.logo}" alt="${i.name} logo"><h3>${i.name}</h3><p>${i.role}</p></div>`).join('')}</div>`).join('')});
$$('img[data-slot]').forEach(i=>{i.dataset.ph=i.dataset.slot||'slot';i.dataset.file=i.getAttribute('src')});
document.addEventListener('error',e=>{const i=e.target;if(!i.tagName||i.tagName!=='IMG'||!i.dataset.ph)return;const d=document.createElement('div');d.className='ph '+i.dataset.ph;d.innerHTML=i.dataset.ph=='logo'?`<b>${i.dataset.name}</b><small>Logo coming soon</small>`:'<span aria-hidden="true">📷</span><small>Photo coming soon</small>';i.replaceWith(d)},true);
document.addEventListener('change',e=>{if(e.target.name=='anonymous'){const c=$('.contact-fields');if(c)c.style.display=e.target.checked?'none':'grid'}});
// counters
const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;io.unobserve(e.target);const t=+e.target.dataset.count,s=performance.now();const f=n=>{const k=Math.min(1,(n-s)/1400);const v=Math.round(t*(1-Math.pow(1-k,3)));e.target.textContent=e.target.hasAttribute("data-plain")?v:v.toLocaleString();if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)}),{threshold:.6});
$$('[data-count]').forEach(e=>io.observe(e));
// forms
document.addEventListener('submit',async e=>{const f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();const m=$('.msg',f),btn=$('button[type=submit]',f);btn.disabled=true;
try{const fd=new FormData(f);fd.append('type',f.dataset.form);const r=await fetch('/api/submissions',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:new URLSearchParams(fd)});const j=await r.json();m.className='msg '+(j.ok?'ok':'bad');m.textContent=j.message;if(j.ok)f.reset()}catch(x){m.className='msg bad';m.textContent='We could not send that. Please email '+S.email+' instead.'}btn.disabled=false});
})();
