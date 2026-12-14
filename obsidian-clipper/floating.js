;(()=>{
  if(globalThis.shiyeLoaded)return
  globalThis.shiyeLoaded=true
  const button=document.createElement('button')
  button.textContent='◆ 高亮'
  button.style.cssText='all:initial;position:fixed;z-index:2147483647;background:#6936c7;color:white;border-radius:8px;padding:7px 12px;cursor:pointer;font:600 13px system-ui;display:none;box-shadow:0 3px 14px #16043444'
  const send=action=>chrome.runtime.sendMessage({kind:'shiye',action}).catch(()=>{})
  button.onmousedown=e=>e.preventDefault()
  button.onclick=e=>{
    if(!e.isTrusted)return
    button.style.display='none'
    send('add')
  }
  document.addEventListener('pointerup',e=>{
    if(e.target===button||!e.isTrusted)return
    button.style.display='none'
    if(e.target.closest('input,textarea,[contenteditable=true]'))return
    setTimeout(()=>{
      const s=getSelection()
      if(!s?.rangeCount||!s.toString().trim())return
      const r=s.getRangeAt(0).getBoundingClientRect()
      if(!button.isConnected) document.body.append(button)
      button.style.left=Math.max(0,Math.min(innerWidth-88,r.left))+'px'
      button.style.top=Math.max(0,r.top>45?r.top-40:r.bottom+5)+'px'
      button.style.display='block'
    },30)
  })
  document.addEventListener('click',e=>{
    if(!e.altKey||!e.isTrusted)return
    const marks=CSS.highlights?.get('shiye-quotes')
    if(!marks)return
    for(const r of marks){
      if([...r.getClientRects()].some(b=>e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom)){
        e.preventDefault()
        chrome.runtime.sendMessage({kind:'shiye',action:'remove',quote:r.toString()})
        break
      }
    }
  },true)
  addEventListener('scroll',()=>button.style.display='none',true)
  setTimeout(()=>send('read'),450)
})()
