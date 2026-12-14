const el=id=>document.getElementById(id)
const value=id=>el(id).value.trim()
const say=text=>{el('status').textContent=text}
const prefKeys=['vault','folder','meta','bundle','rules','blocked','target','endpoint','images','space','parent','template','subdir','assets','fields','appId']
const sessionKeys=['apiKey','token','secret','expiry','renew']
function fill(settings){
  for(const key of [...prefKeys,...sessionKeys]){
    const input=el(key)
    if(!input) continue
    if(input.type==='checkbox') input.checked=settings[key]??(key==='meta')
    else input.value=settings[key]??(input.options?.[0]?.value||'')
  }
}
async function profiles(){
  const all=await chrome.storage.local.get([...prefKeys,'profiles','active'])
  const list=all.profiles?.length?all.profiles:[{id:'default',name:'默认配置',...Object.fromEntries(prefKeys.map(k=>[k,all[k]]).filter(([,v])=>v!==undefined))}]
  const current=list.find(p=>p.id===all.active)||list[0]
  const session=await chrome.storage.session.get(['login:'+current.id,'apiKey','token'])
  const login=session['login:'+current.id]||(current.id==='default'?{apiKey:session.apiKey,token:session.token}:{})
  return {list,current,login}
}
function populate(list,current){
  el('profiles').replaceChildren(...list.map(p=>new Option(p.name,p.id)))
  el('profiles').value=current.id
}
async function allow(origin){
  if(!await chrome.permissions.request({origins:[origin+'/*']})) throw Error('未授权连接目标服务。')
}
const api='https://open.feishu.cn'
async function requestJson(path,token,data){
  const r=await fetch(api+path,{method:data?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined})
  const result=await r.json()
  if(!r.ok || result.code) throw Error(result.msg||result.error_description||'飞书请求失败 '+r.status)
  return result.data||result
}
async function exchange(profile,auth,params){
  const res=await requestJson('/open-apis/authen/v2/oauth/token',null,{client_id:profile.appId,client_secret:auth.secret,...params})
  if(!res.access_token) throw Error('授权未返回访问令牌。')
  const updated={...auth,token:res.access_token,renew:res.refresh_token||auth.renew,expiry:Date.now()+1000*(res.expires_in||3600)}
  await chrome.storage.session.set({['login:'+profile.id]:updated})
  return updated
}
async function wikiAuth(p,auth){
  if(auth.expiry && auth.expiry<Date.now()+90000){
    if(!auth.renew) throw Error('飞书授权过期，请在设置中重新登录。')
    auth=await exchange(p,auth,{grant_type:'refresh_token',refresh_token:auth.renew})
  }
  if(!auth.token) throw Error('请先在设置里登录飞书。')
  return auth.token
}
