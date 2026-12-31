import json,numpy as np,scipy.sparse as sp,pickle,time
from scipy.sparse.csgraph import connected_components
LAT0,LON0=41.84,-87.68; KX=111320*np.cos(np.radians(LAT0)); KY=111050.
P=lambda c:((c[0]-LON0)*KX,(c[1]-LAT0)*KY)
def pip(poly,x,y): # even-odd over rings, vectorised
    r=np.zeros(len(x),bool)
    for ring in poly:
        a=ring; b=np.roll(a,-1,0)
        for (x1,y1),(x2,y2) in zip(a,b):
            if y1!=y2:
                m=(y1>y)!=(y2>y); r[m]^=(x[m]<(x2-x1)*(y[m]-y1)/(y2-y1)+x1)
    return r
def polys(g): return [[np.array([P(c) for c in ring]) for ring in p] for p in (g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']])]
if __name__=='__main__':
    S=json.load(open('raw/streets.json')); keep={'1','2','3','4','9'}
    pos={}; E=[]
    for r in S:
        if r.get('class') not in keep or r.get('status') in('P','UC','V') or 'the_geom' not in r: continue
        pts=[P(c) for l in r['the_geom']['coordinates'] for c in l]
        # node identity by rounded end coordinate + level (ids are unreliable across levels)
        a=(round(pts[0][0]/1.5),round(pts[0][1]/1.5),r.get('f_zlev','0')); b=(round(pts[-1][0]/1.5),round(pts[-1][1]/1.5),r.get('t_zlev','0'))
        a=r['fnode_id'] if r['fnode_id']!='0' else a; b=r['tnode_id'] if r['tnode_id']!='0' else b
        pos.setdefault(a,pts[0]); pos.setdefault(b,pts[-1])
        if a==b: continue
        E.append((a,b,int(r['class']),r['dir_travel'],pts,(r.get('pre_dir','')+' '+(r.get('street_nam')or '')+' '+r.get('street_typ','')).strip()))
    ids={k:i for i,k in enumerate(pos)}; N=len(ids); xy=np.array(list(pos.values()))
    A=[];B=[]
    for a,b,c,d,p,n in E:
        if d in('B','F'): A.append(ids[a]);B.append(ids[b])
        if d in('B','T'): A.append(ids[b]);B.append(ids[a])
    n,l=connected_components(sp.csr_matrix((np.ones(len(A)),(A,B)),(N,N)),connection='strong')
    big=np.bincount(l).argmax(); ok=l==big; print('nodes',N,'edges',len(E),'largest strong comp',ok.sum(),n)
    new=-np.ones(N,int); new[ok]=np.arange(ok.sum()); xy=xy[ok]
    G=[]
    for a,b,c,d,p,nm in E:
        i,j=new[ids[a]],new[ids[b]]
        if i<0 or j<0: continue
        p=np.array(p); L=np.hypot(*np.diff(p,axis=0).T).sum(); G.append((i,j,c,d,p,L,nm))
    lost=[e for e in E if new[ids[e[0]]]<0 or new[ids[e[1]]]<0]
    from collections import Counter
    print('kept edges',len(G),'lost',Counter(e[2] for e in lost),[e[5] for e in lost if e[2] in(1,2,9)][:30])
    CA=json.load(open('raw/ca.json')); ca=np.zeros(len(xy),int)
    for r in CA:
        for p in polys(r['the_geom']): ca[pip(p,xy[:,0],xy[:,1])]=int(r['area_numbe'])
    print('nodes w/o area',(ca==0).sum())
    # local street nodes: where a car can pull over
    curb=np.zeros(len(xy),bool)
    for i,j,c,d,p,L,nm in G:
        if c in(2,3,4): curb[[i,j]]=True
    pickle.dump(dict(xy=xy,G=G,ca=ca,curb=curb),open('graph.pkl','wb')); print(curb.sum(),'curb nodes; x',xy[:,0].min(),xy[:,0].max(),'y',xy[:,1].min(),xy[:,1].max())
