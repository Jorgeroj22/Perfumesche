const J=(d,s=200,h={})=>Response.json(d,{status:s,headers:{'cache-control':'no-store',...h}});
const no=(m,s=400)=>{throw{m,s}};
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const rand=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const txt=(v,n=200)=>String(v??'').trim().slice(0,n);
async function hash(p,s){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveBits']);
return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(s),iterations:100000},k,256))}
export default{async fetch(req,env){try{return await route(req,env)}catch(e){if(!e.m)console.error(e);return J({error:e.m||'No pudimos completar la solicitud. Intenta de nuevo.'},e.s||500)}}};
async function route(req,env){
const url=new URL(req.url),p=url.pathname,DB=env.DB,q=(s,...a)=>DB.prepare(s).bind(...a),now=Date.now();
const post=req.method==='POST';
const body=post?await req.json().catch(()=>no('Datos inválidos.')):{};
const token=(req.headers.get('cookie')||'').match(/(?:^|; )s=([a-f0-9]+)/)?.[1]||'';
const user=await q('SELECT u.id,u.name,u.phone FROM sessions s JOIN users u ON u.id=s.user_id WHERE token=? AND expires>?',token,now).first();
if(p==='/api/products')return J((await q("SELECT * FROM products WHERE region IN(?,'') ORDER BY popular DESC,name",url.searchParams.get('region')==='pto'?'pto':'main').all()).results);
if(p==='/api/register'&&post||p==='/api/login'&&post){
 const phone=txt(body.phone,30).replace(/\D/g,''),pw=String(body.password||'');
 if(phone.length<10||phone.length>15)no('Escribe un teléfono válido, por ejemplo 04141234567.');
 if(pw.length<8||pw.length>100)no('La contraseña debe tener al menos 8 caracteres.');
 let u=await q('SELECT * FROM users WHERE phone=?',phone).first();
 if(p==='/api/register'){
  const name=txt(body.name,80);if(name.length<3)no('Escribe tu nombre y apellido.');
  if(u)no('Ese teléfono ya tiene cuenta. Inicia sesión.',409);
  const salt=rand(16);await q('INSERT INTO users(phone,name,salt,hash) VALUES(?,?,?,?)',phone,name,salt,await hash(pw,salt)).run();
  u=await q('SELECT * FROM users WHERE phone=?',phone).first();
 }else{
  if(u&&u.locked>now)no('Demasiados intentos. Espera 15 minutos.',429);
  if(!u||await hash(pw,u.salt)!==u.hash){if(u)await q('UPDATE users SET fails=(fails+1)%5,locked=CASE WHEN fails>=4 THEN ? ELSE 0 END WHERE id=?',now+9e5,u.id).run();no('Teléfono o contraseña incorrectos.',401)}
  await q('UPDATE users SET fails=0 WHERE id=?',u.id).run();
 }
 const t=rand(32);await q('INSERT INTO sessions VALUES(?,?,?)',t,u.id,now+2592e6).run();
 return J({name:u.name,phone:u.phone},200,{'set-cookie':`s=${t}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`});
}
if(p==='/api/logout'&&post){await q('DELETE FROM sessions WHERE token=?',token).run();return J({},200,{'set-cookie':'s=; Path=/; Max-Age=0'})}
if(p==='/api/me')return J({user,orders:user?(await q('SELECT id,created,status,total FROM orders WHERE user_id=? ORDER BY created DESC',user.id).all()).results:[]});
if(p==='/api/orders'&&post){
 if(!user)no('Inicia sesión para enviar tu pedido.',401);
 const key=txt(body.key,64);if(!key)no('Datos inválidos.');
 const old=await q('SELECT id FROM orders WHERE user_id=? AND key=?',user.id,key).first();if(old)return J(old);
 const d={region:body.region==='pto'?'pto':'main'};
 for(const f of['cedula','name','phone','job','delivery','address','note'])d[f]=txt(body[f],300);
 if(!d.cedula||!d.name||d.phone.replace(/\D/g,'').length<10)no('Completa cédula, nombre y teléfono.');
 if(!['tienda','domicilio','moto'].includes(d.delivery))no('Elige la forma de entrega.');
 if(d.delivery!=='tienda'&&!d.address)no('Escribe la dirección de entrega.');
 if(!Array.isArray(body.items)||!body.items.length||body.items.length>200)no('Tu selección está vacía.');
 let total=0;d.items=[];const seen=new Set;
 for(const i of body.items){const n=i?.qty,sku=txt(i?.sku,60);
  if(!Number.isInteger(n)||n<1||n>999||seen.has(sku))no('Revisa las cantidades.');seen.add(sku);
  const x=await q("SELECT * FROM products WHERE sku=? AND region IN(?,'') AND available=1",sku,d.region).first();
  if(!x)no(`El producto ${sku} ya no está disponible. Quítalo de tu selección.`);
  total+=x.cents*n;d.items.push({sku,name:x.name,qty:n,cents:x.cents})}
 if(total<10000)no('La inversión mínima es de $100.');
 const id='PF-'+rand(5).toUpperCase();
 await q('INSERT OR IGNORE INTO orders(id,user_id,key,created,total,data) VALUES(?,?,?,?,?,?)',id,user.id,key,now,total,JSON.stringify(d)).run();
 return J(await q('SELECT id FROM orders WHERE user_id=? AND key=?',user.id,key).first());
}
if(p.startsWith('/api/admin/')){
 if(!env.ADMIN_KEY||req.headers.get('x-admin-key')!==env.ADMIN_KEY)no('Clave incorrecta.',403);
 if(p==='/api/admin/orders')return J((await q('SELECT id,created,status,total,data FROM orders ORDER BY created DESC LIMIT 200').all()).results);
 if(p==='/api/admin/status'&&post){if(!['pendiente','confirmado','entregado','cancelado'].includes(body.status))no('Estado inválido.');await q('UPDATE orders SET status=? WHERE id=?',body.status,txt(body.id,30)).run();return J({})}
 if(p==='/api/admin/import'&&post){
  const rows=body.rows;if(!Array.isArray(rows)||!rows.length)no('El archivo no tiene productos.');
  const yes=v=>/^(1|si|sí)$/i.test(txt(v));const keys=new Set;
  const stmts=rows.map((r,i)=>{const c=Math.round(Number(txt(r.price).replace(',','.'))*100),g=txt(r.region).toLowerCase(),k=txt(r.sku,60)+'|'+g;
   if(!txt(r.sku)||!txt(r.name)||!(c>0)||!['','main','pto'].includes(g)||keys.has(k))no(`Fila ${i+2}: revisa sku, name, price o region (o está repetida).`);keys.add(k);
   return q('INSERT INTO products VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',txt(r.sku,60),g,txt(r.name),txt(r.brand),c,txt(r.presentation),txt(r.image,500),txt(r.description,2000),txt(r.notes,500),txt(r.category),yes(r.available)?1:0,yes(r.popular)?1:0)});
  await DB.batch([q('DELETE FROM products'),...stmts]);return J({count:rows.length});
 }
}
return J({error:'No encontrado.'},404)}
