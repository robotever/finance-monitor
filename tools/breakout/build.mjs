import {readFileSync,writeFileSync} from 'node:fs'
const engine=readFileSync(new URL('./engine.mjs',import.meta.url),'utf8').replace(/^export /gm,'')
const template=readFileSync(new URL('./page.html',import.meta.url),'utf8')
writeFileSync(new URL('../../public/breakout.html',import.meta.url),template.replace('/* ENGINE */',()=>engine))
