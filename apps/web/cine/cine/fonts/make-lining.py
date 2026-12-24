# Remaps Playfair Display's digits to its lining figures (GSUB 'lnum') so canvas text shows lining numerals.
# Run once; rewrites the bundled Playfair files in place. uv run --with fonttools --with brotli python make-lining.py
import glob
from fontTools.ttLib import TTFont
for f in sorted(glob.glob('playfair-display-*.woff*')):
    t = TTFont(f); gsub = t['GSUB'].table
    idx = [i for fr in gsub.FeatureList.FeatureRecord if fr.FeatureTag == 'lnum' for i in fr.Feature.LookupListIndex]
    sub = {}
    for i in idx:
        for st in gsub.LookupList.Lookup[i].SubTable:
            st = getattr(st, 'ExtSubTable', st)
            if hasattr(st, 'mapping'): sub.update(st.mapping)
    n = 0
    for cm in t['cmap'].tables:
        for ch in '0123456789':
            g = cm.cmap.get(ord(ch))
            if g in sub and cm.cmap[ord(ch)] != sub[g]: cm.cmap[ord(ch)] = sub[g]; n += 1
    t.flavor = 'woff2' if f.endswith('woff2') else 'woff'
    t.save(f); print(f, 'remapped', n)
