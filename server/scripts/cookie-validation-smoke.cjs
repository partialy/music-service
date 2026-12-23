const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateCookie } = require('../dist/modules/platform-credentials/validate-cookie');
const { CredentialStore } = require('../dist/modules/platform-credentials/store');
const { openDatabase } = require('../dist/db/database');

const root = path.resolve(__dirname,'../..');
const source = p=>fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n');
assert.equal(source('server/src/modules/platform-credentials/validate-cookie.ts'),source('admin/src/pages/music/validate-cookie.ts'),'Admin/Server validators differ');

const accepted = [
  ['a=1; b=2','kg','a=1; b=2'],
  [' a = 1 ; b = abc== ; ','wy','a=1; b=abc=='],
  ['_ntes_nnid=b9037977dcfd53c8890d64b4962b544e,1788424161590; MUSIC_U=abc','wy','_ntes_nnid=b9037977dcfd53c8890d64b4962b544e,1788424161590; MUSIC_U=abc'],
  ['a=; b=%E4%B8%AD','kg-lite','a=; b=%E4%B8%AD'],
  ['token="abc=="','lib-kg','token="abc=="'],
  ['name=x&y=z','lib-qq','name=x&y=z'],
  ['uin=123; qm_keyst=abc','qq','uin=123; qm_keyst=abc'],
  ['musicid=123; musickey=abc','qq','musicid=123; musickey=abc'],
  ['access_token=abc==&market=CN','lib-spotify','access_token=abc==; market=CN'],
  ['{"access_token":"abc==","market":"CN"}','lib-spotify','{"access_token":"abc==","market":"CN"}'],
  ['media-user-token=abc; storefront=cn','lib-apple','media-user-token=abc; storefront=cn'],
  ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhYmMifQ.signature','lib-apple','eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhYmMifQ.signature'],
];
for (const [input,target,expected] of accepted) assert.deepEqual(validateCookie(input,target),{ok:true,value:expected});
const rejected = [
  ['uin=123','qq'],['musicid=123; musickey=abc; uin=456','qq'],['','kg'],['  ','kg'],['token','kg'],['=abc','kg'],['a=1;;b=2','kg'],['a=1; ;b=2','kg'],
  ['a=1;;','kg'],[';a=1','kg'],[';','kg'],['a=1; a=2','kg'],['a b=1','kg'],
  ['a=1 b=2','kg'],['a=1, b=2','kg'],['a="unterminated','kg'],['a=1\\2','kg'],['a=1；b=2','kg'],
  ['a＝1','kg'],['a=1\r\nX-Header: injection','kg'],['a=1\tb=2','kg'],
  ['Cookie: a=1','kg'],['Set-Cookie: a=1','kg'],['a=1; Path=/; HttpOnly','kg'],
  ['a=1; Secure','kg'],['a=1; Domain=example.com','kg'],['a=1; Expires=tomorrow','kg'],
  ['a='+ 'x'.repeat(16384),'kg'],['{"access_token":"abc"}','kg'],
  ['{"access_token":"a","access_token":"b"}','lib-spotify'],
  ['{"access-token":"a","access_token":"b"}','lib-spotify'],
  ['{"access_token":{"secret":"a"}}','lib-spotify'],['{"access_token":3}','lib-spotify'],
  ['access_token=a&&market=CN','lib-spotify'],
  ['{"access_token":"a\\n"}','lib-spotify'],
];
for(const [input,target] of rejected){
 const r=validateCookie(input,target);
 assert.equal(r.ok,false,'invalid case accepted');
 assert.ok(r.message);
}
const db=openDatabase(':memory:');
try{
  const store=new CredentialStore(db,'ab'.repeat(32));
  store.save('kg','kg',' a=old; b=abc==; ');
  assert.equal(store.readRaw('kg','kg',true),'a=old; b=abc==');
  const before=db.prepare('SELECT COUNT(*) AS n FROM credential_changes').get().n;
  assert.throws(()=>store.save('kg','kg','a=SECRET_VALUE;;b=2'),e=>e.status===400&&!e.message.includes('SECRET_VALUE'));
  assert.equal(store.readRaw('kg','kg',true),'a=old; b=abc==');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM credential_changes').get().n,before);
  store.save('spotify','lib','{"access_token":"abc=="}');
  assert.equal(store.readRaw('spotify','lib',true),'{"access_token":"abc=="}');
  assert.throws(()=>store.save('wy','wy','a=1; HttpOnly'),e=>e.status===400);
  assert.equal(store.list().length,2);
  console.log('Cookie validation smoke passed: '+accepted.length+' valid, '+rejected.length+' invalid, parity, atomic save and no secret echo');
}finally{db.close();}
