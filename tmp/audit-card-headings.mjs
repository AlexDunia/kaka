import fs from 'node:fs'
import { parse as sfc } from '@vue/compiler-sfc'
import { parse } from '@vue/compiler-dom'
for (const file of fs.readdirSync('src/components/event-workspace').filter(f => f.endsWith('.vue'))) {
 const template=sfc(fs.readFileSync(`src/components/event-workspace/${file}`,'utf8')).descriptor.template?.content
 if (!template) continue
 const classes=node=>node.props?.find(p=>p.type===6&&p.name==='class')?.value?.content||''
 function visit(node,parent){
  if(node.type===1 && /^h[23]$/.test(node.tag) && /card|panel|module/.test(classes(parent)) && !/rh-card-heading/.test(classes(parent)))
   console.log(file,classes(parent),node.loc.source.replace(/\s+/g,' ').slice(0,100))
  for(const child of node.children||[])visit(child,node)
 }
 visit(parse(template),{})
}
