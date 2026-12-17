const $content=s=>document.querySelector(s);
const escapeContent=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let contentDraft=null;
let savedContent='';
let photoUploads=[];
let activeImagePath=null;
const pathKey=path=>JSON.stringify(path);
const labelFor=key=>String(key).replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/[_-]/g,' ').replace(/\b\w/g,char=>char.toUpperCase());
function getPath(object,path){return path.reduce((value,key)=>value?.[key],object)}
function setPath(object,path,value){let parent=object;for(const key of path.slice(0,-1))parent=parent[key];parent[path[path.length-1]]=value}
function newArrayValue(key,path,items){
  if(key==='staff')return {group:'',people:[]};
  if(key==='partners')return {group:'',items:[]};
  if(key==='social'||key==='donate'||key==='methods')return ['',''];
  if(key==='socialLinks')return {platform:'',url:''};
  if(key==='heroSlides'||key==='images')return {src:'',alt:''};
  if(key==='people')return {name:'',role:'',bio:'',photo:'',socialLinks:[]};
  if(key==='items')return {name:'',role:'',logo:''};
  if(key==='programmes'&&path.length===0)return {n:items.length+1,title:'',text:'',color:'#7B2A8C',ink:'#ffffff',icon:''};
  if(key==='news')return {title:'',tag:'',date:new Date().toISOString().slice(0,10),text:'',img:''};
  if(key==='images'||key==='heroSlides')return {src:'',alt:''};
  if(items.length&&items[0]&&typeof items[0]==='object')return Object.fromEntries(Object.keys(items[0]).map(field=>[field,Array.isArray(items[0][field])?[]:'']));
  return '';
}
function renderValue(value,key,path){
  const keyPath=pathKey(path),pairOwner=path.length>1&&typeof path[path.length-2]==='number'?path[path.length-3]:null;
  const pairLabels=pairOwner==='social'?['Platform','Profile URL']:pairOwner==='methods'?['Payment method','Payment details']:null;
  const label=pairLabels&&typeof path[path.length-1]==='number'?pairLabels[path[path.length-1]]||labelFor(key):labelFor(key);
  if(Array.isArray(value)){
    const items=value.map((item,index)=>`<div class="repeat-item"><div class="repeat-head"><strong>${escapeContent(label)} ${index+1}</strong><button class="text-button" type="button" data-remove-path="${escapeContent(pathKey([...path,index]))}">Remove</button></div>${renderValue(item,String(index),[...path,index])}</div>`).join('');
    return `<section class="repeat-group"><h3>${escapeContent(label)}</h3>${items}<button class="outline" type="button" data-add-path="${escapeContent(keyPath)}">+ Add ${escapeContent(label.replace(/s$/,''))}</button></section>`;
  }
  if(value&&typeof value==='object'){
    const fields=Object.entries(value).map(([field,child])=>renderValue(child,field,[...path,field])).join('');
    return `<fieldset class="content-object"><legend>${escapeContent(label)}</legend>${fields||'<p class="muted small">No editable fields.</p>'}</fieldset>`;
  }
  if(typeof value==='boolean')return `<label class="content-field check-field"><span>${escapeContent(label)}</span><input type="checkbox" data-path="${escapeContent(keyPath)}" ${value?'checked':''}></label>`;
  const stringValue=value??'';
  const isImage=/^(src|img|photo|image|logo|cover)$/i.test(key)||/(image|photo|logo)$/i.test(key);
  const isLong=/(text|bio|description|intro|summary|address|mission|vision|interest|tagline|message)/i.test(key);
  const type=/^(email)$/i.test(key)?'email':/^(url|website)$/i.test(key)||/(url|link)$/i.test(key)?'url':/^(date)$/i.test(key)?'date':/^(phone)$/i.test(key)?'tel':/(color)$/i.test(key)?'color':'text';
  const control=type==='color'?`<input type="color" data-path="${escapeContent(keyPath)}" value="${escapeContent(stringValue||'#7B2A8C')}">`:isLong?`<textarea rows="4" data-path="${escapeContent(keyPath)}">${escapeContent(stringValue)}</textarea>`:`<input type="${type}" data-path="${escapeContent(keyPath)}" value="${escapeContent(stringValue)}"${isImage?` placeholder="Paste a photo URL or enter an uploaded image path" inputmode="url"`:''}>`;
  return `<label class="content-field">${isImage?'Photo URL or path':escapeContent(label)}${control}${isImage?`<span class="image-upload"><input type="file" accept="image/*" data-upload-path="${escapeContent(keyPath)}"><small>Or choose a photo file (max 10 MB)</small></span>`:''}</label>`;
}
function renderContentForm(){
  const root=$content('#content-form');
  if(!contentDraft){root.innerHTML='<p class="muted">Content has not loaded.</p>';return}
  root.innerHTML=Array.isArray(contentDraft)
    ?contentDraft.map((item,index)=>`<details class="content-record" open><summary>${escapeContent(item.title||item.group||item.name||`Item ${index+1}`)}</summary>${renderValue(item,String(index),[index])}</details>`).join('')+`<button class="outline" type="button" data-add-path="${escapeContent(pathKey([]))}">+ Add item</button>`
    :renderValue(contentDraft,'',[]);
  root.querySelectorAll('[data-path]').forEach(input=>input.addEventListener('focus',()=>{activeImagePath=JSON.parse(input.dataset.path)}));
}
async function loadContentEditor(){
  const type=$content('#content-type').value;
  $content('#content-heading').textContent=`Edit ${$content('#content-type').selectedOptions[0].text}`;
  $content('#content-message').textContent='Loading saved content…';
  try{
    const response=await fetch(`/api/admin/content/${encodeURIComponent(type)}`,{credentials:'same-origin'});
    const result=await response.json();
    if(!response.ok)throw new Error(result.message||'Unable to load content.');
    contentDraft=result.content;
    if(type==='staff')for(const group of contentDraft)for(const person of group.people)if(!Array.isArray(person.socialLinks))person.socialLinks=[];
    savedContent=JSON.stringify(contentDraft);
    $content('#content-published').checked=result.published!==false;
    $content('#content-state').textContent=result.published===false?'Unpublished':'Published';
    $content('#content-state').className=`badge ${result.published===false?'archived':'resolved'}`;
    $content('#content-message').textContent='Saved content loaded.';
    renderContentForm();
  }catch(error){$content('#content-state').textContent='Unavailable';$content('#content-state').className='badge archived';$content('#content-message').textContent=error.message}
}
window.loadContentEditor=loadContentEditor;
$content('#content-type').addEventListener('change',loadContentEditor);
$content('#content-form').addEventListener('input',event=>{
  const input=event.target.closest('[data-path]');
  if(!input||!contentDraft)return;
  const path=JSON.parse(input.dataset.path);
  setPath(contentDraft,path,input.type==='checkbox'?input.checked:input.value);
  const current=JSON.stringify(contentDraft);
  if(current!==savedContent){$content('#content-state').textContent='Unsaved changes';$content('#content-state').className='badge new'}
});
$content('#content-form').addEventListener('click',event=>{
  const add=event.target.closest('[data-add-path]'),remove=event.target.closest('[data-remove-path]');
  if(add){const path=JSON.parse(add.dataset.addPath),items=getPath(contentDraft,path);items.push(newArrayValue(path.length?String(path.at(-1)):$content('#content-type').value,path,items));renderContentForm()}
  if(remove){const path=JSON.parse(remove.dataset.removePath);if(!confirm('Remove this item?'))return;const parent=getPath(contentDraft,path.slice(0,-1));parent.splice(path.at(-1),1);renderContentForm()}
});
$content('#save-content').addEventListener('click',async()=>{
  const button=$content('#save-content');button.disabled=true;
  try{
    const response=await fetch(`/api/admin/content/${encodeURIComponent($content('#content-type').value)}`,{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:contentDraft,published:$content('#content-published').checked})});
    const result=await response.json();if(!response.ok)throw new Error(result.message||'Unable to save content.');
    savedContent=JSON.stringify(contentDraft);$content('#content-state').textContent=$content('#content-published').checked?'Published':'Unpublished';$content('#content-state').className=`badge ${$content('#content-published').checked?'resolved':'archived'}`;$content('#content-message').textContent=result.message||'Changes saved.';
  }catch(error){$content('#content-message').textContent=error.message}finally{button.disabled=false}
});
$content('#reload-content').addEventListener('click',()=>{if(JSON.stringify(contentDraft)!==savedContent&&!confirm('Discard unsaved edits and reload the saved content?'))return;loadContentEditor()});
$content('#content-published').addEventListener('change',()=>{$content('#content-state').textContent='Publishing change not saved';$content('#content-state').className='badge new'});
async function uploadPhotos(files){
  const form=new FormData();for(const file of files)form.append('photos',file);
  const response=await fetch('/api/admin/uploads/photos',{method:'POST',credentials:'same-origin',body:form});
  const result=await response.json();if(!response.ok)throw new Error(result.message||'Photo upload failed.');
  photoUploads=[...result.uploads,...photoUploads];renderPhotoLibrary();
  return result.uploads;
}
$content('#content-form').addEventListener('change',async event=>{
  const input=event.target.closest('[data-upload-path]');if(!input||!input.files.length)return;
  const targetContent=contentDraft,targetPath=JSON.parse(input.dataset.uploadPath),targetType=$content('#content-type').value;
  input.disabled=true;$content('#content-message').textContent='Uploading photo…';
  try{
    const uploads=await uploadPhotos(input.files);
    setPath(targetContent,targetPath,uploads[0].path);
    if(contentDraft===targetContent&&$content('#content-type').value===targetType){
      renderContentForm();$content('#content-state').textContent='Unsaved changes';$content('#content-state').className='badge new';
      $content('#content-message').textContent=`Photo uploaded and assigned. Save changes to publish it${uploads.length>1?`; ${uploads.length-1} additional photo(s) are in the photo library`:''}.`;
    }
  }catch(error){$content('#content-message').textContent=error.message}
  finally{input.value='';input.disabled=false}
});
function renderPhotoLibrary(){
  $content('#photo-library').innerHTML=photoUploads.map(photo=>`<article class="media-card"><img src="${escapeContent(photo.path)}" alt=""><strong>${escapeContent(photo.originalName)}</strong><code>${escapeContent(photo.path)}</code><button class="outline" type="button" data-use-photo="${escapeContent(photo.path)}">Use in selected image field</button></article>`).join('')||'<p class="muted">Photos uploaded in this session appear here.</p>';
}
$content('#photo-files').addEventListener('change',async event=>{
  if(!event.target.files.length)return;
  $content('#photo-upload-message').textContent='Uploading photos…';
  try{const uploads=await uploadPhotos(event.target.files);$content('#photo-upload-message').textContent=`${uploads.length} photo(s) uploaded successfully.`;event.target.value=''}catch(error){$content('#photo-upload-message').textContent=error.message}
});
$content('#photo-library').addEventListener('click',event=>{
  const button=event.target.closest('[data-use-photo]');if(!button)return;
  if(!activeImagePath||!contentDraft){$content('#photo-upload-message').textContent='Open a content editor and focus an image path field first.';return}
  setPath(contentDraft,activeImagePath,button.dataset.usePhoto);renderContentForm();$content('#content-state').textContent='Unsaved changes';$content('#content-state').className='badge new';
});
async function loadReports(){
  try{const response=await fetch('/api/content/reports');const result=await response.json();if(!response.ok)throw new Error(result.message||'Unable to load reports.');renderReports(result.content||[])}catch(error){$content('#report-list').textContent=error.message}
}
function renderReports(reports){
  $content('#report-list').innerHTML=reports.map(report=>`<article class="news-item"><div><h3>${escapeContent(report.title)}</h3><p>${escapeContent(report.date)} · <a href="${escapeContent(report.file)}" target="_blank" rel="noopener noreferrer">Open PDF</a></p><p>${escapeContent(report.description)}</p></div><button class="text-button" data-delete-report="${escapeContent(report.id)}">Delete</button></article>`).join('')||'<p class="muted">No reports have been published.</p>';
}
$content('#report-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button[type="submit"]');button.disabled=true;$content('#report-message').textContent='Uploading report…';
  try{const response=await fetch('/api/admin/reports',{method:'POST',credentials:'same-origin',body:new FormData(form)});const result=await response.json();if(!response.ok)throw new Error(result.message||'Report upload failed.');form.reset();$content('#report-message').textContent='Report uploaded and published.';await loadReports()}catch(error){$content('#report-message').textContent=error.message}finally{button.disabled=false}
});
$content('#report-list').addEventListener('click',async event=>{
  const button=event.target.closest('[data-delete-report]');if(!button||!confirm('Delete this public report and its PDF?'))return;
  try{const response=await fetch(`/api/admin/reports/${encodeURIComponent(button.dataset.deleteReport)}`,{method:'DELETE',credentials:'same-origin'});const result=await response.json();if(!response.ok)throw new Error(result.message||'Unable to delete report.');await loadReports()}catch(error){$content('#report-message').textContent=error.message}
});
window.loadMedia=async()=>{
  try{const response=await fetch('/api/admin/uploads/photos',{credentials:'same-origin'}),result=await response.json();if(!response.ok)throw new Error(result.message||'Unable to load photo library.');photoUploads=result.photos;renderPhotoLibrary()}catch(error){$content('#photo-library').textContent=error.message}
  await loadReports();
};
document.querySelectorAll('[data-edit-content]').forEach(button=>button.addEventListener('click',()=>{
  const type=button.dataset.editContent;
  if(type==='media'){document.querySelector('[data-tab="media"]').click();return}
  if(type==='news'){document.querySelector('[data-tab="news"]').click();return}
  $content('#content-type').value=type;document.querySelector('[data-tab="content"]').click();loadContentEditor();
}));
$content('#news-form').addEventListener('change',async event=>{
  const input=event.target.closest('[data-news-upload]');if(!input?.files.length)return;
  try{const uploads=await uploadPhotos(input.files);$content('#news-form').elements.img.value=uploads[0].path;$content('#news-message').textContent=`Uploaded ${uploads.length} photo(s). Save the story to apply it.`;input.value=''}catch(error){$content('#news-message').textContent=error.message}
});
