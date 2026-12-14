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
  function render(node) {
    if (node.nodeType === 3) return node.data.replace(/\s+/g, ' ').replace(/([\\*`[\]<>])/g, '\\$1')
    if (node.nodeType !== 1 || node.matches('script,style,noscript,nav,footer,aside,form,button,svg,iframe,[hidden],[aria-hidden=true]')) return ''
    const tag = node.localName
    if (tag === 'br') return '\n'
    if (tag === 'pre') {
      const fence = '`'.repeat(Math.max(3, ...(node.textContent.match(/`+/g) || []).map(x => x.length + 1)))
      return '\n\n' + fence + '\n' + node.textContent + '\n' + fence + '\n\n'
    }
    if (tag === 'img') {
      const url = urlOf(node.currentSrc || node.getAttribute('data-src') || node.getAttribute('src'))
      return url ? '![' + node.alt.replace(/[\[\]]/g, '') + '](' + url + ')' : ''
    }
    const inner = Array.from(node.childNodes, render).join('')
    const text = inner.trim()
    if (!text) return inner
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
  const selection=window.getSelection()?.toString().trim() || ''
  const url=location.href
  function rootOfPage(){
    if (site==='X') {
      const id=location.pathname.match(/status\/(\d+)/)?.[1]
      const target=id && pick('a[href$="/status/'+id+'"] time')
      if (target) return target.closest('article')
    }
    return pick(selector) || pick('article') || pick('main,[role=main]') || document.body
  }
  function read(){
    const root=rootOfPage()
    let content=render(root).replace(/\n{3,}/g,'\n\n').trim() || root.innerText?.trim() || ''
    if(site==='小红书'){
      const urls=Array.from(document.querySelectorAll('.note-slider-img,.swiper-slide img'),img=>urlOf(img.currentSrc || img.src)).filter(Boolean)
      content+='\n\n'+[...new Set(urls)].map(u=>'![]('+u+')').join('\n')
    }
    if(site==='YouTube'||site==='B 站'){
      const captions=Array.from(document.querySelectorAll('ytd-transcript-segment-renderer .segment-text,.bpx-player-subtitle-panel-text,.subtitle-item-text'),e=>e.innerText).join('\n')
      const video=site==='YouTube'?new URL(url).searchParams.get('v'):location.pathname.match(/video\/(BV\w+)/)?.[1]
      const stats=Array.from(document.querySelectorAll('.view-text,.like-info,.coin-info,#info-container #info span'),e=>e.innerText.trim()).filter(Boolean)
      const embed=video && /^[\w-]+$/.test(video)?(site==='YouTube'?'https://www.youtube.com/embed/':'https://player.bilibili.com/player.html?bvid=')+video:''
      content='[打开视频]('+url+')\n\n'+(embed?'<iframe src="'+embed+'" width="100%" height="360" allowfullscreen></iframe>\n\n':'')+stats.join(' · ')+'\n\n'+content+(captions?'\n\n## 已加载字幕\n\n'+captions:'')
    }
    return content.trim()
  }
  const title=label(heading)||meta('og:title')||document.title
  const author=label(byline)||meta('author')||meta('article:author')
  const published=meta('article:published_time')||pick('time')?.dateTime||label('#publish_time')
  const segments=new Map()
  function collect(){
    if(site==='飞书') for(const block of rootOfPage().querySelectorAll('[data-block-id]')){
      if(!block.querySelector('[data-block-id]')) segments.set(block.dataset.blockId,render(block).trim())
    }
    if(site==='X') for(const post of document.querySelectorAll('article[data-testid=tweet]')){
      const href=post.querySelector('a[href*="/status/"] time')?.closest('a')?.href
      const account=post.querySelector('[data-testid=User-Name] a')?.pathname
      if(href && account && location.pathname.toLowerCase().startsWith(account.toLowerCase()+'/status/')) segments.set(href,render(post).trim())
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
      const article=segments.size?[...segments.values()].filter(Boolean).join('\n\n'):read()
      return {site,url,title,selection,author,published,article}
    } finally {box.scrollTop=start}
  }
  return {site,url,title,selection,author,published,article:read()}
}
