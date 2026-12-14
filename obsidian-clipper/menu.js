importScripts('marks.js')
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({id:'mark',title:'拾页 · 高亮选中文字',contexts:['selection']})
    chrome.contextMenus.create({id:'clip',title:'拾页 · 剪藏到 Obsidian',contexts:['page','selection']})
  })
})
async function mark(tab) {
  if (!tab?.id) return
  try {
    await updateMarks(tab.id,'add')
  } catch {
    await chrome.action.setBadgeText({tabId:tab.id,text:'!'})
  }
}
chrome.contextMenus.onClicked.addListener((info,tab) => {
  if (info.menuItemId === 'mark') mark(tab)
  if (info.menuItemId === 'clip') chrome.action.openPopup()
})
chrome.commands.onCommand.addListener((command,tab) => {
  if (command === 'highlight') mark(tab)
})
