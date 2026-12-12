"""Rebuild family/ingredients.json from recipes/*.pdf.
Run from the repo root on a machine with poppler-utils:  python3 family/tools/extract_ingredients.py
"""
import re,json,subprocess,html
m=json.load(open('recipes/manifest.json'))
SKIP=re.compile(r'^(illustration|from foodie|heart-healthy|source didn|note from source|note:|serves|servings|makes|yield|prep|cook|total|chill|ingredients|steps|directions|method|tip:)',re.I)
def lines_of(slug):
    subprocess.run(['pdftotext','-bbox-layout',f'recipes/{slug}.pdf','/tmp/b.html'],check=True)
    t=open('/tmp/b.html').read()
    pages=re.findall(r'<page [^>]*>(.*?)</page>',t,re.S)
    out=[]
    for pi,p in enumerate(pages):
        for lm in re.finditer(r'<line xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</line>',p,re.S):
            w=[html.unescape(x) for x in re.findall(r'>([^<]+)</word>',lm.group(5))]
            out.append(dict(p=pi,x=float(lm.group(1)),y=float(lm.group(2)),x2=float(lm.group(3)),y2=float(lm.group(4)),t=' '.join(w)))
    return out
def isupperhead(s):
    letters=re.sub(r'[^A-Za-z]','',s)
    return len(letters)>=3 and letters.isupper()
res={};report=[]
for cat,rs in m.items():
    for title,slug,did in rs:
        L=lines_of(slug)
        stepx=[l['x'] for l in L if re.match(r'^\d+\.\s',l['t'])]
        colx=min(stepx) if stepx else 300
        # start after first uppercase heading on page 0
        heads=[l for l in L if l['p']==0 and isupperhead(l['t'])]
        y0=min([h['y'] for h in heads]) if heads else 150
        cand=[l for l in L if l['x']<colx-15 and (l['p']>0 or l['y']>=y0)]
        cand.sort(key=lambda l:(l['p'],l['y']))
        items=[];prev=None
        for l in cand:
            s=l['t'].strip()
            if not s or SKIP.match(s): prev=None; continue
            if isupperhead(s) and not re.search(r'\d',s): prev=None; continue
            if re.match(r'^\d+\.\s',s): continue
            cont = prev is not None and l['p']==prev['p'] and (l['y']-prev['y2'])<6 and (s[0].islower() or s[0] in '(,&' or re.search(r'(,|\band|\bor|\bcut|\(|-)$',prev['t'].strip()))
            if cont and items: items[-1]=items[-1]+' '+s
            else: items.append(s)
            prev=l
        items=[re.sub(r'\s+',' ',i).strip(' ,') for i in items]
        items=[i for i in items if len(i)>2 and not i.lower().startswith('from ')]
        res[slug]={"title":title,"category":cat,"ingredients":items}
        report.append((slug,len(items)))
json.dump({"generated":"2026-12-06","source":"recipes/*.pdf via pdftotext","recipes":res},open('family/ingredients.json','w'),indent=1,ensure_ascii=False)
for s,n in report: print(n,s)

# Post-clean: drop sub-headings/equipment and re-join one-word wraps.
J=json.load(open('family/ingredients.json')); d=J['recipes']
for s_,r in d.items():
    out=[]
    for i in r['ingredients']:
        if re.match(r'^SEASONING #',i,re.I) or i.lower() in ('trivet',): continue
        if out and ' ' not in i and not re.search(r'\d',i) and i[0].isupper() and len(i)<12 and not out[-1].endswith(','):
            out[-1]+=' '+i; continue
        out.append(i)
    r['ingredients']=out
for s_,r in d.items():
    if not r['ingredients'] and s_.endswith('-original-2015') and s_[:-14] in d:
        r['ingredients']=list(d[s_[:-14]]['ingredients'])
        r['note']='Scanned card with no text layer; ingredients copied from the newer card.'
J['note']='Keyed by recipe slug (PDF filename in recipes/ and 2nd field in recipes/manifest.json).'
json.dump(J,open('family/ingredients.json','w'),indent=1,ensure_ascii=False)
