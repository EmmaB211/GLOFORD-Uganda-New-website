function createMicrosoftGraphMailer({tenantId,clientId,clientSecret,senderEmail,fetchImpl=globalThis.fetch}){
  const configured=Boolean(tenantId&&clientId&&clientSecret&&senderEmail&&typeof fetchImpl==='function');
  let tokenCache=null;
  let tokenRequest=null;

  async function getAccessToken(){
    if(tokenCache&&tokenCache.expiresAt>Date.now())return tokenCache.value;
    if(tokenRequest)return tokenRequest;
    tokenRequest=(async()=>{
      const body=new URLSearchParams({
        client_id:clientId,
        client_secret:clientSecret,
        scope:'https://graph.microsoft.com/.default',
        grant_type:'client_credentials'
      });
      const response=await fetchImpl(`https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,{
        method:'POST',
        headers:{'Content-Type':'application/x-www-form-urlencoded'},
        body,
        signal:AbortSignal.timeout(15000)
      });
      if(!response.ok)throw new Error(`Microsoft identity token request failed (HTTP ${response.status}).`);
      const result=await response.json();
      if(typeof result.access_token!=='string'||!result.access_token)throw new Error('Microsoft identity did not return an access token.');
      tokenCache={value:result.access_token,expiresAt:Date.now()+Math.max(0,Number(result.expires_in||3600)-60)*1000};
      return tokenCache.value;
    })();
    try{return await tokenRequest}finally{tokenRequest=null}
  }

  return {
    configured,
    async sendMail({to,subject,text,replyTo}){
      if(!configured)throw new Error('Microsoft email is not configured.');
      const accessToken=await getAccessToken();
      const message={
        subject,
        body:{contentType:'Text',content:text},
        toRecipients:[{emailAddress:{address:to}}],
        ...(replyTo?{replyTo:[{emailAddress:{address:replyTo}}]}:{})
      };
      const response=await fetchImpl(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(senderEmail)}/sendMail`,{
        method:'POST',
        headers:{Authorization:`Bearer ${accessToken}`,'Content-Type':'application/json'},
        body:JSON.stringify({message,saveToSentItems:true}),
        signal:AbortSignal.timeout(15000)
      });
      if(!response.ok)throw new Error(`Microsoft Graph sendMail failed (HTTP ${response.status}).`);
    }
  };
}

module.exports={createMicrosoftGraphMailer};
