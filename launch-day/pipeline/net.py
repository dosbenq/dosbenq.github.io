# road network -> cells, travel-time matrices, hour factors per day
import numpy as np,pickle,scipy.sparse as sp,sys,json
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
g=pickle.load(open('graph.pkl','rb')); xy=g['xy']; N=len(xy); curb=g['curb']; ca=g['ca']
MPH={1:50,9:30,2:27,3:22,4:17}; LOOP=np.isin(ca,[8,32,33])
def matrix(exp=True,expk=1.6):
    I=[];J=[];T=[];L=[]
    for a,b,c,dr,p,l,nm in g['G']:
        if not exp and c in(1,9): continue
        s=l/(MPH[c]*.44704)*(expk if c in(1,9) else 1)+(0 if c==1 else 3)
        if c!=1 and LOOP[a]: s*=1.35
        for u,v,o in((a,b,'BF'),(b,a,'BT')):
            if dr in o: I.append(u);J.append(v);T.append(s);L.append(l)
    I,J,T,L=map(np.array,(I,J,T,L)); o=np.lexsort((T,J,I)); f=np.r_[True,(np.diff(I[o])!=0)|(np.diff(J[o])!=0)]; o=o[f]
    return sp.csr_matrix((T[o],(I[o],J[o])),(N,N)),sp.csr_matrix((L[o],(I[o],J[o])),(N,N))
def cells(sp_m):
    cu=np.where(curb&(ca>0))[0]; q=xy[cu]; w=sp_m; hgt=w*np.sqrt(3)/2
    r=np.round(q[:,1]/hgt).astype(int); c=np.round((q[:,0]-(r%2)*w/2)/w).astype(int)
    key=r*1000+c; u,inv=np.unique(key,return_inverse=True); cen=np.array([q[inv==i].mean(0) for i in range(len(u))]); cnt=np.bincount(inv)
    # drop slivers: reassign to nearest big cell
    big=cnt>=8; T=cKDTree(cen[big]); cen=cen[big]; _,a=cKDTree(cen).query(xy)
    rep=cu[cKDTree(q).query(cen)[1]]
    return cen,a,rep
if __name__=='__main__':
    Mc,Lc=matrix(False); Mx,Lx=matrix(True)
    from scipy.sparse.csgraph import connected_components
    n,l=connected_components(Mc,connection='strong'); m=np.bincount(l).max(); print('no-expressway comp',n,m,'curb outside',(curb&(l!=np.bincount(l).argmax())).sum())
    for S in (900,1000):
        cen,a,rep=cells(S); C=len(cen); print(S,'cells',C)
        rng=np.random.default_rng(0); cu=np.where(curb&(ca>0)&(l==np.bincount(l).argmax()))[0]; src=rng.choice(cu,300,False)
        ok=l[rep]==np.bincount(l).argmax(); print('bad reps',(~ok).sum())
        for i in np.where(~ok)[0]: q=cu[np.hypot(*(xy[cu]-cen[i]).T).argmin()]; rep[i]=q
        D=dijkstra(Mc,indices=rep)[:,rep]; X=dijkstra(Mc,indices=src)
        for lo,hi in((300,1500),(1500,3000),(3000,6000),(6000,15000)):
            e1=[];e0=[];t=[]
            for i,s in enumerate(src):
                d=np.hypot(*(xy[cu]-xy[s]).T); k=cu[(d>lo)&(d<hi)]; k=rng.choice(k,min(60,len(k)),False); 
                if not len(k): continue
                L1=np.abs(xy[k]-xy[s]).sum(1); ce=np.abs(cen[a[k]]-cen[a[s]]).sum(1); base=D[a[s],a[k]]
                near=L1/8.0; est=np.where(ce>0,base*np.clip(L1/np.maximum(ce,1),.3,2.2),near)
                w=np.clip((ce-1200)/2500,0,1); far=base+(L1-ce)/9.
                est=np.where(ce>0,(1-w)*est+w*far,near); real=X[i,k]
                g_=np.isfinite(real); e1+=list((est-real)[g_]); t+=list(real[g_]); e0+=list((near-real)[g_])
            e1,e0,t=map(np.array,(e1,e0,t)); print(lo,hi,'median min',round(np.median(t)/60,1),'MAPE cell',round(np.median(abs(e1)/t),3),'bias',round(np.mean(e1)/60,2),'p90 abs min',round(np.quantile(abs(e1),.9)/60,2),'| L1 only',round(np.median(abs(e0)/t),3))
    pickle.dump(dict(cen=cen,a=a,rep=rep),open('cells.pkl','wb'))
