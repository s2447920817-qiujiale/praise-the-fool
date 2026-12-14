// Runs in the active tab's isolated world. Keep dependencies inside the function.
async function extractPage(scroll = false) {
  function urlOf(raw) {
    if (!raw) return ''
    try {
      const url = new URL(raw, document.baseURI)
      if (/^https?:$/.test(url.protocol)) return url.href.replaceAll('(', '%28').replaceAll(')', '%29')
    } catch {}
    return ''
  }
  const warnings=new Set(), assets=new Map()
  const skipped='aside,nav,footer,[role=navigation],[hidden],[aria-hidden=true],.recommend-list,.comment-list,.related-posts'
  function picture(node) {
    let raw=node.getAttribute('data-original') || node.getAttribute('data-src') || node.currentSrc || node.getAttribute('src') || ''
    const alt=(node.alt||'').replace(/[\[\]\n]/g,'')
    if(node.localName==='canvas'||raw.startsWith('blob:')||raw.startsWith('data:image/')){
      try{
        const canvas=node.localName==='canvas'?node:document.createElement('canvas')
        if(node!==canvas){
          if(!node.naturalWidth || node.naturalWidth*node.naturalHeight>8000000) throw Error()
          canvas.width=node.naturalWidth
          canvas.height=node.naturalHeight
          canvas.getContext('2d').drawImage(node,0,0)
        }
        if(!canvas.width||!canvas.height||canvas.width*canvas.height>8000000) throw Error()
        if(!assets.has(raw||node)){
          const data=canvas.toDataURL('image/png')
          if(data.length>4000000||assets.size>=6) throw Error()
          assets.set(raw||node,{data,id:'shiye-asset-'+(assets.size+1)})
        }
        return '!['+alt+']('+assets.get(raw||node).id+')'
      }catch{
        warnings.add('有内嵌图或画板无法读取')
        return '【图片未提取：'+(alt||'内嵌图')+'】'
      }
    }
    const src=urlOf(raw)
    return src?'!['+alt+']('+src+')':''
  }
  function render(node) {
    if (node.nodeType === 3) return node.data.replace(/\s+/g, ' ').replace(/([\\*`[\]<>])/g, '\\$1')
    if (node.nodeType !== 1 || node.matches('script,style,noscript,nav,footer,aside,form,button,svg,iframe,[hidden],[aria-hidden=true]')) return ''
    if(node.matches(skipped)) return ''
    const tag = node.localName
    if (tag === 'br') return '\n'
    if (tag === 'pre') {
      const fence = '`'.repeat(Math.max(3, ...(node.textContent.match(/`+/g) || []).map(x => x.length + 1)))
      return '\n\n' + fence + '\n' + node.textContent + '\n' + fence + '\n\n'
    }
    if(tag==='img'||tag==='canvas') return picture(node)
    const inner = Array.from(node.childNodes, render).join('')
    const text = inner.trim()
    if (!text) return inner
    if(node.matches('[data-block-type="callout"],.callout')) return '\n\n> [!note]\n> '+text.replaceAll('\n','\n> ')+'\n\n'
    if(node.matches('[data-block-type^="heading"]')) return '\n\n'+'#'.repeat(Number(node.dataset.blockType.match(/[1-6]/)?.[0]||2))+' '+text+'\n\n'
    if (tag === 'mark') return '=='+text+'=='
    if (tag === 'em' || tag === 'i') return '*'+text+'*'
    if (tag === 'code') return '`'+text+'`'
    if (tag === 'table') {
      const rows=Array.from(node.rows,row=>Array.from(row.cells,cell=>cell.innerText.trim().replaceAll('|','&#124;').replaceAll('\n','<br>')))
      if (rows.length) {
        rows.splice(1,0,rows[0].map(()=> '---'))
        return '\n\n'+rows.map(row=>'| '+row.join(' | ')+' |').join('\n')+'\n\n'
      }
    }
    if (tag === 'a') {
      const href = urlOf(node.getAttribute('href'))
      if (href) return '[' + text + '](' + href + ')'
    }
    if (/^h[1-6]$/.test(tag)) return '\n\n' + '#'.repeat(Number(tag[1])) + ' ' + text + '\n\n'
    if (tag === 'li') return '\n' + (node.parentElement.localName === 'ol' ? '1. ' : '- ') + text
    if (tag === 'blockquote') return '\n\n> ' + text.replaceAll('\n', '\n> ') + '\n\n'
    if (/^(p|div|section|article|main|ul|ol|figure|tr)$/.test(tag)) return '\n\n' + text + '\n\n'
    if (tag === 'strong' || tag === 'b') return '**' + text + '**'
    return inner
  }
  const host=location.hostname
  const matches=domain=>host===domain || host.endsWith('.'+domain)
  const sources=[
    ['微信','mp.weixin.qq.com','#js_content','#activity-name','#js_name'],
    ['知乎','zhihu.com','.Post-RichTextContainer,.AnswerItem .RichContent-inner,.RichText.ztext','.Post-Title,.QuestionHeader-title','.AuthorInfo-name'],
    ['小红书','xiaohongshu.com','.note-content,#detail-desc','#detail-title','.author-wrapper .name'],
    ['飞书','feishu.cn','.docx-content,.doc-content,.wiki-content,[data-page-id]','.doc-title,.page-title'],
    ['飞书','larksuite.com','.docx-content,.doc-content,.wiki-content,[data-page-id]','.doc-title,.page-title'],
    ['B 站','bilibili.com','#v_desc,.video-desc-container,.opus-module-content','h1','.up-name'],
    ['YouTube','youtube.com','ytd-watch-metadata #description-inline-expander,#description-inline-expander,ytd-watch-metadata #description','h1.ytd-watch-metadata','#owner #channel-name'],
    ['Reddit','reddit.com','shreddit-post,.Post','h1'],
    ['X','x.com','article[data-testid=tweet]','[data-testid=twitterArticleTitle]','[data-testid=User-Name]'],
    ['X','twitter.com','article[data-testid=tweet]','[data-testid=twitterArticleTitle]','[data-testid=User-Name]']
  ]
  const [site,,selector,heading,byline]=sources.find(row=>matches(row[1])) || ['网页']
  const pick=q=>q && document.querySelector(q)
  const label=q=>pick(q)?.textContent.trim() || ''
  const meta=key=>pick('meta[property="'+key+'"],meta[name="'+key+'"]')?.content || ''
  const range=window.getSelection()
  let selection=range?.toString().trim()||''
  if(range?.rangeCount && !range.isCollapsed){
    const fragment=range.getRangeAt(0).cloneContents()
    selection=Array.from(fragment.childNodes,render).join('').replace(/\n{3,}/g,'\n\n').trim()||selection
  }
  const url=location.href
  const answer=site==='知乎'&&location.pathname.match(/\/answer\/(\d+)/)?.[1]
  let answerNode
  function generic(){
    const blocks=[...document.querySelectorAll('article,main,[role=main],.post-content,.entry-content,[itemprop=articleBody]')].filter(n=>!n.closest(skipped))
    const weight=n=>{
      const size=n.textContent.trim().length
      const links=Array.from(n.querySelectorAll('a'),a=>a.textContent.length).reduce((a,b)=>a+b,0)
      return (size-links+Math.min(n.querySelectorAll('p').length,40)*20+1)*(n.matches('article,.post-content,.entry-content,[itemprop=articleBody]')?1.6:1)
    }
    return blocks.map(n=>[weight(n),n]).sort((a,b)=>b[0]-a[0])[0]?.[1]||document.body
  }
  function rootOfPage(){
    if(answer){
      answerNode=Array.from(document.querySelectorAll('.AnswerItem,[itemprop=acceptedAnswer],[itemprop=suggestedAnswer]')).find(n=>
        n.dataset.id===answer || n.dataset.answerId===answer || Array.from(n.querySelectorAll('meta[itemprop=url],a[href*="/answer/"]')).some(a=>{
          if(a.closest('.RichContent-inner,.RichText'))return false
          try{return new URL(a.content||a.href,url).pathname.endsWith('/answer/'+answer)}catch{return false}
        }))
      return answerNode?.querySelector('.RichContent-inner,.RichText')||null
    }
    if(site==='知乎'&&/^\/question\/\d+\/?$/.test(location.pathname)) return pick('.QuestionRichText,.QuestionHeader-detail')||pick('.QuestionHeader-title')
    if(site==='小红书') return pick('.note-detail-mask .note-content,#noteContainer .note-content,[role=dialog] #detail-desc')||pick(selector)||generic()
    if(site==='Reddit') return pick('shreddit-post [slot=text-body],shreddit-post [id$="-post-rtjson-content"]')||pick(selector)||generic()
    if (site==='X') {
      const id=location.pathname.match(/status\/(\d+)/)?.[1]
      const target=id && pick('a[href$="/status/'+id+'"] time')
      if (target) return target.closest('article')
    }
    return pick(selector)||generic()
  }
  if(!rootOfPage()) return {error:'目标内容尚未加载，请展开指定回答或正文再试。'}
  function read(){
    const root=rootOfPage()
    let content=render(root).replace(/\n{3,}/g,'\n\n').trim() || root.innerText?.trim() || ''
    if(site==='知乎'&&!answer){
      const cover=urlOf(meta('og:image'))
      if(cover&&location.pathname.startsWith('/p/')&&!content.includes(cover))content='![封面]('+cover+')\n\n'+content
    }
    if(site==='小红书'){
      const scope=root.closest('#noteContainer,.note-detail-mask,[role=dialog],.note-container,article')||root.parentElement
      const imgs=Array.from(scope.querySelectorAll('.note-slider-img,.swiper-slide img')).filter(n=>!n.closest(skipped))
      for(const img of imgs){
        const md=picture(img)
        if(md&&!content.includes(md.slice(md.indexOf('](')))) content+='\n\n'+md
      }
    }
    if(site==='YouTube'||site==='B 站'){
      let captions=Array.from(document.querySelectorAll('ytd-transcript-segment-renderer .segment-text,.bpx-player-subtitle-panel-text,.subtitle-item-text'),e=>e.innerText).join('\n')
      if(!captions){
        const track=Array.from(pick('video')?.textTracks||[]).find(t=>t.cues?.length)
        if(track)captions=Array.from(track.cues,c=>c.text).join('\n')
      }
      if(!captions) warnings.add('未读取到字幕，可展开字幕列表后重试')
      const video=site==='YouTube'?new URL(url).searchParams.get('v'):location.pathname.match(/video\/(BV\w+)/)?.[1]
      const stats=Array.from(document.querySelectorAll('.view-text,.like-info,.coin-info,#info-container #info span'),e=>e.innerText.trim()).filter(Boolean)
      const embed=video && /^[\w-]+$/.test(video)?(site==='YouTube'?'https://www.youtube.com/embed/':'https://player.bilibili.com/player.html?bvid=')+video:''
      content='[打开视频]('+url+')\n\n'+(embed?'<iframe src="'+embed+'" width="100%" height="360" allowfullscreen></iframe>\n\n':'')+stats.join(' · ')+'\n\n'+content+(captions?'\n\n## 已加载字幕\n\n'+captions:'')
    }
    return content.replace(/\n[ \t]+\n/g,'\n\n').replace(/\n{3,}/g,'\n\n').trim()
  }
  const title=label(heading)||meta('og:title')||document.title
  const author=answerNode?.querySelector('.AuthorInfo-name')?.textContent.trim()||label(byline)||meta('author')||meta('article:author')
  const published=meta('article:published_time')||pick('time')?.dateTime||label('#publish_time')
  const keywords=[...new Set([...(meta('keywords')||'').split(/[,，]/),...Array.from(document.querySelectorAll('meta[property="article:tag"],a[rel=tag],.tag-item,.topic-tag,#hash-tag'),n=>n.content||n.textContent)].map(t=>t.trim().replace(/^#/,'')).filter(t=>t&&t.length<30))].slice(0,15)
  const stats={}
  for(const [name,q] of Object.entries({views:'.view-text,[itemprop=interactionCount]',likes:'.like-info,.like-wrapper .count,[data-testid=like]',collects:'.collect-wrapper .count,.collect-info',comments:'.chat-wrapper .count,[data-testid=reply]',shares:'[data-testid=retweet]',coins:'.coin-info'})){
    const n=pick(q),m=(n?.content||n?.textContent||'').replaceAll(',','').match(/([\d.]+)\s*([万亿KkMm]?)/)
    if(m&&isFinite(Number(m[1]))) stats[name]=Math.round(Number(m[1])*({万:10000,亿:1e8,K:1000,M:1e6}[m[2].toUpperCase()]||1))
  }
  const pack=article=>({site,url,title,selection,author,published,article,keywords,stats,description:meta('description')||meta('og:description'),modified:meta('article:modified_time'),assets:[...assets.values()],warnings:[...warnings]})
  const segments=new Map(), order=[]
  function remember(key,text){
    if(!segments.has(key)) order.push(key)
    if(text) segments.set(key,text)
  }
  function collect(){
    if(site==='飞书') for(const block of rootOfPage().querySelectorAll('[data-block-id]')){
      if(!block.querySelector('[data-block-id]')) remember(block.dataset.blockId,render(block).trim())
      else{
        const own=block.cloneNode(true)
        own.querySelectorAll('[data-block-id]').forEach(n=>n.remove())
        const text=render(own).trim()
        if(text) remember(block.dataset.blockId,text)
      }
    }
    if(site==='X') for(const post of document.querySelectorAll('article[data-testid=tweet]')){
      const href=post.querySelector('a[href*="/status/"] time')?.closest('a')?.href
      const account=post.querySelector('[data-testid=User-Name] a')?.pathname
      if(href && account && location.pathname.toLowerCase().startsWith(account.toLowerCase()+'/status/')) remember(href,render(post).trim())
    }
  }
  if(scroll){
    let box=rootOfPage()
    while(box && !(box.scrollHeight>box.clientHeight+20 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box=box.parentElement
    box=box||document.scrollingElement
    const start=box.scrollTop
    try{
      box.scrollTop=0
      for(let i=0;i<50;i++){
        await new Promise(done=>setTimeout(done,230))
        if(location.href!==url) throw Error('网址已变化')
        collect()
        if(box.scrollTop+box.clientHeight>=box.scrollHeight-2) break
        box.scrollTop+=Math.max(250,Math.round(box.clientHeight*.8))
      }
      if(box.scrollTop+box.clientHeight<box.scrollHeight-2) warnings.add('未到页尾，请核对全文')
      if(site==='X'&&segments.size>1) warnings.add('同作者内容可能含其他帖子')
      const article=segments.size?order.map(k=>segments.get(k)).filter(Boolean).join('\n\n'):read()
      return pack(article)
    } finally {box.scrollTop=start}
  }
  return pack(read())
}
