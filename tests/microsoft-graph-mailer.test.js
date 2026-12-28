const test=require('node:test');
const assert=require('node:assert/strict');
const {createMicrosoftGraphMailer}=require('../lib/microsoft-graph-mailer');

test('sends messages with a cached Microsoft Graph application token',async()=>{
  const requests=[];
  const mailer=createMicrosoftGraphMailer({
    tenantId:'tenant-id',
    clientId:'client-id',
    clientSecret:'client-secret',
    senderEmail:'sender@example.org',
    fetchImpl:async(url,options)=>{
      requests.push({url,options});
      if(url.includes('/oauth2/v2.0/token'))return new Response(JSON.stringify({access_token:'test-access-token',expires_in:3600}),{status:200});
      return new Response(null,{status:202});
    }
  });
  await mailer.sendMail({to:'reader@example.org',subject:'Welcome',text:'Thanks for subscribing.'});
  await mailer.sendMail({to:'reader@example.org',subject:'Follow up',text:'We received your message.',replyTo:'reader@example.org'});
  assert.equal(requests.length,3);
  assert.equal(requests[0].url,'https://login.microsoftonline.com/tenant-id/oauth2/v2.0/token');
  assert.match(String(requests[0].options.body),/scope=https%3A%2F%2Fgraph\.microsoft\.com%2F\.default/);
  assert.equal(requests[1].url,'https://graph.microsoft.com/v1.0/users/sender%40example.org/sendMail');
  assert.equal(requests[1].options.headers.Authorization,'Bearer test-access-token');
  const message=JSON.parse(requests[1].options.body).message;
  assert.equal(message.toRecipients[0].emailAddress.address,'reader@example.org');
  assert.equal(message.subject,'Welcome');
  assert.equal(message.body.content,'Thanks for subscribing.');
  assert.equal(JSON.parse(requests[2].options.body).message.replyTo[0].emailAddress.address,'reader@example.org');
});

test('reports Graph request failures without exposing app credentials',async()=>{
  const mailer=createMicrosoftGraphMailer({
    tenantId:'tenant-id',
    clientId:'client-id',
    clientSecret:'private-client-secret',
    senderEmail:'sender@example.org',
    fetchImpl:async()=>new Response(JSON.stringify({error:'invalid_client',error_description:'private-client-secret'}),{status:401})
  });
  await assert.rejects(mailer.sendMail({to:'reader@example.org',subject:'test',text:'test'}),error=>{
    assert.match(error.message,/HTTP 401/);
    assert.equal(error.message.includes('private-client-secret'),false);
    return true;
  });
});

test('does not send when Microsoft Graph credentials are incomplete',async()=>{
  const mailer=createMicrosoftGraphMailer({tenantId:'tenant-id',clientId:'client-id',clientSecret:'',senderEmail:'sender@example.org'});
  assert.equal(mailer.configured,false);
  await assert.rejects(mailer.sendMail({to:'reader@example.org',subject:'test',text:'test'}),/not configured/);
});
