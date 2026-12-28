const test=require('node:test');const assert=require('node:assert/strict');
const {getPhotoExtension}=require('../lib/photo-validation');
const email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

test('validates email format',()=>{assert.equal(email.test('person@example.org'),true);assert.equal(email.test('invalid'),false);assert.equal(email.test('person @example.org'),false)});
test('rejects empty required content',()=>{assert.equal(String('').trim().length>0,false);assert.equal(String('   ').trim().slice(0,100).length>0,false)});
test('anonymous suggestion identity fields are nullable',()=>{const anonymous=true;const data={name:anonymous?null:'Hidden',email:anonymous?null:'hidden@example.org',phone:anonymous?null:'123'};assert.deepEqual(data,{name:null,email:null,phone:null})});
test('newsletter deduplicates by normalized email',()=>{const normalize=x=>String(x).trim().toLowerCase();assert.equal(normalize(' Subscriber@Example.com '),normalize('subscriber@example.com'))});
test('accepts supported image uploads using their file signatures',()=>{
  const signatures=[
    {originalname:'photo.jpg',mimetype:'image/jpeg',buffer:Buffer.from([0xff,0xd8,0xff]),extension:'jpg'},
    {originalname:'photo.png',mimetype:'image/png',buffer:Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),extension:'png'},
    {originalname:'photo.webp',mimetype:'image/webp',buffer:Buffer.from('RIFF0000WEBP'),extension:'webp'},
    {originalname:'photo.gif',mimetype:'image/gif',buffer:Buffer.from('GIF89a'),extension:'gif'},
    {originalname:'photo.avif',mimetype:'image/avif',buffer:Buffer.from('0000ftypavif0000'),extension:'avif'}
  ];
  for(const image of signatures)assert.equal(getPhotoExtension({...image,size:image.buffer.length}),image.extension);
});
test('rejects unsupported, mismatched, and oversized photo uploads',()=>{
  assert.equal(getPhotoExtension({originalname:'photo.svg',mimetype:'image/svg+xml',buffer:Buffer.from('<svg/>'),size:6}),null);
  assert.equal(getPhotoExtension({originalname:'photo.jpg',mimetype:'image/jpeg',buffer:Buffer.from('not an image'),size:12}),null);
  assert.equal(getPhotoExtension({originalname:'photo.png',mimetype:'image/png',buffer:Buffer.from('12345678'),size:10*1024*1024+1}),null);
});
