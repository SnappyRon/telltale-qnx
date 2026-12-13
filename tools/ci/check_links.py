import os, re, sys, unicodedata
root = sys.argv[1]; files = sys.argv[2:]
def slug(h):
    h = re.sub(r'`|\*|_(?=\w)|(?<=\w)_', lambda m: '' if m.group(0) in '`*' else m.group(0), h)
    h = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', h).strip().lower()
    h = ''.join(c for c in h if c.isalnum() or c in ' -_')
    return h.replace(' ', '-')
def anchors(path):
    out=set(); counts={}; incode=False
    for line in open(path, encoding='utf-8'):
        if line.startswith('```'): incode = not incode; continue
        if incode: continue
        m = re.match(r'^(#{1,6})\s+(.*?)\s*#*\s*$', line)
        if m:
            s = slug(m.group(2)); n = counts.get(s,0); counts[s]=n+1
            out.add(s if n==0 else f'{s}-{n}')
        for a in re.findall(r'<a\s+(?:name|id)="([^"]+)"', line): out.add(a)
    return out
bad=0
for f in files:
    p=os.path.join(root,f); incode=False
    for i,line in enumerate(open(p,encoding='utf-8'),1):
        if line.startswith('```'): incode=not incode; continue
        if incode: continue
        for t in re.findall(r'\]\(([^)\s]+)\)', line):
            if re.match(r'https?:|mailto:', t): continue
            path_, _, frag = t.partition('#')
            tgt = os.path.normpath(os.path.join(os.path.dirname(p), path_)) if path_ else p
            if not os.path.exists(tgt): print(f'MISSING {f}:{i} -> {t}'); bad+=1; continue
            if frag and not re.match(r'L\d+', frag) and tgt.endswith('.md') and frag not in anchors(tgt):
                print(f'BADANCHOR {f}:{i} -> {t}'); bad+=1
print('broken:', bad); sys.exit(1 if bad else 0)
