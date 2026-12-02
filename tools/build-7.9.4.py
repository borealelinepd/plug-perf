import sys,os,re,shutil,uuid,zipfile
sys.path.insert(0,'/tmp/w794')
from xl import sheetmap
from extra import load_si,normalize,shift_sheet,GUID
SRC,OUT=sys.argv[1],sys.argv[2]
NEW_ST=120; NCOL=1000; NMK=15
W='/tmp/w794/work';shutil.rmtree(W,ignore_errors=True);os.makedirs(W)
z=zipfile.ZipFile(SRC);z.extractall(W);order=z.namelist()
P=lambda p:os.path.join(W,p)
rd=lambda p:open(P(p),encoding='utf-8').read()
def wr(p,s):
    os.makedirs(os.path.dirname(P(p)),exist_ok=True);open(P(p),'w',encoding='utf-8').write(s)
    if p not in order:order.append(p)
def cp(a,b):
    shutil.copy(P(a),P(b))
    if b not in order:order.append(b)
newguid=lambda m:'{'+str(uuid.uuid4()).upper()+'}'
# new GUIDs only for id / uid attributes — never for ext uri="{…}" (those name Excel features, e.g. the cross-sheet colour rules)
regen=lambda x:re.sub(r'((?:\bid|uid)=")\{[0-9A-Fa-f-]{36}\}(")',lambda m:m.group(1)+newguid(m)+m.group(2),x)
si=load_si(W)
sm=sheetmap(W);path=dict(sm);names=[n for n,_ in sm]
relsOf=lambda p:p.replace('worksheets/','worksheets/_rels/')+'.rels'
def rels(p):
    f=relsOf(p);return dict((a,b) for a,b in re.findall(r'Id="(rId\d+)"[^>]*Target="([^"]+)"',open(P(f)).read())) if os.path.exists(P(f)) else {}
def mx(pat,where):
    return max([int(x) for x in re.findall(pat,where)] or [0])
allxml=' '.join(order)
nsheet=mx(r'worksheets/sheet(\d+)\.xml',allxml); ntab=mx(r'tables/table(\d+)\.xml',allxml)
ncom=mx(r'comments(\d+)\.xml',allxml); nvml=mx(r'vmlDrawing(\d+)\.vml',allxml); nprn=mx(r'printerSettings(\d+)\.bin',allxml)
tabids=[int(x) for f in order if f.startswith('xl/tables/') for x in re.findall(r'<table [^>]*?\bid="(\d+)"',rd(f))]
ntabid=max(tabids)
vmlids=[int(x) for f in order if f.endswith('.vml') for x in re.findall(r'data="(\d+)',open(P(f),encoding='latin-1').read())]
nidmap=max(vmlids)
wb=rd('xl/workbook.xml');wbrels=rd('xl/_rels/workbook.xml.rels');ct=rd('[Content_Types].xml')
nsid=mx(r'sheetId="(\d+)"',wb);nrid=mx(r'Id="rId(\d+)"',wbrels)
codes=[int(x) for f in order if f.startswith('xl/worksheets/sheet') for x in re.findall(r'codeName="Sheet(\d+)"',rd(f)[:3000])]
ncode=max(codes)
added=[]   # (name, path) in insertion groups
def setcode(x):
    global ncode;ncode+=1
    return re.sub(r'codeName="[^"]*"',f'codeName="Sheet{ncode}"',x,count=1)
def add_sheet(name,xml,base_path,with_parts):
    """write a new worksheet copied from base_path's parts"""
    global nsheet,ntab,ncom,nvml,nprn,ntabid,nidmap
    nsheet+=1;p=f'xl/worksheets/sheet{nsheet}.xml';wr(p,xml)
    br=rels(base_path);out=[]
    for rid,t in br.items():
        if 'printerSettings' in t:
            nprn+=1;cp('xl/printerSettings/'+os.path.basename(t),f'xl/printerSettings/printerSettings{nprn}.bin');out.append((rid,'printerSettings',f'../printerSettings/printerSettings{nprn}.bin'))
        elif 'tables/' in t:
            ntab+=1;ntabid+=1;tx=rd('xl/tables/'+os.path.basename(t))
            tx=re.sub(r'(<table [^>]*?\bid=")\d+"',lambda m:m.group(1)+str(ntabid)+'"',tx,count=1)
            tx=re.sub(r'name="Table\d+" displayName="Table\d+"',f'name="Table{ntabid}" displayName="Table{ntabid}"',tx,count=1)
            wr(f'xl/tables/table{ntab}.xml',regen(tx));out.append((rid,'table',f'../tables/table{ntab}.xml'))
        elif 'vmlDrawing' in t:
            nvml+=1;nidmap+=1;v=open(P('xl/drawings/'+os.path.basename(t)),encoding='latin-1').read()
            old=int(re.search(r'data="(\d+)',v).group(1))
            v=re.sub(r'data="\d+"',f'data="{nidmap}"',v)
            v=re.sub(r'_x0000_s(\d+)',lambda m:f'_x0000_s{int(m.group(1))-old*1024+nidmap*1024}',v)
            open(P(f'xl/drawings/vmlDrawing{nvml}.vml'),'w',encoding='latin-1').write(v);order.append(f'xl/drawings/vmlDrawing{nvml}.vml')
            out.append((rid,'vmlDrawing',f'../drawings/vmlDrawing{nvml}.vml'))
        elif 'comments' in t:
            ncom+=1;wr(f'xl/comments{ncom}.xml',regen(rd('xl/'+os.path.basename(t))));out.append((rid,'comments',f'../comments{ncom}.xml'))
    T='http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
    if out:
        wr(relsOf(p),'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+''.join(f'<Relationship Id="{r}" Type="{T}{k}" Target="{t}"/>' for r,k,t in out)+'</Relationships>')
    return p
def prep(base,d):
    x=normalize(rd(path[base]),si);x=shift_sheet(x,d);x=regen(x);return setcode(x)
# ---------- Stage 100 becomes a regular stage (gets the "Next Offsets" link); stages 101-120 ----------
x100=normalize(rd(path['Stage 98']),si);x100=regen(shift_sheet(x100,2))
code100=re.search(r'codeName="([^"]*)"',rd(path['Stage 100'])).group(1)
x100=re.sub(r'codeName="[^"]*"',f'codeName="{code100}"',x100,count=1)
assert rels(path['Stage 98']).keys()==rels(path['Stage 100']).keys()
wr(path['Stage 100'],x100)
newStages=[]
for k in range(101,NEW_ST+1):
    base='Stage 98' if k%2==0 else 'Stage 97';d=k-int(base.split()[1])
    x=prep(base,d)
    if k==NEW_ST:   # last stage: no "Next Offsets" link (as Stage 100 had)
        x=re.sub(r'<c r="I44"([^>]*?)(?<!/)>.*?</c>',lambda m:'<c r="I44"'+re.sub(r'\s*t="\w+"','',m.group(1))+'/>',x,count=1,flags=re.S)
        x=re.sub(r'<c r="K44"[^>]*?(?<!/)>.*?</c>','<c r="K44" s="169"/>',x,count=1,flags=re.S)
        x=re.sub(r'<hyperlink ref="K44"[^>]*/>','',x)
    newStages.append((f'Stage {k}',add_sheet(f'Stage {k}',x,path[base],True)))
newPairs=[]
for k in range(101,NEW_ST+1,2):
    x=prep('99I100',k-99)
    newPairs.append((f'{k}I{k+1}',add_sheet(f'{k}I{k+1}',x,path['99I100'],True)))
# ---------- workbook.xml: insert sheets, fix localSheetIds, defined names ----------
sheets=re.findall(r'<sheet [^>]*/>',wb)
i100=names.index('Stage 100');ilast=names.index('99I100')
newEntries=[]
def entry(n,p):
    global nsid,nrid;nsid+=1;nrid+=1
    newEntries.append((f'rId{nrid}',p))
    return f'<sheet name="{n}" sheetId="{nsid}" r:id="rId{nrid}"/>'
ins1=[entry(n,p) for n,p in newStages];ins2=[entry(n,p) for n,p in newPairs]
newsheets=sheets[:i100+1]+ins1+sheets[i100+1:ilast+1]+ins2+sheets[ilast+1:]
wb=wb.replace(''.join(sheets),''.join(newsheets))
assert ''.join(newsheets) in wb
n1=len(ins1)
def remap(i):
    i=int(i)
    if i>i100:i+=n1
    if i>ilast+n1:i+=len(ins2)
    return i
wb=re.sub(r'localSheetId="(\d+)"',lambda m:f'localSheetId="{remap(m.group(1))}"',wb)
newnames=[n for n,_ in newStages]+[n for n,_ in newPairs]
order_names=[re.search(r'name="([^"]+)"',s).group(1) for s in newsheets]
dn=[]
for n in newnames:
    idx=order_names.index(n)
    if n.startswith('Stage '):
        dn.append(f'<definedName name="_xlnm._FilterDatabase" localSheetId="{idx}" hidden="1">\'{n}\'!$A$7:$A$44</definedName>')
        dn.append(f'<definedName name="_xlnm.Print_Area" localSheetId="{idx}">\'{n}\'!$A$1:$O$43</definedName>')
    else:
        dn.append(f'<definedName name="_xlnm._FilterDatabase" localSheetId="{idx}" hidden="1">\'{n}\'!$A$1:$A$23</definedName>')
for k in range(101,NEW_ST+1):
    dn.append(f'<definedName name="_Stage{k}">\'Data Entry\'!$C${6+13*(k-1)}</definedName>')
wb=wb.replace('</definedNames>',''.join(dn)+'</definedNames>')
LASTDE=6+13*NEW_ST-1; LASTNP=6+14*NEW_ST-1   # last Data Entry block row, last notepad row
wb=wb.replace("'Data Entry'!$I$5:$I$1405",f"'Data Entry'!$I$5:$I${LASTNP}")
wb=wb.replace('Collars!$D$4:$D$799',f'Collars!$D$4:$D${3+NCOL}').replace('Collars!$B$4:$B$799',f'Collars!$B$4:$B${3+NCOL}')
wb=re.sub(r'<calcPr[^>]*/>','<calcPr calcId="191029" fullCalcOnLoad="1"/>',wb)
wr('xl/workbook.xml',wb)
T='http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet'
wbrels=wbrels.replace('</Relationships>',''.join(f'<Relationship Id="{r}" Type="{T}" Target="{p[3:]}"/>' for r,p in newEntries)+'</Relationships>')
wbrels=re.sub(r'<Relationship [^>]*calcChain[^>]*/>','',wbrels);wr('xl/_rels/workbook.xml.rels',wbrels)
# content types
add=''
for f in order:
    if f.startswith('xl/worksheets/sheet') and f.endswith('.xml') and f'PartName="/{f}"' not in ct:add+=f'<Override PartName="/{f}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    if f.startswith('xl/tables/') and f'PartName="/{f}"' not in ct:add+=f'<Override PartName="/{f}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/>'
    if re.match(r'xl/comments\d+\.xml$',f) and f'PartName="/{f}"' not in ct:add+=f'<Override PartName="/{f}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/>'
ct=re.sub(r'<Override PartName="/xl/calcChain.xml"[^>]*/>','',ct).replace('</Types>',add+'</Types>');wr('[Content_Types].xml',ct)
if 'xl/calcChain.xml' in order:order.remove('xl/calcChain.xml');os.remove(P('xl/calcChain.xml'))
# docProps/app.xml: drop the cached sheet list (Excel rebuilds it)
a=rd('docProps/app.xml');a=re.sub(r'<HeadingPairs>.*?</HeadingPairs>|<TitlesOfParts>.*?</TitlesOfParts>','',a,flags=re.S);wr('docProps/app.xml',a)
# ---------- Blaster totals & table formulas: Stage 1:Stage 120 ----------
for f in order:
    if f.endswith('.xml') and (f.startswith('xl/worksheets/') or f.startswith('xl/tables/')):
        s=rd(f)
        if 'Stage 1:Stage 100' in s:wr(f,s.replace("'Stage 1:Stage 100'",f"'Stage 1:Stage {NEW_ST}'"))
import json;json.dump({'order':order,'path':path,'LASTDE':LASTDE,'LASTNP':LASTNP},open('/tmp/w794/state.json','w'))
print('sheets',len(newsheets),'new',len(newnames))
# =================== part 2 ===================
from extra import colnum
def colname(n):
    s=''
    while n:n,r=divmod(n-1,26);s=chr(65+r)+s
    return s
REF=re.compile(r"(?<![A-Za-z_\d.!])((?:'[^']+'|[A-Za-z_][\w ]*)!)?(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(A-Za-z_])")
def map_refs(f,fn):
    parts=re.split(r'("[^"]*")',f)
    return ''.join(p if i%2 else REF.sub(fn,p) for i,p in enumerate(parts))
def shift_shared(f,dr,dc):
    def g(m):
        sh,dc1,c,dr1,r=m.groups();c2=c if dc1 else colname(colnum(c)+dc);r2=r if dr1 else str(int(r)+dr)
        return f"{sh or ''}{dc1}{c2}{dr1}{r2}"
    return map_refs(f,g)
def stage_shift(f,j,sheet_ok=lambda sh:sh in (None,"'Data Entry'!")):
    def g(m):
        sh,dc1,c,dr1,r=m.groups()
        if not sheet_ok(sh) or int(r)<=5 or colnum(c)>10:return m.group(0)
        step=14 if colnum(c)>=7 else 13
        return f"{sh or ''}{dc1}{c}{dr1}{int(r)+step*j}"
    return map_refs(f,g)
def parse_rows(x):
    rows={}
    for m in re.finditer(r'<row r="(\d+)"([^>]*?)(?:/>|>(.*?)</row>)',x,re.S):
        cells=[(c.group(1),c.group(0)) for c in re.finditer(r'<c r="([A-Z]+)\d+"[^>]*?(?:/>|>.*?</c>)',m.group(3) or '',re.S)]
        rows[int(m.group(1))]=(m.group(2),cells)
    return rows
def masters(x):
    ms={}
    for c in re.finditer(r'<c r="([A-Z]+)(\d+)"[^>]*?>(?:(?!</c>).)*?<f t="shared" ref="[^"]*" si="(\d+)"[^>]*>(.*?)</f>',x,re.S):
        ms[c.group(3)]=(colnum(c.group(1)),int(c.group(2)),c.group(4))
    return ms
def cell_formula(cx,col,row,ms):
    f=re.search(r'<f([^>]*)>(.*?)</f>|<f([^>]*)/>',cx,re.S)
    if not f:return None
    attrs=f.group(1) if f.group(1) is not None else f.group(3)
    si_=re.search(r'si="(\d+)"',attrs or '')
    if si_ and 't="shared"' in attrs:
        mc,mr,mf=ms[si_.group(1)];return shift_shared(mf,row-mr,colnum(col)-mc)
    return f.group(2)
def make_cell(cx,col,row,newf=None,newv=None,inline=None):
    s=re.search(r'\ss="(\d+)"',cx);s=f' s="{s.group(1)}"' if s else ''
    ref=f'{col}{row}'
    if newf is not None:return f'<c r="{ref}"{s}><f>{newf}</f></c>'
    if inline is not None:return f'<c r="{ref}"{s} t="inlineStr"><is>{inline}</is></c>'
    if newv is not None:return f'<c r="{ref}"{s}><v>{newv}</v></c>'
    return f'<c r="{ref}"{s}/>'
def derive(cx,col,srow,nrow,j,ms,valrule):
    f=cell_formula(cx,col,srow,ms)
    if f is not None:return make_cell(cx,col,nrow,newf=stage_shift(f,j))
    t=re.search(r'\st="(\w+)"',cx);v=re.search(r'<v>(.*?)</v>',cx)
    if t and t.group(1)=='s':
        txt=si[int(v.group(1))];plain=re.sub(r'<[^>]+>','',txt)
        if re.fullmatch(r'\s*Plug\s*\d+\s*',plain):txt=re.sub(r'(\d+)(\s*</t>)(?!.*\d)',lambda m:str(int(m.group(1))+j)+m.group(2),txt,count=1,flags=re.S)
        return make_cell(cx,col,nrow,inline=txt)
    if t and t.group(1)=='inlineStr':
        return make_cell(cx,col,nrow,inline=re.search(r'<is>(.*?)</is>',cx,re.S).group(1))
    if v:return make_cell(cx,col,nrow,newv=valrule(col,float(v.group(1)),j))
    return make_cell(cx,col,nrow)
def rowxml(r,attrs,cells):
    cells=sorted(cells,key=lambda c:colnum(c[0]))
    attrs=re.sub(r'\s*spans="[^"]*"','',attrs)
    return f'<row r="{r}"{attrs}>'+''.join(c for _,c in cells)+'</row>'
num=lambda v:str(int(v)) if float(v).is_integer() else repr(v)
# ---------- Data Entry: stages 101-120 (A–F blocks of 13 rows) and Notepad lines (G–J blocks of 14 rows) ----------
dep=path['Data Entry'];x=rd(dep);ms=masters(x);rows=parse_rows(x)
def vr(col,v,j):
    if col=='A':return num(v+13*j)
    if col=='H':return num(v+j)
    return num(v)
SRC_ST=99
for k in range(101,NEW_ST+1):
    j=k-SRC_ST
    for o in range(13):
        sr=6+13*(SRC_ST-1)+o;nr=sr+13*j
        sattr,scells=rows[sr];attr,cells=rows.get(nr,(sattr,[]))
        keep=[c for c in cells if colnum(c[0])>6 and not (c[0] in 'BD' )]
        new=[(c,derive(cx,c,sr,nr,j,ms,vr)) for c,cx in scells if colnum(c)<=6]
        rows[nr]=(sattr if nr not in rows or True else attr,[*new,*[c for c in cells if colnum(c[0])>6]])
    for o in range(14):
        sr=6+14*(SRC_ST-1)+o;nr=sr+14*j
        sattr,scells=rows[sr]
        attr,cells=rows.get(nr,(sattr,[]))
        cells=[c for c in cells if not 7<=colnum(c[0])<=10]
        new=[(c,derive(cx,c,sr,nr,j,ms,vr)) for c,cx in scells if 7<=colnum(c)<=10]
        if not any(colnum(c[0])<=6 for c in cells):cells+= [('B',f'<c r="B{nr}" s="68"/>'),('D',f'<c r="D{nr}" s="68"/>')]
        rows[nr]=(attr if nr<=LASTDE else re.sub(r'\s*(ht|customHeight|thickBot)="[^"]*"','',sattr),cells+new)
body=''.join(rowxml(r,*rows[r]) for r in sorted(rows))
x=re.sub(r'<sheetData>.*</sheetData>','<sheetData>'+body+'</sheetData>',x,flags=re.S)
x=re.sub(r'<dimension ref="[^"]*"/>',f'<dimension ref="A1:V{max(LASTNP,2463)}"/>',x)
x=x.replace('<autoFilter ref="I5:I1405"',f'<autoFilter ref="I5:I{LASTNP}"')
ext=' '.join(f'E{7+13*(k-1)}:E{18+13*(k-1)}' for k in range(101,NEW_ST+1))
x=x.replace('sqref="E7:E18 E1294:E1305 ',f'sqref="E7:E18 E1294:E1305 {ext} ')
assert ext in x
wr(dep,x)
for rid,t in rels(dep).items():
    if 'tables/' in t:
        tp='xl/tables/'+os.path.basename(t);s=rd(tp)
        if 'Perf_Entry' in s:wr(tp,s.replace('ref="A5:D1305"',f'ref="A5:D{LASTDE}"'))
print('data entry rows',max(rows))
# =================== part 3: Collars (1000 collars, 15 markers), Deviation, marker slots ===================
cpth=path['Collars'];x=rd(cpth);rows=parse_rows(x)
LASTC=3+NCOL; NP0=4+NMK; NPLAST=NP0+NCOL-1   # notepad: markers rows 4..18, collars rows 19..1018
def sc(r,col,default):
    if r in rows:
        for c,cx in rows[r][1]:
            if c==col:
                m=re.search(r'\ss="(\d+)"',cx);return m.group(1) if m else None
    return default
def C(ref,s,inner='',t=None):
    return f'<c r="{ref}"'+(f' s="{s}"' if s else '')+(f' t="{t}"' if t else '')+(f'>{inner}</c>' if inner else '/>')
ss=lambda txt:f'<is><t>{txt}</t></is>'
for r in range(4,max(NPLAST,LASTC)+1):
    attr,cells=rows.get(r,(' x14ac:dyDescent="0.3"',[]))
    cells=[c for c in cells if colnum(c[0])>13]   # keep N.. (deviation box and borders)
    if r>799 and r<=LASTC and not cells:cells=[(c,C(f'{c}{r}','31')) for c in 'NOPQR']
    new=[]
    if r<=LASTC:
        new+= [('A',C(f'A{r}','230',ss('Collar'),'inlineStr')),('B',C(f'B{r}','228')),('C',C(f'C{r}',sc(r,'C','31'))),
               ('D',C(f'D{r}','226',f'<f>IF(E:E=1,0,D{r-1}+1)</f>' if r>4 else '')),('E',C(f'E{r}','30',f'<f>IF(F{r}&lt;8,1,0)</f>' if r>4 else '')),
               ('F',C(f'F{r}','124',f'<f>B{r+1}-B{r}</f>')),('G',C(f'G{r}','57'))]
    if r<NP0:
        i=r-4;new+=[('H',C(f'H{r}','124',ss('open'),'inlineStr')),('I',C(f'I{r}','124',ss('BHASH'),'inlineStr')),('J',C(f'J{r}','124',f'<f>M{4+2*i}</f>')),('K',C(f'K{r}','124',f'<f>M{5+2*i}</f>'))]
    elif r<=NPLAST:
        b=r-NP0+4;new+=[('H',C(f'H{r}','124',ss('open'),'inlineStr')),('I',C(f'I{r}','124',ss('FHASH'),'inlineStr')),('J',C(f'J{r}','231',f'<f>B{b}-0.1</f>')),('K',C(f'K{r}','231',f'<f>B{b}+0.1</f>'))]
    if r<4+2*NMK:
        top=(r-4)%2==0;n=(r-4)//2+1
        new+=[('L',C(f'L{r}','304',ss(f'Marker {n}'),'inlineStr') if top else C(f'L{r}','305')),('M',C(f'M{r}','303' if top else '233'))]
    else:new+=[('L',C(f'L{r}','232')),('M',C(f'M{r}','31'))]
    rows[r]=(attr,cells+new)
body=''.join(rowxml(r,*rows[r]) for r in sorted(rows))
x=re.sub(r'<sheetData>.*</sheetData>','<sheetData>'+body+'</sheetData>',x,flags=re.S)
x=re.sub(r'<dimension ref="[^"]*"/>',f'<dimension ref="A1:T{max(NPLAST,LASTC)}"/>',x)
x=x.replace('<conditionalFormatting sqref="F4:F799">',f'<conditionalFormatting sqref="F4:F{LASTC}">')
x=x.replace('COUNTIF(B4:B799,"&gt;-20")',f'COUNTIF(B4:B{LASTC},"&gt;-20")')
assert f'B4:B{LASTC}' in x
wr(cpth,x)
for rid,t in rels(cpth).items():
    if 'tables/' in t:
        tp='xl/tables/'+os.path.basename(t);s=rd(tp);wr(tp,s.replace('ref="B3:B799"',f'ref="B3:B{LASTC}"'))
# Deviation: one marker line per marker
dp=path['Deviation'];x=rd(dp)
r11=re.search(r'<row r="11"[^>]*>.*?</row>',x,re.S).group(0)
extra=''
for n in range(10,NMK+1):
    rr=n+2;extra+=re.sub(r'r="([A-Z])11"',lambda m:f'r="{m.group(1)}{rr}"',r11).replace('<row r="11"',f'<row r="{rr}"').replace('<f>Collars!M20</f>',f'<f>Collars!M{4+2*(n-1)}</f>')
x=x.replace(r11,r11+extra).replace('<dimension ref="A1:C11"/>',f'<dimension ref="A1:C{NMK+2}"/>');x=re.sub(r'<v>[^<]*</v>','',x) if False else x
wr(dp,x)
# Offset pages: 10 marker slots; with more than 10 markers above the plug, show the 10 deepest of them
def slot(k,plug):
    R='Collars!$M$4:$M$'+str(3+2*NMK)
    o=f'MAX(0,SUMPRODUCT((MOD(ROW({R}),2)=0)*({R}&lt;&gt;"")*({R}&lt;{plug}))-10)'
    ix=f'INDEX({R},2*({o}+{k})-1)'
    return f'IFERROR(IF(AND({ix}&lt;&gt;"",{ix}&lt;{plug}),{ix},""),"")'
for n,p in sm+newPairs:
    if not re.fullmatch(r'\d+I\d+',n):continue
    p=path.get(n,p);x=rd(p)
    for blk,cols,plug in ((0,'EFGHI','F9'),(1,'OPQRS','P9')):
        for k in range(10):
            ref=f'{cols[k%5]}{4+k//5}'
            def rep(m):
                s=re.search(r'\ss="(\d+)"',m.group(0));return f'<c r="{ref}"'+(f' s="{s.group(1)}"' if s else '')+f'><f>{slot(k+1,plug)}</f></c>'
            x,c=re.subn(r'<c r="%s"[^>]*?(?:/>|>.*?</c>)'%ref,rep,x,count=1,flags=re.S)
            assert c==1,(n,ref)
    wr(p,x)
# ---------- write ----------
with zipfile.ZipFile(OUT,'w',zipfile.ZIP_DEFLATED) as zo:
    for f in order:
        if os.path.exists(P(f)):zo.write(P(f),f)
print('written',OUT)
