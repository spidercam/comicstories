// Run before the stylesheet loads so navigation never flashes the other palette.
const deviceTheme = matchMedia('(prefers-color-scheme: dark)')
let preference
try { preference = localStorage.getItem('comic-theme') } catch {}
function applyTheme() {
  const theme = preference || (deviceTheme.matches ? 'dark' : 'light')
  document.documentElement.dataset.theme = theme
  const button = document.querySelector('#theme')
  if (button) {
    button.title = 'Switch to '+(theme === 'dark' ? 'light' : 'dark')+' mode'
    button.setAttribute('aria-label',button.title)
  }
}
applyTheme()
deviceTheme.addEventListener('change',applyTheme)
window.addEventListener('storage',event=>{
  if (event.key === 'comic-theme') {
    preference = event.newValue
    applyTheme()
  }
})
document.addEventListener('DOMContentLoaded',()=>{
  applyTheme()
  document.querySelector('#theme').onclick = ()=>{
    preference = document.documentElement.dataset.theme==='light' ? 'dark' : 'light'
    try { localStorage.setItem('comic-theme',preference) } catch {}
    applyTheme()
  }
})
