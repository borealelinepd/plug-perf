# 7.8.1 (has witness list) + the 7.8.2 formula changes (Collars D counter, offset-page lookups)
# usage: python3 patch-7.8.2.py out.xlsx <unzipped 7.8.1> <unzipped Bob 7.8.2> <7.8.1.xlsx>
import sys,re,os,shutil,zipfile
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from xl import sheetmap
OLD,NEW,SRCZIP,OUT=sys.argv[2],sys.argv[3],sys.argv[4],sys.argv[1]
W='/tmp/patch782';shutil.rmtree(W,ignore_errors=True);shutil.copytree(OLD,W)
so,sn=dict(sheetmap(OLD)),dict(sheetmap(NEW))
assert so==sn
# Collars D counter
p=W+'/'+so['Collars'];x=open(p).read()
x,n=re.subn(r'IF\(E:E=1,0,D(\d+)\+1\)',lambda m:f'IF(E{int(m.group(1))+1}=1,0,D{m.group(1)}+1)',x);print('collars formulas',n)
open(p,'w').write(x)
CELL=lambda ref:re.compile(r'<c r="%s"(?:\s[^>]*)?(?:/>|>.*?</c>)'%ref,re.S)
cnt=0
for name,path in so.items():
    if not re.fullmatch(r'\d+I\d+',name):continue
    xo=open(W+'/'+path).read();xn=open(NEW+'/'+path).read()
    refs=[f'{c}{r}' for c in 'CM' for r in range(7,32)]+['U4','V4']
    for ref in refs:
        mn=CELL(ref).search(xn);mo=CELL(ref).search(xo)
        assert mn,(name,ref)
        new=re.sub(r'<v>[^<]*</v>|<v/>','',mn.group(0))
        new=re.sub(r'\ss="\d+"','',new)
        if mo:
            s=re.search(r'\ss="\d+"',mo.group(0).split('>')[0])
            if s:new=new.replace(f'<c r="{ref}"',f'<c r="{ref}"{s.group(0)}',1)
            xo=xo[:mo.start()]+new+xo[mo.end():]
        else:
            # insert in column order within row
            r=re.search(r'\d+',ref).group(0);rm=re.search(r'<row r="%s"[^>]*>(.*?)</row>'%r,xo,re.S)
            col=ref[:-len(r)];colnum=lambda s:sum((ord(ch)-64)*26**i for i,ch in enumerate(reversed(s)))
            pos=None
            for cm in re.finditer(r'<c r="([A-Z]+)%s"'%r,rm.group(1)):
                if colnum(cm.group(1))>colnum(col):pos=rm.start(1)+cm.start();break
            if pos is None:pos=rm.end(1)
            xo=xo[:pos]+new+xo[pos:]
        cnt+=1
    # no shared-formula children left pointing at a removed master
    for si in set(re.findall(r'<f t="shared"[^>]*si="(\d+)"',xo)):
        assert re.search(r'<f t="shared"[^>]*ref="[^"]+"[^>]*si="%s"|<f t="shared"[^>]*si="%s"[^>]*ref='%(si,si),xo),(name,si)
    open(W+'/'+path,'w').write(xo)
print('offset cells',cnt)
# drop calcChain (cells changed); Excel rebuilds it
ct=open(W+'/[Content_Types].xml').read();ct=re.sub(r'<Override[^>]*calcChain[^>]*/>','',ct);open(W+'/[Content_Types].xml','w').write(ct)
r=open(W+'/xl/_rels/workbook.xml.rels').read();r=re.sub(r'<Relationship[^>]*calcChain[^>]*/>','',r);open(W+'/xl/_rels/workbook.xml.rels','w').write(r)
if os.path.exists(W+'/xl/calcChain.xml'):os.remove(W+'/xl/calcChain.xml')
order=[n for n in zipfile.ZipFile(SRCZIP).namelist() if n!='xl/calcChain.xml']
with zipfile.ZipFile(OUT,'w',zipfile.ZIP_DEFLATED) as z:
    for n in order:z.write(W+'/'+n,n)
print('wrote',OUT)
