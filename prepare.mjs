import {rmSync,cpSync} from 'node:fs'
rmSync('dist',{recursive:true,force:true})
cpSync('assets','dist',{recursive:true})
for (const name of ['anton','inter']) {
  const variable = name === 'inter'
  const dir = 'node_modules/@fontsource'+(variable?'-variable':'')+'/'+name
  cpSync(dir+'/LICENSE','dist/'+name+'.txt')
  cpSync(dir+'/files/'+name+'-latin-'+(variable?'wght':'400')+'-normal.woff2','dist/'+name+'.woff2')
}
await import('./src/atlas.mjs')
