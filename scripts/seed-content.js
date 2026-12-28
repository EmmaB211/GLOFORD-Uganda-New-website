require('dotenv').config();
const fs=require('fs/promises');
const path=require('path');
const mysql=require('mysql2/promise');

function addMissingDefaults(existing,defaults){
  if(Array.isArray(existing)&&Array.isArray(defaults)){
    for(let i=0;i<Math.min(existing.length,defaults.length);i++) addMissingDefaults(existing[i],defaults[i]);
    return existing;
  }
  if(!existing||typeof existing!=='object'||Array.isArray(existing)||!defaults||typeof defaults!=='object'||Array.isArray(defaults)) return existing;
  for(const [key,value] of Object.entries(defaults)){
    if(!Object.prototype.hasOwnProperty.call(existing,key)) existing[key]=value;
    else if(value&&typeof value==='object') addMissingDefaults(existing[key],value);
  }
  return existing;
}

(async()=>{
  const db=await mysql.createConnection({
    host:process.env.DB_HOST||'127.0.0.1',
    port:Number(process.env.DB_PORT||3307),
    user:process.env.DB_USER,
    password:process.env.DB_PASSWORD,
    database:process.env.DB_NAME,
    allowPublicKeyRetrieval:true
  });
  try{
    for(const type of ['site','pages','programmes','news','staff','partners','reports']){
      const file=path.join(__dirname,'..','public','data',`${type}.json`);
      const raw=await fs.readFile(file,'utf8');
      const [rows]=await db.execute('SELECT content_json FROM site_content WHERE content_type=?',[type]);
      if(rows.length===0){
        await db.execute('INSERT INTO site_content (content_type,content_json,published) VALUES (?,?,TRUE)',[type,raw]);
        console.log(`Seeded ${type}`);
      }else if(type==='pages'){
        const existing=typeof rows[0].content_json==='string'?JSON.parse(rows[0].content_json):rows[0].content_json;
        const before=JSON.stringify(existing);
        const merged=addMissingDefaults(existing,JSON.parse(raw));
        if(JSON.stringify(merged)!==before){
          await db.execute('UPDATE site_content SET content_json=? WHERE content_type=?',[JSON.stringify(merged),type]);
          console.log('Added missing page defaults; preserved saved page edits.');
        }else console.log('Preserved existing pages content.');
      }else console.log(`Preserved existing ${type}`);
    }
    console.log('Content seed complete.');
  }catch(error){
    console.error('Seed failed:',error.message);
    process.exitCode=1;
  }finally{
    await db.end();
  }
})();
