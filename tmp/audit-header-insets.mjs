import fs from 'node:fs'
import postcss from 'postcss'
const targets=['.rh35-detail-panel','.rhe-card','.rh33-card-pad','.rh-v26-visit-card','.rh-v26-activity-card','.rh-dc-manage-module']
const css=postcss.parse(fs.readFileSync('src/assets/event-workspace/reference.css','utf8'))
css.walkRules(rule=>{
 if(!targets.some(t=>rule.selector.split(',').some(s=>s.trim().endsWith(t))))return
 const pads=rule.nodes.filter(n=>n.prop?.startsWith('padding')).map(n=>`${n.prop}:${n.value}`).join(';')
 if(pads) console.log(rule.parent.type==='atrule'?rule.parent.params:'base',rule.selector,pads)
})
