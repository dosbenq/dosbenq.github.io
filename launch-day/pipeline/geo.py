import json,numpy as np,glob,pickle,shapely
from shapely.geometry import shape,box,Polygon,MultiPolygon
from shapely.ops import unary_union,transform
from shapely.strtree import STRtree
from export import pack
from graph import P,KX,KY
from net import g,xy,ca
S=.7
def prj(geo): return shapely.transform(shape(geo),lambda c:(c-[-87.68,41.84])*[KX,KY])
def parts(o): return [p for p in (o.geoms if hasattr(o,'geoms') else [o]) if p.geom_type=='Polygon' and p.area>0]
q=lambda a:np.round(np.asarray(a)/S).astype(np.int16)
def rings(ps): # polygon -> [nrings][npts..] xy
    nr=[];n=[];pt=[]
    for p in ps:
        rs=[p.exterior]+[r for r in p.interiors if Polygon(r).area>300]; nr.append(len(rs))
        for r in rs: c=np.array(r.coords)[:-1]; n.append(len(c)); pt.append(c)
    return np.array(nr,np.uint16),np.array(n,np.uint16),q(np.concatenate(pt)).ravel()
B=box(-17500,-22500,19500,22500)
# --- land
city=unary_union([prj(r['the_geom']).buffer(0) for r in json.load(open('raw/city.json'))]).simplify(12)
hy=[prj(r['the_geom']).buffer(0).intersection(B) for r in json.load(open('raw/hydro.json')) if 'the_geom' in r]
lake=[h for h in hy if h.area>5e7]; print('lake',[round(l.area/1e6) for l in lake])
lakeP=[p for l in lake for p in parts(l.simplify(6))]; riv=[p for h in hy if h.area<=5e7 for p in parts(h.simplify(3)) if p.area>2500]
parks=[p for r in json.load(open('raw/parks.json')) if 'the_geom' in r for p in parts(prj(r['the_geom']).buffer(0).simplify(4)) if p.area>2500]
C=json.load(open('raw/ca.json')); ids=[int(r['area_numbe']) for r in C]; cov=shapely.coverage_simplify([prj(r['the_geom']).buffer(0) for r in C],14)
cap=[];cid=[]
for i,o in zip(ids,cov):
    for p in parts(o):
        if p.area>2e4: cap.append(p); cid.append(i)
lab=np.array([max(parts(o),key=lambda p:p.area).representative_point().coords[0] if i!=8 else (0,0) for i,o in zip(ids,cov)])
lab=np.array([ (o.centroid if o.contains(o.centroid) else o.representative_point()).coords[0] for o in cov]); order=np.argsort(ids)
A={}
for k,ps in dict(city=parts(city),lake=lakeP,river=riv,park=parks,area=cap).items():
    a,b,c=rings(ps); A[k+'R'],A[k+'N'],A[k+'P']=a,b,c; print(k,len(ps),len(c)//2)
A['areaId']=np.array(cid,np.uint8); A['label']=q(lab[order]).ravel(); A['areaKm']=np.array([o.area/1e6 for o in np.array(cov,object)[order]],np.float32)
pickle.dump((ids,[c for c in cov]),open('areas.pkl','wb'))
# --- streets (the same edges the cars route on)
G=g['G']; fr=[];to=[];cl=[];dr=[];n=[];pt=[];sec=[]
for a,b,c,d,p,L,nm in G:
    m=shapely.LineString(p).simplify(2.5); c_=np.array(m.coords)[1:-1]; fr.append(a);to.append(b);cl.append(c);dr.append({'B':0,'F':1,'T':2}[d]);n.append(len(c_)); pt.append(c_)
A.update(ef=np.array(fr,np.uint16),et=np.array(to,np.uint16),ec=np.array(cl,np.uint8),ed=np.array(dr,np.uint8),en=np.array(n,np.uint8),ep=q(np.concatenate([p for p in pt if len(p)])).ravel()); print('edges',len(fr),'bend points',len(A['ep'])//2,'max bends',max(n))
nm=[e[6] for e in G]; u=sorted(set(nm)); 
pack('city.bin',A,dict(scale=S))
# --- buildings with real footprints and floors
D=json.load(open('raw/bld.json')); out=[]; LM={}
fix={'AQUA':82,'MERCHANDISE MART APPAREL CENTER':24,'WRIGLEY FIELD':8}
for r in D:
    st=int(float(r.get('stories')or 0)) or int(float(r.get('no_stories')or 0)); name=r.get('bldg_name1')or''
    if name in fix: st=fix[name]
    for p in parts(prj(r['the_geom']).buffer(0)):
        if p.area<110: continue
        h=st*3.9 if st else (7 if p.area>900 else 0)
        if st in(1,2) and p.area>4000: h=max(h,9)
        if not h: continue
        if name in('SEARS TOWER','JOHN HANCOCK CENTER'): LM[name]=np.array(p.exterior.coords).round(1).tolist(); continue
        s=p.simplify(1.3); c=np.array(Polygon(s.exterior).exterior.coords)[:-1]
        if len(c)<3 or len(c)>250: s=p.simplify(4); c=np.array(s.exterior.coords)[:-1]
        if shapely.is_ccw(shapely.LinearRing(c)): c=c[::-1]
        out.append((c,h))
def slab(lon,lat,w,d,h,rot=0):
    x,y=P((lon,lat)); a=np.radians(rot); c=np.array([[-w,-d],[-w,d],[w,d],[w,-d]])/2; c=c@np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]); out.append((c+[x,y],h))
# towers finished after the city's file stops (about 2015); heights are the published ones, positions approximate
for a in [(-87.6172,41.8874,30,30,365),(-87.6169,41.8872,30,30,300),(-87.6175,41.8876,30,30,240),(-87.6235,41.8670,45,45,273),(-87.6147,41.8914,38,38,255),(-87.6288,41.8955,42,36,296),(-87.6372,41.8880,60,30,255),(-87.6370,41.8834,62,38,249),(-87.6389,41.8849,55,32,221),(-87.6394,41.8864,58,36,223),(-87.6246,41.8697,42,40,245),(-87.6358,41.8882,50,28,202),(-87.6249,41.8741,40,30,190)]: slab(*a)
out=[o for o in out if abs(o[0]).max()<22900]; ctr=np.array([o[0].mean(0) for o in out]); k=np.lexsort((ctr[:,0],(ctr[:,1]//1500))); out=[out[i] for i in k]
f=np.array([q(o[0][0]) for o in out]); dl=np.concatenate([np.diff(q(o[0]),axis=0) for o in out])
print('buildings',len(out),'verts',sum(len(o[0]) for o in out)); print(LM)
tr=STRtree(list(cov)); near=tr.nearest([shapely.Point(o[0].mean(0)) for o in out]); aid=np.array(ids,np.uint8)[near]
pack('towers.bin',dict(area=aid,n=np.array([len(o[0]) for o in out],np.uint8),h=np.array([round(o[1]*10) for o in out],np.uint16),x=f[:,0],y=f[:,1],d=dl.astype(np.int16).ravel()),dict(scale=S,landmarks=LM))
