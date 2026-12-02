import re
def load_si(base):
    s=open(base+'/xl/sharedStrings.xml').read()
    return re.findall(r'<si>(.*?)</si>',s,re.S)
def normalize(x,si):
    # shared strings -> inline (keep rich runs), drop cached formula values, drop uids
    def cell(m):
        c=m.group(0)
        if re.search(r'\bt="s"',m.group(1)):
            v=re.search(r'<v>(\d+)</v>',c)
            if v:
                c=c.replace(' t="s"',' t="inlineStr"').replace(v.group(0),'<is>'+si[int(v.group(1))]+'</is>')
        if '<f' in c:
            c=re.sub(r'<v>[^<]*</v>|<v/>','',c)
        return c
    x=re.sub(r'<c r="[A-Z]+\d+"([^>]*?)(?<!/)>(?:(?!</c>).)*</c>',cell,x,flags=re.S)
    x=re.sub(r' xr\d*:uid="\{[^}]*\}"','',x)
    return x
TOK=re.compile(r'(\d+)')
def extrap(a,b,steps):
    """a = item at n-2, b = item at n; return item at n+2*steps (linear in every number)"""
    ta,tb=TOK.split(a),TOK.split(b)
    if len(ta)!=len(tb):return None
    out=[]
    for i,(p,q) in enumerate(zip(ta,tb)):
        if i%2==0:
            if p!=q:return None
            out.append(q)
        else:
            d=int(q)-int(p);out.append(str(int(q)+d*steps))
    return ''.join(out)
GUID=re.compile(r'\{[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\}')
def colnum(c):
    n=0
    for ch in c:n=n*26+ord(ch)-64
    return n
def shift_sheet(x,d,blk=13,npblk=14):
    def de(m):
        col,row=m.group(2),int(m.group(4))
        if row<=5:return m.group(0)
        if colnum(col)>10:return m.group(0)   # K.. on Data Entry = fixed lists (acid, emails)
        sh=npblk if 7<=colnum(col)<=10 else blk
        return f"{m.group(1)}{col}{m.group(3)}{row+sh*d}"
    x=re.sub(r"'Stage (\d+)'",lambda m:f"'Stage {int(m[1])+d}'",x)
    x=re.sub(r"'(\d+)I(\d+)'",lambda m:f"'{int(m[1])+d}I{int(m[2])+d}'",x)
    # Data Entry cell refs, including the second half of a range
    def deref(m):
        body=re.sub(r"(\$?)([A-Z]{1,2})(\$?)(\d+)",de,m.group(2))
        return m.group(1)+body
    x=re.sub(r"('Data Entry'!)(\$?[A-Z]{1,2}\$?\d+(?::\$?[A-Z]{1,2}\$?\d+)?)",deref,x)
    x=re.sub(r"(>|display=\")Stage (\d+)(<|\")",lambda m:f"{m[1]}Stage {int(m[2])+d}{m[3]}",x)
    x=re.sub(r"(>|display=\")(\d+)I(\d+)(<|\")",lambda m:f"{m[1]}{int(m[2])+d}I{int(m[3])+d}{m[4]}",x)
    return x
def noguid(x):return GUID.sub('{G}',x)
