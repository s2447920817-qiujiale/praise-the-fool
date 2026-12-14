// For restricted images, read only the already displayed pixels from the active page.
async function visibleImage(src){
  const [frame]=await chrome.scripting.executeScript({target:{tabId},args:[src,page.url],func:(src,href)=>{
    if(href!==location.href)return null
    const img=Array.from(document.images).find(i=>i.currentSrc===src||i.src===src)
    if(!img?.naturalWidth||img.naturalWidth*img.naturalHeight>8000000)return null
    try{
      const canvas=document.createElement('canvas')
      canvas.width=img.naturalWidth
      canvas.height=img.naturalHeight
      canvas.getContext('2d').drawImage(img,0,0)
      const result=canvas.toDataURL()
      return result.length<5000000?result:null
    }catch{return null}
  }})
  if(!frame?.result)throw Error('图片无法读取')
  return fetch(frame.result)
}
async function saveLocal({file,content}){
  const base=value('endpoint'),secret=login.apiKey
  if(!secret) throw Error('请在设置中填写 REST API 密钥。')
  if(!['http://127.0.0.1:27123','https://127.0.0.1:27124'].includes(base)) throw Error('无效的接口地址。')
  await allow(new URL(base).protocol+'//127.0.0.1')
  const send=(path,method='GET',body,type='text/markdown')=>fetch(base+'/vault/'+path.split('/').map(encodeURIComponent).join('/'),{
    method,body,headers:{Authorization:'Bearer '+secret,'Content-Type':type},redirect:'error',signal:AbortSignal.timeout(15000)
  })
  const check=await send(file+'.md')
  if(check.ok) throw Error('已存在同名笔记，请修改文件名。')
  if(check.status!==404) throw Error('检查笔记失败 HTTP '+check.status)
  const urls=[...new Set(Array.from(content.matchAll(/!\[[^\]]*\]\((https:\/\/[^\s)]+|shiye-asset-\d+)\)/g),m=>m[1]))]
  const folder=file.split('/').slice(0,-1).join('/')
  const batch=crypto.randomUUID().slice(0,12)
  const sub=value('assets').split('/').map(clipped).filter(Boolean).join('/')||'assets'
  let saved=0, failed=0
  if(el('images').checked){
    for(const [i,url] of urls.entries()){
      say('正在处理图片 '+(i+1)+' / '+urls.length)
      try{
        if(i>=60)throw Error()
        const src=page.assets.find(a=>a.id===url)?.data||url
        if(!/^https:|^data:image\/png;/.test(src))throw Error()
        let r
        try{r=await fetch(src,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)})}catch{}
        if(!r?.ok||!r.headers.get('Content-Type')?.startsWith('image/'))r=await visibleImage(src)
        const type=r.headers.get('Content-Type')?.split(';')[0]
        if(!r.ok||!/^image\/(png|jpeg|webp|gif|avif)$/.test(type)||Number(r.headers.get('content-length'))>10485760)throw Error()
        const data=await r.blob()
        if(data.size>10485760)throw Error()
        const rel=sub+'/'+batch+'-'+i+'.'+type.split('/')[1]
        if(!(await send([folder,rel].filter(Boolean).join('/'),'PUT',data,type)).ok)throw Error()
        content=content.replaceAll(']('+url+')',']('+rel.split('/').map(encodeURIComponent).join('/')+')')
        saved++
      }catch{failed++}
    }
  }
  const write=await send(file+'.md','PUT',inlineAssets(content))
  if(!write.ok) throw Error('写入失败 HTTP '+write.status+'，已上传图片 '+saved+' 张')
  offerOpen(file)
  say('已写入 '+file+'.md'+(el('images').checked?' · 本地图片 '+saved+' 张，未下载 '+failed+' 张':''))
}
function wikiBlocks(md){
  const blocks=[]
  let code=false
  for(const line of md.replace(/^---\n[\s\S]*?\n---\n/,'').split('\n')){
    if(line.startsWith('\x60\x60\x60')){code=!code;continue}
    if(!line.trim())continue
    let text=line,kind='text',type=2
    const h=line.match(/^(#{1,6}) (.*)/)
    if(!code&&h){kind='heading'+h[1].length;type+=h[1].length;text=h[2]}
    else if(!code&&/^- /.test(line)){kind='bullet';type=12;text=line.slice(2)}
    else if(!code&&/^> /.test(line)){kind='quote';type=15;text=line.slice(2)}
    for(const part of text.match(/.{1,800}/gu)||[]){
      const elements=part.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(s=>{
        const bold=!code&&/^\*\*.+\*\*$/.test(s)
        return {text_run:{content:bold?s.slice(2,-2):s,text_element_style:{bold,inline_code:code}}}
      })
      blocks.push({block_type:type,[kind]:{elements}})
    }
  }
  return blocks
}
async function saveWiki({content}){
  const space=value('space'),parent=value('parent')
  if(!/^\d+$/.test(space)) throw Error('请在设置中选择知识空间。')
  if(!confirm('发送当前笔记正文与来源网址到飞书空间 '+space+'？图片仅保留链接，内嵌图不上传。'))return
  await allow(api)
  const token=await wikiAuth(current,login)
  const post=(path,data)=>requestJson('/open-apis/'+path,token,data)
  const {node}=await post('wiki/v2/spaces/'+space+'/nodes',{obj_type:'docx',node_type:'origin',title:value('title')||'拾页',...(parent?{parent_node_token:parent}:{})})
  try{
    const id=encodeURIComponent(node.obj_token)
    const blocks=wikiBlocks(content.replace(/!\[([^\]]*)\]\(shiye-asset-\d+\)/g,'[内嵌图未上传：$1]'))
    if(page?.url&&!content.includes('来源：<'))blocks.push(...wikiBlocks('来源：'+page.url))
    for(let i=0;i<blocks.length;i+=30){
      say('正在写入飞书文档 '+i+' / '+blocks.length)
      await post('docx/v1/documents/'+id+'/blocks/'+id+'/children?document_revision_id=-1',{children:blocks.slice(i,i+30),index:-1})
      if(i+30<blocks.length)await new Promise(r=>setTimeout(r,400))
    }
    say('已写入飞书知识库。')
    if(node.node_token){
      el('open').hidden=false
      el('open').onclick=()=>chrome.tabs.create({url:'https://www.feishu.cn/wiki/'+encodeURIComponent(node.node_token)})
    }
  }catch(e){throw Error('飞书已建文档，正文未写完，请检查后重试。'+e.message)}
}
