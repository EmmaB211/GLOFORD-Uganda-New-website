const crypto=require('crypto');

function createResetToken(){
  const token=crypto.randomBytes(32).toString('base64url');
  const tokenHash=crypto.createHash('sha256').update(token).digest('hex');
  return {token,tokenHash};
}

function hashResetToken(token){
  return crypto.createHash('sha256').update(token).digest('hex');
}

function isStrongPassword(password){
  return typeof password==='string'
    &&password.length>=12
    &&password.length<=128
    &&/[a-z]/.test(password)
    &&/[A-Z]/.test(password)
    &&/\d/.test(password)
    &&/[^A-Za-z0-9]/.test(password);
}

module.exports={createResetToken,hashResetToken,isStrongPassword};
