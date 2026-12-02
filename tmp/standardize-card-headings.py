from pathlib import Path
import re
root=Path('src/components/event-workspace')
wrappers={
 'overview-card-heading':' rh-card-heading rh-card-heading--inset rh-card-heading--stacked',
 'rh-module-title':' rh-card-heading',
 'rh-v25-card-header':' rh-card-heading',
 'rh29-section-card-head':' rh-card-heading',
 'rh-dc-activity-head':' rh-card-heading',
 'rh-dc-manage-module-head':' rh-card-heading rh-card-heading--inset',
 'rh-sharing-header':' rh-card-heading rh-card-heading--inset',
 'rh-v19-table-heading':' rh-card-heading rh-card-heading--plain rh-card-heading--stacked',
 'rh-dc-doors-header':' rh-card-heading rh-card-heading--plain',
 'rh33-section-heading':' rh-card-heading rh-card-heading--plain',
 'rhe-section-head':' rh-card-heading rh-card-heading--plain',
}
inset={'rh35-detail-panel','rhe-card','rh-dc-manage-module','rh-v26-visit-card','rh-v26-activity-card','rh-dc-staff-access','rh-booking-items'}
changed=[]
for p in root.glob('*.vue'):
 s=p.read_text(encoding='utf-8'); original=s
 # Only modify template class attributes, leaving script strings and local styles untouched.
 a=s.find('<template>'); b=s.rfind('</template>')
 if a<0: continue
 t=s[a:b]
 def add(m):
  value=m[1]; names=set(value.split())
  if 'rh-card-heading' in names: return m[0]
  for name,extra in wrappers.items():
   if name in names:
    # The flush Overview table head has no padded parent to bleed out of.
    if name=='overview-card-heading' and 'overview-card-heading-flush' in names:
     extra=extra.replace(' rh-card-heading--inset','')
    return 'class="'+value+extra+'"'
  return m[0]
 t=re.sub(r'(?<![:\w-])class="([^"]*)"',add,t)
 # Wrap headings that are direct children of existing cards. Retain all labels and content.
 pattern=r'<(?:section|article|form)\b[^>]*?\bclass="([^"]*)"[^>]*>'
 edits=[]
 for m in re.finditer(pattern,t):
  names=set(m[1].split())
  if not(names & (inset|{'rh-module'})): continue
  h=re.match(r'\s*(<h[23]\b[^>]*>.*?</h[23]>)(\s*<p(?![^>]*\bv-(?:if|else|for))\b[^>]*>.*?</p>)?',t[m.end():],re.S)
  if not h: continue
  group=h[0]
  variant=' rh-card-heading--inset' if names & inset else ''
  edits.append((m.end(),m.end()+len(group),'\n<div class="rh-card-heading rh-card-heading--stacked'+variant+'">'+group+'\n</div>'))
 for start,end,new in reversed(edits): t=t[:start]+new+t[end:]
 s=s[:a]+t+s[b:]
 if s!=original: p.write_text(s,encoding='utf-8'); changed.append(p.name)
print('\n'.join(changed))
