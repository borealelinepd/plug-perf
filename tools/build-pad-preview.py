"""Build a single-file pad.html (scripts inlined) so it works from a double-click. Usage: python3 tools/build-pad-preview.py OUT.html"""
import re,sys,os
d=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
h=open(os.path.join(d,'pad.html'),encoding='utf-8').read()
def inl(m):
    js=open(os.path.join(d,m.group(1).split('?')[0]),encoding='utf-8').read().replace('</script','<\\/script')
    return '<script>\n'+js+'\n</script>'
h=re.sub(r'<script src="([^"]+)"></script>',inl,h)
h=h.replace('<link rel="icon" href="icon-192.png">','')
open(sys.argv[1],'w',encoding='utf-8').write(h)
