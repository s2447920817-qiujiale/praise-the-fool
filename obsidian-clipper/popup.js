let current,login,list
let page, drafts = {}

function clean(name) {
  return name.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' ').trim().replace(/[. ]+$/, '')
}
let tabId, quotes=[], recent=[]
const words=s=>s.split(/[\s,，]+/).map(t=>t.replace(/^#+/,'')).filter(Boolean)
const tags=()=>[...new Set(words(value('tags')))].filter(t=>!words(value('blocked')).includes(t))
function clipped(text){
  return Array.from(clean(text)).slice(0,62).join('')
}
function note(){
  const title=value('title')||'未命名'
  const date=new Date()
  const values={title,site:page?.site==='网页'?new URL(page.url).hostname:page?.site,author:value('author'),date:new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,10)}
  const format=text=>clipped(text.replace(/\{\{(title|author|date|site)\}\}/g,(_,key)=>values[key]||''))
  const name=clipped(value('filename'))||format(value('template')||'{{title}}')||'未命名'
  const file=[...value('folder').split('/').map(format).filter(Boolean),...(el('bundle').checked?[format(value('subdir'))||name]:[]),name].join('/')
  const attrs={title,source:page?.sourceUrl||page?.url,author:value('author'),published:value('published'),modified:page?.modified,description:page?.description,created:date.toISOString(),tags:tags(),status:value('reading'),...page?.stats,...page?.video}
  for(const line of value('fields').split('\n')){
    const match=line.match(/^([\p{L}\p{N}_-]+)\s*[:：]\s*(.+)$/u)
    if(match&&!(match[1] in attrs))attrs[match[1]]=match[2].trim()
  }
  const yaml=Object.entries(attrs).filter(([,v])=>typeof v==='number'||v?.length).map(([k,v])=>k+': '+JSON.stringify(v)).join('\n')
  const head=el('meta').checked?'---\n'+yaml+'\n---\n\n':''
  const content=head+'# '+title+'\n\n'+value('body')+'\n'+(!head&&page?'\n来源：<'+(page.sourceUrl||page.url)+'>\n':'')
  return {file,content}
}
function inlineAssets(text){
  for(const asset of page?.assets||[]) text=text.replaceAll(']('+asset.id+')',']('+asset.data+')')
  return text
}
function displayVideo(index=0){
  const track=page.tracks?.[index]
  el('videoInfo').hidden=!page.video
  el('trackBar').hidden=!track
  if(!page.video)return
  el('videoInfo').textContent=page.counterText+' · P'+page.video.part
  if(!track)return
  page.trackIndex=index
  page.article=page.videoBase+track.block
  page.captionCount=track.count
  Object.assign(page.video,{subtitle:track.source,subtitle_end:track.last,subtitle_count:track.count,subtitle_warning:track.notes.join('，')})
  el('tracks').replaceChildren(...page.tracks.map((t,i)=>new Option(t.source+' · '+t.count+' 条',String(i))))
  el('tracks').value=String(index)
  el('tracks').disabled=page.tracks.length===1
  el('range').textContent=track.range
  el('range').title=track.details
  el('range').classList.toggle('gap',!!track.notes.length)
}
el('tracks').onchange=()=>{
  const index=Number(value('tracks'))
  if(drafts.article!==undefined&&!confirm('切换字幕会替换已编辑的视频正文，继续吗？')){
    el('tracks').value=String(page.trackIndex)
    return
  }
  delete drafts.article
  displayVideo(index)
  el('mode').value='article'
  preview()
}
function preview(){
  const key=value('mode')
  el('body').value=drafts[key]??page[key]??''
  el('marks').hidden=key!=='quotes'
  el('marks').replaceChildren(...quotes.map((q,i)=>{
    const button=document.createElement('button')
    button.textContent='×  '+(i+1)+'  '+q
    button.title='移除此条高亮'
    button.onclick=async()=>{await refreshQuotes('remove',q);preview()}
    return button
  }))
  const chosen=page.tracks?.[page.trackIndex]
  if(chosen?.notes.length&&key==='article')return say('请核对：'+chosen.notes.join('，')+'。可能是静音或字幕缺失。')
  if(page.warnings?.length)return say(page.warnings.join(' · '))
  say(value('body')?'已提取 '+value('body').length+' 字符 · 本页高亮 '+quotes.length+' 条':'暂无内容，可选择文字或滚动提取。')
}
async function refreshQuotes(action,text){
  quotes=await updateMarks(tabId,action,page.url,text)
  page.quotes=quotes.map(q=>'> '+q.replaceAll('\n','\n> ')).join('\n\n')
  delete drafts.quotes
  el('mode').querySelector('[value=quotes]').textContent='本页高亮 ('+quotes.length+')'
}
async function loadPage(scroll=false) {
  if(Object.keys(drafts).length && !confirm('重新提取会替换已编辑的正文，是否继续？')) return
  for(const id of ['retry','scroll','mode','tracks','body','save','copy','download','add','insert','clear']) el(id).disabled=true
  say(scroll?'正在滚动提取，请保持弹窗打开…':'正在读取网页…')
  let timer
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
    if(!/^https?:/.test(tab?.url||'')) throw Error('请在普通网页使用，浏览器内部页不支持剪藏。')
    if(tab.url.includes('bilibili.com/video/'))say('正在读取 B 站数据与当前分 P 字幕…')
    const [{result}]=await Promise.race([
      chrome.scripting.executeScript({target:{tabId:tab.id},func:extractPage,args:[scroll]}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('提取超时，请重试。')),20000)})
    ])
    if(result?.error)throw Error(result.error)
    if(!result) throw Error('未返回内容，请刷新网页再试。')
    const first=page?.url!==result.url
    page=result
    tabId=tab.id
    drafts={}
    el('open').hidden=true
    if(first){
      el('title').value=page.title
      el('author').value=page.author
      el('published').value=page.published
      const host=new URL(page.url).hostname
      const auto=value('rules').split('\n').flatMap(line=>{
        const [domain,...list]=words(line)
        return domain && (host===domain || host.endsWith('.'+domain)) ? list : []
      })
      el('tags').value=[...auto,...(page.keywords||[])].join(' ')
      el('tags').value=tags().join(' ')
    }
    el('site').textContent=page.site
    displayVideo()
    el('scroll').hidden=!!page.video
    el('filename').placeholder=note().file.split('/').pop()
    el('mode').querySelector('[value=selection]').disabled=!page.selection
    el('mode').value=!scroll&&page.selection&&!page.video?'selection':'article'
    await refreshQuotes('read')
    preview()
  } catch(e){say('提取失败：'+e.message)}
  finally{
    clearTimeout(timer)
    el('tracks').disabled=!(page?.tracks?.length>1)
    for(const id of ['retry','scroll','body','save','copy','download']) el(id).disabled=false
    for(const id of ['mode','add','insert','clear']) el(id).disabled=!page
  }
}
el('retry').onclick=()=>loadPage()
el('scroll').onclick=()=>loadPage(true)
el('mode').onchange=preview
el('body').oninput=()=>{drafts[value('mode')]=el('body').value}
for(const id of ['add','insert','clear']) el(id).onclick=async()=>{
  try{
    if(id==='insert'){
      if(!page.quotes) return say('请先在网页中选中文字并高亮。')
      if(value('mode')==='quotes'){el('mode').value='article';preview()}
      el('body').value=page.quotes+'\n\n'+el('body').value
      el('body').oninput()
      return say('已插入正文开头。')
    }
    if(id==='clear'&&!confirm('清空这个网址的全部高亮？')) return
    await refreshQuotes(id)
    if(id==='add') el('mode').value='quotes'
    preview()
  }catch(e){say(e.message)}
}
function showRecent(){
  el('recent').replaceChildren(...recent.map(tag=>{
    const b=document.createElement('button')
    b.textContent='#'+tag
    b.onclick=()=>{el('tags').value=[...new Set([...tags(),tag])].join(' ')}
    return b
  }))
}
function showTarget(){
  fill({...current,target:current.target||'uri',endpoint:current.endpoint||'http://127.0.0.1:27123'})
  el('save').textContent={uri:'发送到 Obsidian',wiki:'发送到飞书',rest:'写入 Obsidian'}[value('target')]
  el('open').hidden=true
}
async function init(){
  const data=await profiles()
  ;({list,current,login}=data)
  populate(list,current)
  showTarget()
  recent=(await chrome.storage.local.get('recent')).recent||[]
  showRecent()
  await loadPage()
}
el('profiles').onchange=async()=>{
  await chrome.storage.local.set({active:value('profiles')})
  ;({current,login}=await profiles())
  showTarget()
  el('tags').value=tags().join(' ')
  say('已切换到 '+current.name)
}
for(const k of ['vault','folder','meta','bundle']){
  el(k).onchange=async()=>{
    const id=current.id
    const prefs=await chrome.storage.local.get('profiles')
    const next=(prefs.profiles||list).map(p=>p.id===id?{...p,[k]:el(k).type==='checkbox'?el(k).checked:value(k)}:p)
    await chrome.storage.local.set({profiles:next})
    list=next
  }
}
el('options').onclick=()=>chrome.runtime.openOptionsPage()
el('debug').onclick=async()=>{
  const info={version:chrome.runtime.getManifest().version,site:page?.site,chars:page?.article.length,images:page?.assets.length,mode:value('mode'),target:value('target'),warnings:page?.warnings,subtitleChecks:page?.checks,tracks:page?.tracks?.map(({source,count,range,trust,notes})=>({source,count,range,trust,notes}))}
  await navigator.clipboard.writeText(JSON.stringify(info,null,2))
  say('诊断已复制，不含正文、网址和密钥。')
}
el('floating').onclick=async()=>{
  try{
    if(!page)throw Error('请先在正常网页打开。')
    const origin=new URL(page.url).origin
    if(!confirm('允许拾页在 '+origin+' 的页面加载时恢复高亮并显示划词按钮？可在设置中停用。'))return
    const pattern=origin.replace(/:\d+$/,'')+'/*'
    await allow(origin.replace(/:\d+$/,''))
    const scripts=await chrome.scripting.getRegisteredContentScripts()
    if(!scripts.some(s=>s.matches.includes(pattern)))await chrome.scripting.registerContentScripts([{id:'marks-'+crypto.randomUUID(),matches:[pattern],js:['floating.js'],runAt:'document_idle'}])
    await chrome.scripting.executeScript({target:{tabId},files:['floating.js']})
    say('已开启本站划词，Alt 点击高亮可移除。')
  }catch(e){say(e.message)}
}
function offerOpen(file){
  const p=new URLSearchParams({file})
  if(value('vault'))p.set('vault',value('vault'))
  el('open').hidden=false
  el('open').onclick=()=>{location.href='obsidian://open?'+p.toString().replaceAll('+','%20')}
}
for (const action of ['copy','download','save']) {
  el(action).onclick = async () => {
    if (!value('body')) return say('请先提取或填写正文。')
    const currentTrack=page?.tracks?.[page.trackIndex]
    if(action==='save'&&value('mode')==='article'&&currentTrack?.notes.length&&!confirm(currentTrack.notes.join('，')+'。可能是静音或字幕缺失。仍要保存吗？'))return
    const {file,content:raw}=note()
    const content=action==='save'&&value('target')!=='uri'?raw:inlineAssets(raw)
    el(action).disabled=true
    recent=[...new Set([...tags(),...recent])].slice(0,5)
    chrome.storage.local.set({recent})
    showRecent()
    try {
      if (action === 'copy') {
        await navigator.clipboard.writeText(content)
        return say('已复制 Markdown。')
      }
      if (action === 'download') {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([content], {type:'text/markdown;charset=utf-8'}))
        a.download = file.split('/').pop() + '.md'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
        return say('已请求下载，请检查浏览器下载列表。')
      }
      if(value('target')==='rest') return await saveLocal({file,content})
      if(value('target')==='wiki') return await saveWiki({file,content})
      const params = new URLSearchParams({file, content})
      if (value('vault')) params.set('vault', value('vault'))
      const url = 'obsidian://new?' + params.toString().replaceAll('+', '%20')
      if (url.length > 8000) {
        if (!confirm('长文将覆盖剪贴板并由 Obsidian 读取。也可以取消后下载 .md。是否继续？')) return
        await navigator.clipboard.writeText(content)
        params.delete('content')
        params.set('clipboard','true')
      }
      offerOpen(file)
      say('已请求打开 Obsidian，请在仓库中确认。')
      location.href = 'obsidian://new?' + params.toString().replaceAll('+', '%20')
    } catch (err) { say('操作失败，请尝试下载 .md。' + err.message) } finally { el(action).disabled=false }
  }
}

init().catch(e=>say(e.message))
