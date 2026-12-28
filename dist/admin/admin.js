const $=s=>document.querySelector(s);const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let submissions=[],news=[];const fmt=d=>d?new Date(d).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'—';
async function api(url,options={}){const r=await fetch(url,{credentials:'same-origin',headers:{'Content-Type':'application/json',...(options.headers||{})},...options});const j=await r.json().catch(()=>({ok:false,message:'Unexpected server response.'}));if(!r.ok)throw new Error(j.message||'Request failed.');return j;}
function showDashboard(admin){$('#login-view').hidden=true;$('#dashboard-view').hidden=false;$('#admin-name').textContent=admin.name||admin.email;loadOverview();loadSubmissions();}
function showLogin(message=''){ $('#dashboard-view').hidden=true;$('#login-view').hidden=false;$('#login-message').textContent=message; }
$('#login-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const f=new FormData(form);const msg=$('#login-message');msg.textContent='Signing in…';try{const j=await api('/api/admin/login',{method:'POST',body:JSON.stringify({email:f.get('email'),password:f.get('password')})});form.reset();showDashboard(j.admin);}catch(err){msg.textContent=err.message;}});
const loginForm=$('#login-form'),forgotForm=$('#forgot-password-form'),resetForm=$('#reset-password-form');
function showAuthForm(form){for(const item of [loginForm,forgotForm,resetForm])item.hidden=item!==form;}
$('#show-forgot-password').onclick=()=>{forgotForm.elements.email.value=loginForm.elements.email.value;$('#forgot-password-message').textContent='';showAuthForm(forgotForm);};
$('#back-to-login').onclick=$('#reset-back-to-login').onclick=()=>{showAuthForm(loginForm);};
forgotForm.addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const email=new FormData(form).get('email');
  const message=$('#forgot-password-message');
  message.textContent='Requesting reset link…';
  try{
    const result=await api('/api/admin/password/forgot',{method:'POST',body:JSON.stringify({email})});
    message.textContent=result.message;
  }catch(error){message.textContent=error.message;}
});
function suggestStrongPassword(){
  const groups=['ABCDEFGHJKLMNPQRSTUVWXYZ','abcdefghijkmnopqrstuvwxyz','23456789','!@#$%^&*()-_=+'];
  const pick=chars=>chars[crypto.getRandomValues(new Uint32Array(1))[0]%chars.length];
  const chars=groups.map(pick);
  const all=groups.join('');
  while(chars.length<20)chars.push(pick(all));
  for(let i=chars.length-1;i>0;i--){
    const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);
    [chars[i],chars[j]]=[chars[j],chars[i]];
  }
  const password=chars.join('');
  resetForm.elements.password.value=password;
  resetForm.elements.confirmPassword.value=password;
  $('#reset-password-message').textContent='Suggested password added to both fields. Save it somewhere secure before continuing.';
}
$('#suggest-password').onclick=suggestStrongPassword;
resetForm.addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const password=form.elements.password.value;
  const message=$('#reset-password-message');
  if(password!==form.elements.confirmPassword.value){message.textContent='The passwords do not match.';return;}
  message.textContent='Updating password…';
  try{
    const result=await api('/api/admin/password/reset',{method:'POST',body:JSON.stringify({token:new URLSearchParams(location.search).get('reset'),password})});
    form.reset();
    history.replaceState(null,'',location.pathname);
    loginForm.reset();
    showAuthForm(loginForm);
    $('#login-message').textContent=result.message;
  }catch(error){message.textContent=error.message;}
});
const resetToken=new URLSearchParams(location.search).get('reset');
if(resetToken){showAuthForm(resetForm);}else{showAuthForm(loginForm);}
$('#logout').onclick=async()=>{try{await api('/api/admin/logout',{method:'POST',body:'{}'});}finally{showLogin('You have signed out.');}};
async function loadOverview(){try{const j=await api('/api/admin/overview');$('#total-count').textContent=j.totals.total||0;$('#new-count').textContent=j.totals.new_count||0;$('#progress-count').textContent=j.totals.in_progress||0;$('#resolved-count').textContent=j.totals.resolved||0;}catch(e){if(e.message.includes('sign in'))showLogin(e.message);}}
async function loadSubmissions(){const params=new URLSearchParams();if($('#search').value)params.set('q',$('#search').value);if($('#filter-type').value)params.set('type',$('#filter-type').value);if($('#filter-status').value)params.set('status',$('#filter-status').value);try{const j=await api('/api/admin/submissions?'+params);submissions=j.submissions;renderSubmissions();}catch(e){$('#submission-rows').innerHTML=`<tr><td colspan="6">${esc(e.message)}</td></tr>`;}}
function renderSubmissions(){const rows=$('#submission-rows');$('#submission-count').textContent=`Showing ${submissions.length} submission(s), maximum 300.`;if(!submissions.length){rows.innerHTML='<tr><td colspan="6">No submissions found.</td></tr>';return;}rows.innerHTML=submissions.map(s=>`<tr><td><span class="ref">${esc(s.reference_code)}</span></td><td>${esc(s.type)}</td><td>${esc(s.is_anonymous?'Anonymous':(s.name||s.email||'—'))}</td><td>${fmt(s.created_at)}</td><td><span class="badge ${esc(s.status)}">${esc(s.status.replace('_',' '))}</span></td><td><button class="text-button" data-view="${s.id}">View</button></td></tr>`).join('');rows.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>viewSubmission(Number(b.dataset.view)));}
async function viewSubmission(id){const s=submissions.find(x=>x.id===id);if(!s)return;$('#detail-content').innerHTML=`<div class="detail-grid">${[['Reference',s.reference_code],['Type',s.type],['Name',s.is_anonymous?'Anonymous':s.name],['Email',s.email],['Phone',s.phone],['Organisation',s.organisation],['Category',s.kind],['Area',s.about_area],['Subject',s.subject],['Received',fmt(s.created_at)]].map(([k,v])=>`<div class="detail-field"><small>${esc(k)}</small>${esc(v||'—')}</div>`).join('')}</div><div class="detail-field" style="margin-top:12px"><small>Message / interest</small><div class="detail-message">${esc(s.message||s.interest||'—')}</div></div><label>Administrator notes<textarea id="admin-notes" rows="3">${esc(s.admin_notes||'')}</textarea></label><div class="modal-actions"><select id="detail-status"><option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option><option value="archived">Archived</option></select><button class="primary" id="save-status">Save changes</button><button class="outline" id="delete-submission">Delete</button><span id="detail-message" class="notice"></span></div>`;$('#detail-status').value=s.status;$('#detail-modal').hidden=false;$('#save-status').onclick=async()=>{try{await api(`/api/admin/submissions/${id}`,{method:'PATCH',body:JSON.stringify({status:$('#detail-status').value,admin_notes:$('#admin-notes').value})});$('#detail-message').textContent='Saved.';await loadSubmissions();await loadOverview();setTimeout(()=>$('#detail-modal').hidden=true,450);}catch(e){$('#detail-message').textContent=e.message;}};$('#delete-submission').onclick=async()=>{if(!confirm('Permanently delete this submission?'))return;try{await api(`/api/admin/submissions/${id}`,{method:'DELETE'});$('#detail-modal').hidden=true;await loadSubmissions();await loadOverview();}catch(e){$('#detail-message').textContent=e.message;}};}
$('#close-modal').onclick=()=>$('#detail-modal').hidden=true;$('#detail-modal').addEventListener('click',e=>{if(e.target.id==='detail-modal')$('#detail-modal').hidden=true;});$('#refresh-submissions').onclick=()=>{loadSubmissions();loadOverview();};let searchTimer;$('#search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(loadSubmissions,250);});$('#filter-type').onchange=loadSubmissions;$('#filter-status').onchange=loadSubmissions;
async function loadNewsletter(){try{const j=await api('/api/admin/newsletter');$('#newsletter-rows').innerHTML=j.subscribers.map(s=>`<tr><td>${esc(s.email)}</td><td>${esc(s.status)}</td><td>${fmt(s.subscribed_at)}</td></tr>`).join('')||'<tr><td colspan="3">No subscribers found.</td></tr>'}catch(e){$('#newsletter-rows').innerHTML=`<tr><td colspan="3">${esc(e.message)}</td></tr>`}}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));for(const name of ['submissions','news','newsletter','content','media'])$(`#${name}-panel`).hidden=b.dataset.tab!==name;if(b.dataset.tab==='news')loadNews();if(b.dataset.tab==='newsletter')loadNewsletter();if(b.dataset.tab==='content')window.loadContentEditor?.();if(b.dataset.tab==='media')window.loadMedia?.();});
async function loadNews(){try{const j=await api('/api/admin/content/news');news=j.content;renderNews();}catch(e){$('#news-list').textContent=e.message;}}
function renderNews(){$('#news-list').innerHTML=news.map((n,i)=>`<article class="news-item"><div><h3>${esc(n.title)}</h3><p>${esc(n.tag)} · ${esc(n.date)}${n.img?' · '+esc(n.img):''}</p></div><div><button class="text-button" data-edit="${i}">Edit</button><button class="text-button" data-delete-news="${i}">Delete</button></div></article>`).join('')||'<p class="muted">No stories found.</p>';$('#news-list').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editNews(Number(b.dataset.edit)));$('#news-list').querySelectorAll('[data-delete-news]').forEach(b=>b.onclick=async()=>{const i=Number(b.dataset.deleteNews);if(!confirm('Delete this news story?'))return;const next=news.filter((_,index)=>index!==i);try{await api('/api/admin/content/news',{method:'PUT',body:JSON.stringify({content:next,published:true})});news=next;renderNews();}catch(e){alert(e.message);}});}
function editNews(i=null){const f=$('#news-form');f.reset();f.elements.originalIndex.value=i===null?'':String(i);$('#editor-title').textContent=i===null?'Add a story':'Edit story';if(i!==null){const n=news[i];for(const k of ['title','tag','date','text','img'])f.elements[k].value=n[k]||'';}$('#news-editor').hidden=false;$('#news-editor').scrollIntoView({behavior:'smooth',block:'start'});}
$('#add-news').onclick=()=>editNews();$('#cancel-news').onclick=()=>{$('#news-editor').hidden=true;};$('#news-form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const item={title:f.get('title'),tag:f.get('tag'),date:f.get('date'),text:f.get('text'),img:f.get('img')};const index=f.get('originalIndex');if(index==='')news.unshift(item);else news[Number(index)]=item;try{await api('/api/admin/content/news',{method:'PUT',body:JSON.stringify({content:news,published:true})});$('#news-message').textContent='Story saved successfully.';renderNews();$('#news-editor').hidden=true;}catch(err){$('#news-message').textContent=err.message;}};
(async()=>{try{const j=await api('/api/admin/me');showDashboard(j.admin);}catch{showLogin();}})();
