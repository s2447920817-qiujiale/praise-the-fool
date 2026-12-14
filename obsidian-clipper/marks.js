async function updateMarks(tabId, action, expectedURL, removeText) {
  const run = async (func,...args) => (await chrome.scripting.executeScript({target:{tabId},func,args}))[0].result
  const {url,selected} = await run(() => ({url:location.href,selected:getSelection().toString().trim()}))
  if (expectedURL && expectedURL !== url) throw Error('网页已切换，请重新提取。')
  const key = 'marks:' + url
  const items = action === 'clear' ? [] : (await chrome.storage.local.get(key))[key] || []
  if(action==="remove"){ const i=items.indexOf(removeText); if(i>=0){items.splice(i,1);await chrome.storage.local.set({[key]:items})} }
  if (action === 'add') {
    if (!selected) throw Error('请先在网页选中文字。')
    if (!items.includes(selected)) items.push(selected)
    await chrome.storage.local.set({[key]:items})
  }
  if (action === 'clear') await chrome.storage.local.remove(key)
  if (items.length || action === 'clear' || action === 'remove') await run((quotes,source) => {
    if (source !== location.href || !CSS.highlights) return
    const name='shiye-quotes'
    CSS.highlights.delete(name)
    if (!quotes.length) return
    if (!document.querySelector('#shiye-mark-style')) {
      const style=document.createElement('style')
      style.id='shiye-mark-style'
      style.textContent='::highlight(shiye-quotes){background:#ffe078;color:#222}'
      document.head.append(style)
    }
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
    const points=[]
    let full='', node
    while ((node=walker.nextNode())) {
      if (!node.data || node.parentElement.closest('script,style,noscript')) continue
      points.push({node,offset:full.length})
      full+=node.data
    }
    const marks=new Highlight()
    for (const q of quotes) {
      const start=full.indexOf(q)
      if (start<0) continue
      const end=start+q.length
      const a=points.findLast(p=>p.offset<=start), b=points.findLast(p=>p.offset<end)
      const range=new Range()
      range.setStart(a.node,start-a.offset)
      range.setEnd(b.node,end-b.offset)
      marks.add(range)
    }
    CSS.highlights.set(name,marks)
  },items,url)
  await chrome.action.setBadgeText({tabId,text:items.length ? String(items.length) : ''})
  return items
}
