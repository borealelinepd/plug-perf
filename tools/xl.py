import re,html
def sheetmap(base):
    wb=open(base+'/xl/workbook.xml').read();rels=open(base+'/xl/_rels/workbook.xml.rels').read()
    tg={};[tg.__setitem__(a,b) for a,b in re.findall(r'Id="(rId\d+)"[^>]*Target="([^"]+)"',rels)];[tg.__setitem__(a,b) for b,a in re.findall(r'Target="([^"]+)"[^>]*Id="(rId\d+)"',rels)]
    return [(n,'xl/'+tg[r]) for n,r in re.findall(r'<sheet name="([^"]+)"[^>]*r:id="(rId\d+)"',wb)]
def sst(base):
    return [re.sub(r'<rPh.*?</rPh>|<[^>]+>','',x) for x in re.findall(r'<si>(.*?)</si>',open(base+'/xl/sharedStrings.xml').read(),re.S)]
def cells(base,path,ss):
    x=open(base+'/'+path).read();out=[]
    for c in re.finditer(r'<c r="([A-Z]+\d+)"([^>]*?)(?:/>|>(.*?)</c>)',x,re.S):
        r,a,b=c.groups();b=b or ''
        f=re.search(r'<f([^>]*)>(.*?)</f>|<f([^>]*)/>',b,re.S);v=re.search(r'<v>(.*?)</v>',b)
        val=v.group(1) if v else None
        if 't="s"' in a and val is not None: val=ss[int(val)]
        fs=None
        if f: fs=(f.group(1) or f.group(3) or '')+' :: '+html.unescape(f.group(2) or '')
        out.append((r,fs,val))
    return out
