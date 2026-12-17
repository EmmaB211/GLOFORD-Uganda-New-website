require('dotenv').config();
const mysql=require('mysql2/promise');
(async()=>{let db;try{db=await mysql.createConnection({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3307),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME,allowPublicKeyRetrieval:true});const [rows]=await db.query('SELECT VERSION() version, DATABASE() database_name');console.log('MySQL connection successful:',rows[0]);}catch(e){console.error('MySQL connection failed:',e.message);process.exitCode=1;}finally{if(db)await db.end();}})();
