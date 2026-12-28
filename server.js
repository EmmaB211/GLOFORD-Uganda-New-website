require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const fs = require('fs/promises');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const { rateLimit } = require('express-rate-limit');
const multer = require('multer');
const { getPhotoExtension } = require('./lib/photo-validation');
const { createMicrosoftGraphMailer } = require('./lib/microsoft-graph-mailer');
const { createResetToken, hashResetToken, isStrongPassword } = require('./lib/admin-password-reset');

const app = express();
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3001);
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || 'info@gloford.org';
const TOKEN_COOKIE = 'gloford_admin_token';
const photoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 10 } });
const reportUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1 } });

for (const key of ['DB_NAME','DB_USER','DB_PASSWORD','JWT_SECRET']) {
  if (!process.env[key] || process.env[key].startsWith('CHANGE_') || process.env[key].startsWith('REPLACE_')) {
    console.error(`Missing or placeholder environment variable: ${key}`);
    process.exit(1);
  }
}
if (process.env.JWT_SECRET.length < 48) {
  console.error('JWT_SECRET must contain at least 48 characters.');
  process.exit(1);
}

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

const mailer=createMicrosoftGraphMailer({
  tenantId:process.env.MS_TENANT_ID,
  clientId:process.env.MS_CLIENT_ID,
  clientSecret:process.env.MS_CLIENT_SECRET,
  senderEmail:process.env.MS_SENDER_EMAIL||process.env.CONTACT_EMAIL
});

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));
app.use(cookieParser());

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { ok:false, message:'Too many login attempts. Please try again later.' } });
const formLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, message: { ok:false, message:'Too many submissions. Please wait and try again.' } });
const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false, message: { ok:false, message:'Too many uploads. Please wait and try again.' } });
const passwordResetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, message: { ok:false, message:'Too many password reset attempts. Please wait and try again.' } });

function clean(value, max = 5000) {
  if (value === undefined || value === null) return null;
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
function validEmail(value) { return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 190; }
function validHttpUrl(value) { try { const url=new URL(value); return ['http:','https:'].includes(url.protocol)&&Boolean(url.hostname)&&!url.username&&!url.password; } catch { return false; } }
function validPhotoReference(value) {
  if(typeof value!=='string'||!value.trim()||value.length>500)return false;
  const reference=value.trim();
  if(validHttpUrl(reference))return true;
  return !/^[a-z][a-z\d+.-]*:/i.test(reference)&&!reference.startsWith('//')&&!reference.includes('\\')&&!reference.split(/[/?#]/).includes('..');
}
function validDate(value) { if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date=new Date(`${value}T00:00:00.000Z`); return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value; }
function makeReference() { return `GLF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`; }
function hashIp(ip) { return crypto.createHash('sha256').update(`${ip || 'unknown'}:${process.env.JWT_SECRET}`).digest('hex'); }
function issueToken(admin) {
  return jwt.sign({ sub: String(admin.id), email: admin.email, name: admin.display_name }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h', issuer: 'gloford-website' });
}
function requireAdmin(req, res, next) {
  const token = req.cookies[TOKEN_COOKIE];
  if (!token) return res.status(401).json({ ok:false, message:'Please sign in.' });
  try { req.admin = jwt.verify(token, process.env.JWT_SECRET, { issuer:'gloford-website' }); next(); }
  catch { res.clearCookie(TOKEN_COOKIE); return res.status(401).json({ ok:false, message:'Your session has expired. Please sign in again.' }); }
}
async function logActivity(adminId, action, entityType = null, entityId = null, details = null) {
  await pool.query(
    'INSERT INTO admin_activity (admin_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
    [Number(adminId) > 0 ? adminId : null, action, entityType, entityId == null ? null : String(entityId), details]
  );
}

async function initializeDatabase() {
  const schema = await fs.readFile(path.join(ROOT, 'database', 'schema.sql'), 'utf8');
  await pool.query(schema);
}

app.get('/api/health', async (req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok:true, service:'gloford-website', database:'connected', email:mailer.configured?'microsoft_graph_configured':'not_configured' }); }
  catch { res.status(503).json({ ok:false, service:'gloford-website', database:'unavailable' }); }
});

app.get('/api/content/:type', async (req,res,next)=>{
  try {
    const type=clean(req.params.type,30); if(!['site','pages','programmes','news','staff','partners','reports'].includes(type)) return res.status(404).json({ok:false,message:'Content not found.'});
    const result = await pool.query(
      'SELECT content_json,published FROM site_content WHERE content_type=$1 LIMIT 1',
      [type]
    );
    const rows = result.rows;
    if(rows.length && rows[0].published) return res.json({ok:true,source:'database',content:rows[0].content_json});
    res.json({ok:true,source:'static_preview',content:await readContent(type)});
  } catch(error){next(error)}
});

app.post('/api/submissions', formLimiter, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (clean(b.website, 300)) return res.json({ ok:true, message:'Thank you.' }); // honeypot
    const allowed = new Set(['contact','volunteer','partner','suggestion','newsletter']);
    const type = clean(b.type, 30);
    if (!allowed.has(type)) return res.status(400).json({ ok:false, message:'Invalid submission type.' });
    const anonymous = type === 'suggestion' && ['1','true','on','yes'].includes(String(b.anonymous).toLowerCase());
    const email = clean(b.email, 190)?.toLowerCase();

    if (type === 'newsletter') {
      if (!validEmail(email)) return res.status(400).json({ok:false,message:'Please enter a valid email address.'});
      const client = await pool.connect();
      let shouldSendWelcome = false;
      let alreadyActive = false;

      try {
        await client.query('BEGIN');

        const insert = await client.query(
          `INSERT INTO newsletter_subscribers (email, ip_hash)
           VALUES ($1, $2)
           ON CONFLICT (email) DO NOTHING
           RETURNING id`,
          [email, hashIp(req.ip)]
        );

        shouldSendWelcome = insert.rowCount === 1;

        if (!shouldSendWelcome) {
          const result = await client.query(
            'SELECT status FROM newsletter_subscribers WHERE email=$1 FOR UPDATE',
            [email]
          );

          alreadyActive = result.rows[0]?.status === 'active';

          if (!alreadyActive) {
            await client.query(
              `UPDATE newsletter_subscribers
               SET status='active',
                   subscribed_at=CURRENT_TIMESTAMP,
                   unsubscribed_at=NULL,
                   ip_hash=$1
               WHERE email=$2`,
              [hashIp(req.ip), email]
            );
            shouldSendWelcome = true;
          }
        }

        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }

      if(alreadyActive)return res.status(200).json({ok:true,message:'This email address is already subscribed.'});
      if(!mailer.configured)return res.status(201).json({ok:true,message:'Your subscription was saved, but the welcome email is not configured.'});
      try{
        await mailer.sendMail({to:email,subject:'Welcome to the GLOFORD Uganda newsletter',text:'Thank you for subscribing to updates from GLOFORD Uganda. We will share news about our work, programmes, and community impact.\n\nIf you did not request this subscription, please contact '+CONTACT_EMAIL+'.'});
        return res.status(201).json({ok:true,message:'You are subscribed. A welcome email has been sent.'});
      }catch(mailError){
        console.error('Microsoft Graph newsletter email failed:',mailError.message);
        return res.status(201).json({ok:true,message:'Your subscription was saved, but we could not send the welcome email. Please check the address or contact us.'});
      }
    }

    if (!['suggestion'].includes(type) && !validEmail(email)) return res.status(400).json({ ok:false, message:'Please enter a valid email address.' });
    if (type === 'suggestion' && email && !validEmail(email)) return res.status(400).json({ ok:false, message:'Please enter a valid email address or leave it blank.' });
    const message = clean(b.message, 10000);
    if (['contact','suggestion'].includes(type) && !message) return res.status(400).json({ ok:false, message:'Please enter your message.' });
    if (['volunteer','partner'].includes(type) && !message) return res.status(400).json({ok:false,message:'Please describe your interest.'});
    const reference = ['contact','suggestion'].includes(type) ? makeReference() : null;
    const data = {
      name: anonymous ? null : clean(b.name, 190), email: anonymous ? null : email,
      phone: anonymous ? null : clean(b.phone, 60), organisation: clean(b.organisation, 190),
      kind: clean(b.kind, 190), about: clean(b.about, 255), interest: clean(b.interest, 5000),
      subject: clean(b.subject, 255), message, anonymous
    };
    await pool.query(
      `INSERT INTO submissions
       (reference_code,type,name,email,phone,organisation,kind,about_area,interest,subject,message,is_anonymous,ip_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [reference || makeReference(),type,data.name,data.email,data.phone,data.organisation,data.kind,data.about,data.interest,data.subject,data.message,anonymous,hashIp(req.ip)]
    );

    let mailStatus='';
    if(mailer.configured){
      const lines=[`Form: ${type}`,...(reference?[`Reference: ${reference}`]:[]),`Anonymous: ${anonymous?'Yes':'No'}`];
      for(const [label,value] of Object.entries({Name:data.name,Email:data.email,Phone:data.phone,Organisation:data.organisation,Category:data.kind,Area:data.about,Interest:data.interest,Subject:data.subject,Message:data.message}))if(value)lines.push(`${label}: ${value}`);
      let notificationSent=false,confirmationSent=false;
      try{
        await mailer.sendMail({to:CONTACT_EMAIL,replyTo:data.email||undefined,subject:`[GLOFORD website] ${type}${reference?' ('+reference+')':''}`,text:lines.join('\n')});
        notificationSent=true;
      }catch(mailError){console.error('Microsoft Graph form notification failed:',mailError.message)}
      if(data.email){
        try{
          await mailer.sendMail({to:data.email,subject:`We received your message${reference?' ('+reference+')':''}`,text:`Thank you for contacting GLOFORD Uganda. We have received your ${type} submission and our team will follow up as appropriate.${reference?`\n\nYour reference number is ${reference}.`:''}\n\nGLOFORD Uganda`});
          confirmationSent=true;
        }catch(mailError){console.error('Microsoft Graph form acknowledgement failed:',mailError.message)}
      }
      if(!notificationSent||data.email&&!confirmationSent)mailStatus=' Your submission was saved, but one or more email messages could not be sent.';
      else if(confirmationSent)mailStatus=' A confirmation email has been sent to you.';
    }else{mailStatus=' Your submission was saved, but email notifications are not configured.'}
    const messageText = `Thank you.${reference?' Your reference is '+reference+'.':''}${mailStatus}`;
    res.status(201).json({ok:true,reference,message:messageText});
  } catch (error) { next(error); }
});

app.post('/api/admin/login', authLimiter, async (req, res, next) => {
  try {
    const email = clean(req.body.email, 190)?.toLowerCase();
    const password = String(req.body.password || '');
    if (!validEmail(email) || !password) return res.status(400).json({ ok:false, message:'Enter your administrator email and password.' });
    let admin;
    if(process.env.ADMIN_PASSWORD_HASH && process.env.ADMIN_EMAIL) {
      if(email!==clean(process.env.ADMIN_EMAIL,190).toLowerCase() || !(await bcrypt.compare(password,process.env.ADMIN_PASSWORD_HASH))) return res.status(401).json({ok:false,message:'Incorrect email or password.'});
      admin={id:0,email,display_name:'GLOFORD Administrator',is_active:true};
    } else {
      const result = await pool.query(
        'SELECT id,email,password_hash,display_name,is_active FROM admins WHERE email=$1 LIMIT 1',
        [email]
      );
      admin = result.rows[0];
      if (!admin || !admin.is_active || !(await bcrypt.compare(password, admin.password_hash))) return res.status(401).json({ ok:false, message:'Incorrect email or password.' });
    }
    if (admin.id > 0) {
      await pool.query('UPDATE admins SET last_login_at=CURRENT_TIMESTAMP WHERE id=$1', [admin.id]);
    }
    const token = issueToken(admin);
    res.cookie(TOKEN_COOKIE, token, { httpOnly:true, secure:process.env.NODE_ENV === 'production', sameSite:'strict', maxAge:8*60*60*1000, path:'/' });
    if (admin.id > 0) await logActivity(admin.id, 'admin.login');
    res.json({ ok:true, admin:{ id:admin.id, email:admin.email, name:admin.display_name } });
  } catch (error) { next(error); }
});
app.post('/api/admin/password/forgot', passwordResetLimiter, async (req,res,next)=>{
  try{
    const email=clean(req.body.email,190)?.toLowerCase();
    if(!validEmail(email))return res.status(400).json({ok:false,message:'Enter a valid administrator email address.'});
    if(!mailer.configured)return res.status(503).json({ok:false,message:'Password reset email is not configured. Contact your system administrator.'});
    if(process.env.ADMIN_EMAIL&&process.env.ADMIN_PASSWORD_HASH)return res.status(503).json({ok:false,message:'Email password reset is unavailable for the environment-configured administrator. Contact your system administrator.'});
    let appUrl;
    try{
      appUrl=new URL(process.env.APP_URL);
      if(!['http:','https:'].includes(appUrl.protocol)||appUrl.username||appUrl.password)throw new Error('Invalid application URL.');
    }catch{
      return res.status(503).json({ok:false,message:'Password reset email is not configured. Contact your system administrator.'});
    }
    const adminResult = await pool.query(
      'SELECT id,email,display_name FROM admins WHERE email=$1 AND is_active=TRUE LIMIT 1',
      [email]
    );
    const admins = adminResult.rows;
    if(admins.length){
      const admin=admins[0];
      const {token,tokenHash}=createResetToken();
      await pool.query(
        `INSERT INTO admin_password_resets (admin_id,token_hash,expires_at)
         VALUES ($1,$2,CURRENT_TIMESTAMP + INTERVAL '30 minutes')`,
        [admin.id, tokenHash]
      );
      const resetUrl=new URL('/admin/',appUrl.origin);
      resetUrl.searchParams.set('reset',token);
      try{
        await mailer.sendMail({
          to:admin.email,
          subject:'Reset your GLOFORD administrator password',
          text:`Hello ${admin.display_name},\n\nUse the link below to set a new GLOFORD administrator password. This link expires in 30 minutes and can only be used once.\n\n${resetUrl.toString()}\n\nIf you did not request this, you can ignore this email.`
        });
      }catch(mailError){
        await pool.query('DELETE FROM admin_password_resets WHERE token_hash=$1',[tokenHash]);
        console.error('Administrator password reset email failed:',mailError.message);
      }
    }
    res.json({ok:true,message:'If an active administrator account matches that email, a password reset link has been sent.'});
  }catch(error){next(error)}
});
app.post('/api/admin/password/reset', passwordResetLimiter, async (req,res,next)=>{
  let client;
  let transactionStarted = false;

  try {
    const token = typeof req.body.token === 'string' ? req.body.token : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      return res.status(400).json({ok:false,message:'This password reset link is invalid or has expired. Request a new link.'});
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({ok:false,message:'Use 12–128 characters, including an uppercase letter, a lowercase letter, a number, and a symbol.'});
    }

    const tokenHash = hashResetToken(token);
    const passwordHash = await bcrypt.hash(password,12);

    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;

    const resetResult = await client.query(
      `SELECT id,admin_id
       FROM admin_password_resets
       WHERE token_hash=$1
         AND used_at IS NULL
         AND expires_at>CURRENT_TIMESTAMP
       FOR UPDATE`,
      [tokenHash]
    );

    if (!resetResult.rows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ok:false,message:'This password reset link is invalid or has expired. Request a new link.'});
    }

    const reset = resetResult.rows[0];

    const adminResult = await client.query(
      'SELECT id FROM admins WHERE id=$1 AND is_active=TRUE FOR UPDATE',
      [reset.admin_id]
    );

    if (!adminResult.rows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ok:false,message:'This password reset link is invalid or has expired. Request a new link.'});
    }

    await client.query(
      'UPDATE admins SET password_hash=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2',
      [passwordHash,reset.admin_id]
    );

    await client.query(
      'UPDATE admin_password_resets SET used_at=CURRENT_TIMESTAMP WHERE id=$1',
      [reset.id]
    );

    await client.query(
      'DELETE FROM admin_password_resets WHERE admin_id=$1 AND id<>$2',
      [reset.admin_id,reset.id]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    res.json({ok:true,message:'Your password has been reset. Sign in with your new password.'});
  } catch(error) {
    if (client && transactionStarted) {
      await client.query('ROLLBACK').catch(() => {});
    }
    next(error);
  } finally {
    client?.release();
  }
});

app.post('/api/admin/logout', (req,res) => { res.clearCookie(TOKEN_COOKIE, { httpOnly:true, secure:process.env.NODE_ENV === 'production', sameSite:'strict', path:'/' }); res.json({ok:true}); });
app.get('/api/admin/me', requireAdmin, (req,res) => res.json({ok:true, admin:{id:req.admin.sub,email:req.admin.email,name:req.admin.name}}));

app.get('/api/admin/overview', requireAdmin, async (req,res,next) => {
  try {
    const totalsResult = await pool.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status='new')::int AS new_count,
        COUNT(*) FILTER (WHERE status='in_progress')::int AS in_progress,
        COUNT(*) FILTER (WHERE status='resolved')::int AS resolved
      FROM submissions
    `);

    const typesResult = await pool.query(
      'SELECT type, COUNT(*)::int AS count FROM submissions GROUP BY type ORDER BY count DESC'
    );

    const recentResult = await pool.query(
      'SELECT id,reference_code,type,name,email,status,created_at FROM submissions ORDER BY created_at DESC LIMIT 8'
    );

    const activityResult = await pool.query(
      'SELECT action,entity_type,entity_id,created_at FROM admin_activity ORDER BY created_at DESC LIMIT 8'
    );

    res.json({
      ok:true,
      totals:totalsResult.rows[0],
      types:typesResult.rows,
      recent:recentResult.rows,
      activity:activityResult.rows
    });
  } catch(error) { next(error); }
});
app.get('/api/admin/submissions', requireAdmin, async (req,res,next) => {
  try {
    const type = clean(req.query.type,30);
    const status = clean(req.query.status,30);
    const q = clean(req.query.q,100);

    const where = [];
    const values = [];

    if (type && ['contact','volunteer','partner','suggestion','newsletter'].includes(type)) {
      values.push(type);
      where.push(`type=$${values.length}`);
    }

    if (status && ['new','in_progress','resolved','archived'].includes(status)) {
      values.push(status);
      where.push(`status=$${values.length}`);
    }

    if (q) {
      values.push(`%${q}%`);
      const searchParameter = `$${values.length}`;
      where.push(`(reference_code ILIKE ${searchParameter} OR name ILIKE ${searchParameter} OR email ILIKE ${searchParameter} OR subject ILIKE ${searchParameter} OR message ILIKE ${searchParameter})`);
    }

    const sql = `SELECT id,reference_code,type,name,email,phone,organisation,kind,about_area,interest,subject,message,is_anonymous,status,admin_notes,created_at,updated_at
      FROM submissions
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY created_at DESC
      LIMIT 300`;

    const result = await pool.query(sql, values);

    res.json({ok:true, submissions:result.rows});
  } catch(error) { next(error); }
});
app.patch('/api/admin/submissions/:id', requireAdmin, async (req,res,next) => {
  try {
    const id = Number(req.params.id);
    const status = clean(req.body.status,30);
    const notes = clean(req.body.admin_notes,5000);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ok:false,message:'Invalid submission.'});
    }

    if (!['new','in_progress','resolved','archived'].includes(status)) {
      return res.status(400).json({ok:false,message:'Invalid status.'});
    }

    const result = await pool.query(
      'UPDATE submissions SET status=$1, admin_notes=$2, updated_at=CURRENT_TIMESTAMP WHERE id=$3 RETURNING id',
      [status,notes,id]
    );

    if (!result.rowCount) {
      return res.status(404).json({ok:false,message:'Submission not found.'});
    }

    await logActivity(Number(req.admin.sub),'submission.updated','submission',id,{status});
    res.json({ok:true});
  } catch(error) { next(error); }
});

app.delete('/api/admin/submissions/:id', requireAdmin, async (req,res,next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ok:false,message:'Invalid submission.'});
    }

    const result = await pool.query(
      'DELETE FROM submissions WHERE id=$1 RETURNING id',
      [id]
    );

    if (!result.rowCount) {
      return res.status(404).json({ok:false,message:'Submission not found.'});
    }

    await logActivity(Number(req.admin.sub),'submission.deleted','submission',id);
    res.json({ok:true});
  } catch(error) { next(error); }
});


const contentFiles = { news:'news.json', programmes:'programmes.json', staff:'staff.json', partners:'partners.json', site:'site.json', pages:'pages.json', reports:'reports.json' };
async function readContent(type) {
  const filename=contentFiles[type]; if(!filename) throw Object.assign(new Error('Unknown content type.'),{status:404});
  return JSON.parse(await fs.readFile(path.join(PUBLIC,'data',filename),'utf8'));
}
app.get('/api/admin/content/:type', requireAdmin, async (req,res,next) => {
  try {
    const type = clean(req.params.type,30);
    const result = await pool.query(
      'SELECT content_json,published FROM site_content WHERE content_type=$1 LIMIT 1',
      [type]
    );

    if (!result.rows.length) {
      return res.json({ok:true,content:await readContent(type)});
    }

    const row = result.rows[0];
    res.json({
      ok:true,
      published:row.published,
      content:row.content_json
    });
  } catch(error) { next(error); }
});
app.put('/api/admin/content/:type', requireAdmin, async (req,res,next) => {
  try {
    const type=clean(req.params.type,30); if(!contentFiles[type]) return res.status(404).json({ok:false,message:'Unknown content type.'});
    const content=req.body.content; if(content===undefined||typeof content!=='object'||Array.isArray(content)!==(type==='news'||type==='programmes'||type==='staff'||type==='partners')) return res.status(400).json({ok:false,message:'Invalid content shape.'});
    if(Buffer.byteLength(JSON.stringify(content),'utf8')>1024*1024) return res.status(413).json({ok:false,message:'Content exceeds the 1 MB limit.'});
    const published=req.body.published!==false;
    const text=(value,max=5000)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
    if(type==='site'&&(!text(content.name,190)||!text(content.email,190)||!Array.isArray(content.social)||!content.social.every(item=>Array.isArray(item)&&text(item[0],60)&&text(item[1],500))||!content.donate||!Array.isArray(content.donate.methods))) return res.status(400).json({ok:false,message:'Site settings need a name, email, social link list, and donation methods.'});
    if(type==='programmes'&&(!Array.isArray(content)||content.length!==6||!content.every((item,index)=>item&&Number(item.n)===index+1&&text(item.title,200)&&text(item.text,3000)))) return res.status(400).json({ok:false,message:'Programmes must contain CoSPA 1–6 in order, each with a title and description.'});
    if(type==='news'&&(!Array.isArray(content)||content.length>500)) return res.status(400).json({ok:false,message:'News must be a list of up to 500 items.'});
    if(type==='news') for(const item of content) if(!item||!text(item.title,200)||!/^\d{4}-\d{2}-\d{2}$/.test(String(item.date||''))||!text(item.text,5000)) return res.status(400).json({ok:false,message:'Each news item needs a title, summary, and valid YYYY-MM-DD date.'});
    if(type==='staff'&&(!Array.isArray(content)||!content.every(group=>group&&text(group.group,120)&&Array.isArray(group.people)&&group.people.every(person=>person&&text(person.name,190)&&text(person.role,190)&&validPhotoReference(person.photo)&&(!person.socialLinks||Array.isArray(person.socialLinks)&&person.socialLinks.length<=12&&person.socialLinks.every(link=>link&&text(link.platform,60)&&text(link.url,500)&&validHttpUrl(link.url))))))) return res.status(400).json({ok:false,message:'Team members need a name, role, valid photo URL or path, and valid social links.'});
    if(type==='partners'&&(!Array.isArray(content)||!content.every(group=>group&&text(group.group,120)&&Array.isArray(group.items)&&group.items.every(partner=>partner&&text(partner.name,190)&&text(partner.role,2000)&&text(partner.logo,500))))) return res.status(400).json({ok:false,message:'Partner content must contain groups with partners, names, descriptions, and logo paths.'});
    if(type==='reports') return res.status(400).json({ok:false,message:'Manage public reports in Photos & reports.'});
    if(type==='pages'){
      const fields={home:['title','intro','programmesTitle','spotlightTitle','spotlightText','newsTitle'],about:['title','subtitle','whoTitle','whoText','image','imageAlt','visionTitle','visionText','missionTitle','missionText'],programmes:['title','subtitle','cospa2Title','cospa2Text'],team:['title','subtitle'],partners:['title','subtitle'],news:['title','subtitle'],getInvolved:['title','subtitle','donateTitle','volunteerTitle','volunteerText','partnerTitle','partnerText'],contact:['title','subtitle','sectionTitle'],suggestions:['title','subtitle','sectionTitle','intro','urgent'],privacy:['title','subtitle','collectionTitle','collectionText','rightsTitle','rightsText']};
      const valid=content&&!Array.isArray(content)&&Object.entries(fields).every(([section,keys])=>content[section]&&keys.every(key=>text(content[section][key],5000)));
      const validImages=Array.isArray(content?.programmes?.images)&&content.programmes.images.length<=6&&content.programmes.images.every(image=>image&&text(image.src,500)&&typeof image.alt==='string'&&image.alt.length<=500);
      if(!valid||!validImages) return res.status(400).json({ok:false,message:'Page content must include the expected page text fields and up to six valid programme image entries.'});
    }
    await pool.query(
      `INSERT INTO site_content (content_type,content_json,published)
       VALUES ($1,$2::jsonb,$3)
       ON CONFLICT (content_type)
       DO UPDATE SET
         content_json=EXCLUDED.content_json,
         published=EXCLUDED.published,
         updated_at=CURRENT_TIMESTAMP`,
      [type,JSON.stringify(content),published]
    );
    await logActivity(Number(req.admin.sub),`content.${type}.updated`,'content',type);
    res.json({ok:true,message:`${type} content updated.`});
  } catch(error){next(error)}
});

async function saveUpload(file, folder, extension) {
  const name=`${crypto.randomBytes(16).toString('hex')}.${extension}`;
  const directory=path.join(PUBLIC,'uploads',folder);
  await fs.mkdir(directory,{recursive:true});
  await fs.writeFile(path.join(directory,name),file.buffer,{flag:'wx'});
  return `/uploads/${folder}/${name}`;
}
async function readReports() {
  const result = await pool.query(
    'SELECT content_json,published FROM site_content WHERE content_type=$1 LIMIT 1',
    ['reports']
  );

  if (result.rows.length && result.rows[0].published) {
    return result.rows[0].content_json;
  }

  return readContent('reports');
}

async function storeReports(reports) {
  await pool.query(
    `INSERT INTO site_content (content_type,content_json,published)
     VALUES ($1,$2::jsonb,TRUE)
     ON CONFLICT (content_type)
     DO UPDATE SET
       content_json=EXCLUDED.content_json,
       published=TRUE,
       updated_at=CURRENT_TIMESTAMP`,
    ['reports',JSON.stringify(reports)]
  );
}
app.post('/api/admin/uploads/photos',requireAdmin,uploadLimiter,photoUpload.array('photos',10),async(req,res,next)=>{
  try {
    if(!req.files?.length) return res.status(400).json({ok:false,message:'Choose at least one photo.'});
    const extensions=req.files.map(getPhotoExtension);
    if(extensions.some(extension=>!extension)) return res.status(400).json({ok:false,message:'Upload valid JPG, PNG, WebP, GIF, or AVIF photos no larger than 10 MB each.'});
    const uploads=[];
    for(const [index,file] of req.files.entries()) uploads.push({path:await saveUpload(file,'media',extensions[index]),originalName:clean(file.originalname,200),size:file.size});
    await logActivity(Number(req.admin.sub),'media.photos.uploaded','media',null,{count:uploads.length});
    res.status(201).json({ok:true,uploads});
  } catch(error){next(error)}
});
app.get('/api/admin/uploads/photos',requireAdmin,async(req,res,next)=>{
  try {
    const directory=path.join(PUBLIC,'uploads','media');
    let names=[];
    try { names=await fs.readdir(directory); } catch(error) { if(error.code!=='ENOENT')throw error; }
    const photos=[];
    for(const name of names.filter(item=>/^[a-f0-9]{32}\.(jpg|jpeg|png|webp|gif|avif)$/.test(item)).slice(0,500)){
      const stat=await fs.stat(path.join(directory,name));
      if(stat.isFile())photos.push({path:`/uploads/media/${name}`,originalName:name,size:stat.size,modifiedAt:stat.mtime});
    }
    photos.sort((a,b)=>new Date(b.modifiedAt)-new Date(a.modifiedAt));
    res.json({ok:true,photos});
  } catch(error){next(error)}
});
app.post('/api/admin/reports',requireAdmin,uploadLimiter,reportUpload.single('report'),async(req,res,next)=>{
  try {
    const title=clean(req.body.title,200),description=clean(req.body.description,2000),date=clean(req.body.date,10);
    const file=req.file;
    if(!title||!file) return res.status(400).json({ok:false,message:'A report title and PDF file are required.'});
    if(file.mimetype!=='application/pdf'||path.extname(file.originalname).toLowerCase()!=='.pdf'||file.size>25*1024*1024||!file.buffer.subarray(0,5).equals(Buffer.from('%PDF-'))) return res.status(400).json({ok:false,message:'Choose a valid PDF report no larger than 25 MB.'});
    if(date&&!validDate(date)) return res.status(400).json({ok:false,message:'Enter a valid report date.'});
    const filePath=await saveUpload(file,'reports','pdf');
    const reports=await readReports();
    const report={id:path.basename(filePath,'.pdf'),title,description:description||'',date:date||new Date().toISOString().slice(0,10),file:filePath};
    reports.unshift(report);
    await storeReports(reports);
    await logActivity(Number(req.admin.sub),'report.created','report',report.id);
    res.status(201).json({ok:true,report});
  } catch(error){next(error)}
});
app.delete('/api/admin/reports/:id',requireAdmin,async(req,res,next)=>{
  try {
    const id=clean(req.params.id,32);
    if(!/^[a-f0-9]{32}$/.test(id)) return res.status(400).json({ok:false,message:'Invalid report.'});
    const reports=await readReports(),report=reports.find(item=>item.id===id);
    if(!report) return res.status(404).json({ok:false,message:'Report not found.'});
    await storeReports(reports.filter(item=>item.id!==id));
    const filePath=path.join(PUBLIC,'uploads','reports',`${id}.pdf`);
    await fs.unlink(filePath).catch(error=>{if(error.code!=='ENOENT')throw error});
    await logActivity(Number(req.admin.sub),'report.deleted','report',id);
    res.json({ok:true});
  } catch(error){next(error)}
});

app.get('/api/admin/newsletter', requireAdmin, async (req,res,next) => {
  try {
    const result = await pool.query(
      'SELECT id,email,status,subscribed_at,unsubscribed_at FROM newsletter_subscribers ORDER BY subscribed_at DESC'
    );
    res.json({ok:true,subscribers:result.rows});
  } catch(error) { next(error); }
});

app.get('/api/admin/newsletter/export', requireAdmin, async (req,res,next) => {
  try {
    const result = await pool.query(
      "SELECT email FROM newsletter_subscribers WHERE status='active' ORDER BY email"
    );
    res.setHeader('Content-Type','text/csv');
    res.setHeader('Content-Disposition','attachment; filename="gloford-newsletter.csv"');
    res.send('email\n' + result.rows.map(r => `"${String(r.email).replace(/"/g,'""')}"`).join('\n'));
  } catch(error) { next(error); }
});

app.use('/admin', express.static(path.join(PUBLIC,'admin'), { index:'index.html' }));
const legacyPaths={
  '/index.html':'/','/about.html':'/about','/programmes.html':'/programmes','/team.html':'/team','/partners.html':'/partners','/news.html':'/news','/reports.html':'/reports','/get-involved.html':'/get-involved','/contact.html':'/contact','/suggestions.html':'/suggestions','/privacy.html':'/privacy'
};
app.use((req,res,next)=>{if(legacyPaths[req.path])return res.redirect(308,legacyPaths[req.path]);next();});
const dist=path.join(ROOT,'dist');
app.use(express.static(dist,{dotfiles:'deny'}));
app.use(express.static(PUBLIC, { index:'index.html', dotfiles:'deny', extensions:['html'] }));
app.get('*',async(req,res,next)=>{if(req.accepts(['html','json'])==='html'){try{await fs.access(path.join(dist,'index.html'));return res.sendFile(path.join(dist,'index.html'))}catch{}}return res.status(404).send('Page not found.');});
app.use((err,req,res,next)=>{ console.error(err); const status=err instanceof multer.MulterError?(err.code==='LIMIT_FILE_SIZE'?413:400):(err.status||500); const message=err instanceof multer.MulterError?(err.code==='LIMIT_FILE_SIZE'?'The uploaded file exceeds the size limit.':'The upload request is invalid.'):status===500?'An unexpected server error occurred.':err.message;res.status(status).json({ok:false,message}); });

(async()=>{
  try { await initializeDatabase(); await pool.query('SELECT 1'); app.listen(PORT,()=>console.log(`GLOFORD website running at http://localhost:${PORT}`)); }
  catch(error) { console.error('Unable to start GLOFORD. Check MySQL configuration and availability.'); console.error(error.message); process.exit(1); }
})();
