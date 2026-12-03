const $=id=>document.getElementById(id);
let csrf='',catalog=[],groups=[],layout=[],current=null,dirty=false,orderDirty=false;
// Position field: typing a new number moves the item there and shifts the others (applied on Enter or blur).
function positionInput(list,i,label,onMove){
 const input=document.createElement('input');input.type='number';input.className='position-input';input.min=1;input.max=list.length;input.step=1;input.value=i+1;input.setAttribute('aria-label','Posición de '+label);
 input.onchange=()=>{const n=Math.round(Number(input.value));if(!input.value||!Number.isFinite(n)){input.value=i+1;return;}const j=Math.min(Math.max(n,1),list.length)-1;if(j===i){input.value=i+1;return;}const[item]=list.splice(i,1);list.splice(j,0,item);onMove(j);};
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}};
 return input;
}
let setupToken=new URLSearchParams(location.hash.slice(1)).get('setup') || sessionStorage.getItem('paucar.setup');
let needsSetup=false;
if(setupToken){sessionStorage.setItem('paucar.setup',setupToken);history.replaceState(null,'','/admin/');}
const message=text=>{$('message').textContent=text;};
async function api(path,data,raw=false){
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),(path==='save'||path==='category')?120000:(raw?45000:12000));
 try{
  const r=await fetch('/api/'+path,{signal:controller.signal,...(data===undefined?{}:{method:'POST',headers:{'Content-Type':raw?'application/octet-stream':'application/json','X-CSRF-Token':csrf},body:raw?data:JSON.stringify(data)})});
  if(!(r.headers.get('content-type')||'').includes('application/json'))throw Error('El servidor abierto no corresponde al panel. Cerrá el servidor anterior y ejecutá INICIAR.cmd.');
  const v=await r.json();if(!r.ok){if(r.status===401&&path!=='login')showAuth();throw Error(v.error||'No se pudo completar la operación.');}return v;
 }catch(e){if(e.name==='AbortError')throw Error('El servidor tardó demasiado en responder. Volvé a intentar; si estabas creando la cuenta, primero recargá para comprobar si se guardó.');if(e instanceof TypeError)throw Error('No se pudo conectar al servidor. Ejecutá INICIAR.cmd y volvé a intentar.');throw e;}finally{clearTimeout(timer);}
}
function showAuth(){$('auth').hidden=false;$('editor').hidden=true;$('logout').hidden=true;}
async function load(){
 const s=await api('session');
 if(s.autoPublishVersion!==4)throw Error('Está ejecutándose una versión anterior del servidor. Cerrá la ventana del servidor y volvé a abrir INICIAR.cmd de MenuPaucarRestaurante.');
 csrf=s.csrf||'';needsSetup=s.needsSetup;
 if(!needsSetup){setupToken=null;sessionStorage.removeItem('paucar.setup');}
 $('authTitle').textContent=needsSetup?'Crear la única cuenta':'Bienvenido';
 $('authHelp').textContent=needsSetup?(setupToken?'Elegí un usuario de 3 a 40 letras, números, puntos o guiones y una contraseña de al menos 12 caracteres.':'Para configurar la cuenta, abrí INICIAR.cmd en esta computadora.'):'Ingresá con la cuenta del restaurante.';
 $('loginButton').textContent=needsSetup?'Crear cuenta':'Ingresar';$('loginButton').disabled=needsSetup&&!setupToken;
 $('confirmationLabel').hidden=!needsSetup;$('confirmation').required=needsSetup;$('password').minLength=needsSetup?12:1;$('password').autocomplete=needsSetup?'new-password':'current-password';
 if(!s.authenticated){showAuth();return;}
 applyCatalog(await api('catalog'));$('auth').hidden=true;$('editor').hidden=false;$('logout').hidden=false;render();
}
$('loginForm').onsubmit=async e=>{
 e.preventDefault();$('loginButton').disabled=true;$('loginButton').textContent=needsSetup?'Creando cuenta…':'Ingresando…';message('Conectando con el servidor…');
 try{
  if(needsSetup&&$('password').value!==$('confirmation').value)throw Error('Las contraseñas no coinciden.');
  await api(needsSetup?'setup':'login',{username:$('username').value.trim(),password:$('password').value,token:setupToken});
  $('password').value='';$('confirmation').value='';message('Sesión iniciada.');await load();
 }catch(e){message(e.message);}finally{$('loginButton').disabled=needsSetup&&!setupToken;$('loginButton').textContent=needsSetup?'Crear cuenta':'Ingresar';}
};
function field(label,value,update,type='text'){const l=document.createElement('label');l.textContent=label;const input=document.createElement(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.value=value??'';if(type==='number'){input.min=0;input.step='0.01';}input.oninput=()=>{update(type==='number'?(input.value===''?'':Number(input.value)):input.value);dirty=true;};l.append(input);return l;}
function render(){$('count').textContent=current.products.length+' productos · '+current.title;$('products').replaceChildren();for(const[i,p]of current.products.entries()){const card=document.createElement('article');card.className='product';const order=document.createElement('div');order.className='order-controls';const pos=document.createElement('span');pos.textContent='Posición';const total=document.createElement('span');total.textContent='de '+current.products.length;order.append(pos,positionInput(current.products,i,p.title,j=>{dirty=true;render();$('products').children[j].scrollIntoView({block:'center',behavior:'smooth'});}),total);card.append(order);const img=document.createElement('img');img.src='/'+(p.img||'imagenes/placeholder.svg');img.alt=p.title;img.onerror=()=>{img.onerror=null;img.src='/imagenes/placeholder.svg';};card.append(img);const body=document.createElement('div');body.className='product-content';const grid=document.createElement('div');grid.className='fields';grid.append(field('Nombre',p.title,v=>p.title=v),field('Precio en pesos',p.price,v=>p.price=v,'number'));for(const[k,label]of[['desc','Descripción'],['note','Aclaración']]){const f=field(label,p[k],v=>p[k]=v,k==='desc'?'textarea':'text');f.className='wide';grid.append(f);}body.append(grid);const upload=document.createElement('label');upload.className='upload';upload.textContent='Cambiar foto (JPG, PNG o WebP · máximo 8 MB)';const file=document.createElement('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';file.onchange=async()=>{if(!file.files[0])return;file.disabled=true;$('save').disabled=true;try{const d=await api('upload',file.files[0],true);p.img=d.path;img.src='/'+p.img;dirty=true;message('Foto cargada. Guardá los cambios para mostrarla en el menú.');}catch(e){message(e.message);}finally{file.disabled=false;$('save').disabled=false;}};upload.append(file);body.append(upload);const visibility=document.createElement('label');visibility.className='visible';const box=document.createElement('input');box.type='checkbox';box.checked=p.available!==false;box.onchange=()=>{p.available=box.checked;dirty=true;};visibility.append(box,document.createTextNode('Mostrar en el menú'));body.append(visibility);const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Traducciones (opcional)';details.append(summary);for(const[lang,name]of[['en','Inglés'],['pt','Portugués']]){p[lang]??={};for(const[key,label]of[['title','nombre'],['desc','descripción'],['note','aclaración']])details.append(field(name+' · '+label,p[lang][key],v=>p[lang][key]=v));}body.append(details);card.append(body);$('products').append(card);}}
$('category').onchange=()=>{if(dirty&&!confirm('Hay cambios sin guardar. ¿Querés descartarlos?')){$('category').value=current.key;return;}dirty=false;api('catalog').then(d=>{catalog=d.categories;current=catalog.find(c=>c.key===$('category').value);render();}).catch(e=>message(e.message));};
$('add').onclick=()=>{current.products.push({id:crypto.randomUUID(),title:'Nuevo producto',desc:'',note:'',price:'',img:'',available:true});dirty=true;render();$('products').lastElementChild.scrollIntoView({behavior:'smooth'});};
$('save').onclick=async()=>{$('save').disabled=true;$('save').textContent='Guardando y publicando…';message('Guardando los cambios y enviándolos a GitHub…');try{const result=await api('save',{category:current.key,products:current.products});dirty=false;message(result.message||'El servidor guardó los archivos, pero no confirmó el commit. Reiniciá el servidor con INICIAR.cmd.'); }catch(e){message(e.message);}finally{$('save').disabled=false;$('save').textContent='Guardar y publicar';}};
function fillCategories(selected){
 $('category').replaceChildren(...catalog.map(c=>new Option(c.group?c.group+' › '+c.title:c.title,c.key)));
 current=catalog.find(c=>c.key===selected)||catalog[0];$('category').value=current.key;
 $('categoryGroup').replaceChildren(new Option('Categoría principal',''),...groups.map(g=>new Option('Dentro de '+g,g)));
}
let site={banner:'',phone:''};
const imageSrc=path=>'/'+(path||'imagenes/placeholder.svg');
function applyCatalog(d,selected){catalog=d.categories;groups=d.groups;layout=d.layout;site=d.site;orderDirty=false;fillCategories(selected);renderOrder();renderSite();}
function renderSite(){$('bannerPreview').src=imageSrc(site.banner);$('phone').value=site.phone||'';}
// Uploads an image file and returns its server path; reports errors in the status line.
async function uploadImage(input){if(!input.files[0])return null;input.disabled=true;try{return(await api('upload',input.files[0],true)).path;}catch(e){message(e.message);return null;}finally{input.disabled=false;input.value='';}}
$('bannerFile').onchange=async()=>{const path=await uploadImage($('bannerFile'));if(path){site.banner=path;$('bannerPreview').src=imageSrc(path);message('Banner cargado. Tocá "Guardar datos del restaurante" para publicarlo.');}};
$('saveSite').onclick=async()=>{$('saveSite').disabled=true;message('Guardando los datos del restaurante y publicando…');try{const r=await api('site',{banner:site.banner,phone:$('phone').value});site.phone=$('phone').value.trim();message(r.message||'Datos guardados.');}catch(e){message(e.message);}finally{$('saveSite').disabled=false;}};
function categoryImage(item){
 const img=document.createElement('img');img.className='thumb';img.alt='Imagen de '+item.title;img.src=imageSrc(item.img);img.onerror=()=>{img.onerror=null;img.src=imageSrc('');};
 const label=document.createElement('label');label.className='mini-upload';label.textContent='Cambiar imagen';
 const file=document.createElement('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';file.setAttribute('aria-label','Cambiar imagen de '+item.title);
 file.onchange=async()=>{const path=await uploadImage(file);if(path)categoryAction({action:'image',id:item.id,img:path},'Cambiando la imagen de "'+item.title+'" y publicando…',current.key);};
 label.append(file);return[img,label];
}
function orderRow(title,list,i,item){const li=document.createElement('li');const line=document.createElement('div');line.className='order-row';const name=document.createElement('span');name.textContent=title;line.append(positionInput(list,i,title,()=>{orderDirty=true;renderOrder();}),...(item?categoryImage(item):[]),name);li.append(line);return li;}
function renderOrder(){
 $('categoryOrder').replaceChildren(...layout.map((item,i)=>{const li=orderRow(item.subs?item.title+' (grupo)':item.title,layout,i,item);if(item.subs){const sub=document.createElement('ol');sub.append(...item.subs.map((s,j)=>orderRow(s.title,item.subs,j)));li.append(sub);}return li;}));
 $('saveOrder').disabled=!orderDirty;
}
const categoryButtons=['createCategory','renameCategory','deleteCategory','saveOrder','save','add'];
async function categoryAction(data,busy,selected){
 if(dirty&&!confirm('Hay cambios sin guardar en los productos. ¿Querés descartarlos?'))return false;
 if(orderDirty&&data.action!=='reorder'&&!confirm('Hay un orden de categorías sin guardar. ¿Querés descartarlo?'))return false;
 categoryButtons.forEach(id=>$(id).disabled=true);message(busy);
 try{const r=await api('category',data);dirty=false;applyCatalog(await api('catalog'),r.key||selected);render();message(r.message||'Categorías actualizadas.');return true;}
 catch(e){message(e.message);return false;}
 finally{categoryButtons.forEach(id=>$(id).disabled=false);$('saveOrder').disabled=!orderDirty;}
}
$('saveOrder').onclick=()=>categoryAction({action:'reorder',order:layout.map(c=>({id:c.id,subs:c.subs?c.subs.map(s=>s.file):undefined}))},'Guardando el orden y publicando…',current.key);
$('categoryForm').onsubmit=async e=>{e.preventDefault();if(await categoryAction({action:'create',title:$('categoryTitle').value,group:$('categoryGroup').value},'Creando la categoría y publicando…'))$('categoryTitle').value='';};
$('renameCategory').onclick=()=>{const title=prompt('Nuevo nombre para "'+current.title+'":',current.title);if(title===null||!title.trim()||title.trim()===current.title)return;categoryAction({action:'rename',category:current.key,title},'Renombrando la categoría y publicando…',current.key);};
$('deleteCategory').onclick=()=>{const n=current.products.length;if(!confirm('¿Eliminar la categoría "'+current.title+'"'+(n?' y sus '+n+' productos':'')+'? Se guarda una copia de seguridad, pero desaparece del menú.'))return;categoryAction({action:'delete',category:current.key},'Eliminando la categoría y publicando…');};
$('logout').onclick=async()=>{if(dirty&&!confirm('¿Cerrar sesión y descartar cambios sin guardar?'))return;try{await api('logout',{});dirty=false;location.href='/admin/';}catch(e){message(e.message);}};
window.addEventListener('beforeunload',e=>{if(dirty||orderDirty){e.preventDefault();e.returnValue='';}});
load().catch(e=>{message(e.message);$('retry').hidden=false;});
$('retry').onclick=async()=>{$('retry').disabled=true;try{await load();message('');$('retry').hidden=true;}catch(e){message(e.message);}finally{$('retry').disabled=false;}};
