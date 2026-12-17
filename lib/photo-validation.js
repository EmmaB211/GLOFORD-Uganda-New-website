const path=require('path');

function getPhotoExtension(file){
  if(!file?.buffer||file.size>10*1024*1024)return null;
  const {buffer,mimetype,originalname}=file;
  const extension=path.extname(originalname).toLowerCase();
  if(mimetype==='image/jpeg'&&['.jpg','.jpeg'].includes(extension)&&buffer.length>=3&&buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff)return 'jpg';
  if(mimetype==='image/png'&&extension==='.png'&&buffer.length>=8&&buffer.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])))return 'png';
  if(mimetype==='image/webp'&&extension==='.webp'&&buffer.length>=12&&buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP')return 'webp';
  if(mimetype==='image/gif'&&extension==='.gif'&&buffer.length>=6&&['GIF87a','GIF89a'].includes(buffer.toString('ascii',0,6)))return 'gif';
  if(mimetype==='image/avif'&&extension==='.avif'&&buffer.length>=16&&buffer.toString('ascii',4,8)==='ftyp'){
    const brands=buffer.toString('ascii',8,Math.min(buffer.length,64));
    if(brands.includes('avif')||brands.includes('avis'))return 'avif';
  }
  return null;
}

module.exports={getPhotoExtension};
