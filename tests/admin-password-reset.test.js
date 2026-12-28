const test=require('node:test');
const assert=require('node:assert/strict');
const {createResetToken,hashResetToken,isStrongPassword}=require('../lib/admin-password-reset');

test('creates unique URL-safe reset tokens and stores only a one-way hash',()=>{
  const first=createResetToken();
  const second=createResetToken();
  assert.match(first.token,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(first.tokenHash,hashResetToken(first.token));
  assert.notEqual(first.tokenHash,first.token);
  assert.notEqual(first.tokenHash,second.tokenHash);
});

test('requires a long password with upper, lower, numeric, and symbol characters',()=>{
  assert.equal(isStrongPassword('N0t-a-Guessable!'),true);
  for(const password of ['short!A1','lowercase-password1!','UPPERCASE-PASSWORD1!','NoNumbersHere!!','NoSymbolsHere123A','A'.repeat(129)+'a1!']){
    assert.equal(isStrongPassword(password),false,password);
  }
});
