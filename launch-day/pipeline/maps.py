import json,math
from shapely.geometry import shape
from shapely.ops import unary_union
d=json.load(open('raw/ca.json')); k=math.cos(math.radians(41.85)); out={}; bb=(-87.95,42.03)
S=300/(0.42*1)  # px per degree lat
names={}
for r in d:
    g=shape(r['the_geom']).simplify(.0009); ps=g.geoms if g.geom_type=='MultiPolygon' else [g]
    out[int(r['area_numbe'])]=''.join('M'+'L'.join(f'{(x-bb[0])*k*S:.1f} {(bb[1]-y)*S:.1f}' for x,y in p.exterior.coords[:-1])+'Z' for p in ps if p.area>1e-6)
print(sum(map(len,out.values()))); json.dump(out,open('areas.json','w'),separators=(',',':'))
xs=[(shape(r['the_geom']).bounds) for r in d]; print((max(b[2] for b in xs)-bb[0])*k*S,(bb[1]-min(b[1] for b in xs))*S)
