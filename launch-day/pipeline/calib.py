import pandas as pd,numpy as np,glob,pickle,scipy.sparse as sp,time
from scipy.sparse.csgraph import dijkstra
from graph import *
from scipy.spatial import cKDTree
g=pickle.load(open('graph.pkl','rb')); xy=g['xy']; N=len(xy)
def load(day):
    d=pd.concat([pd.read_csv(f,dtype={'pickup_census_tract':str,'dropoff_census_tract':str}) for f in sorted(glob.glob(f'raw/{day}/*.csv'))]); return d
if __name__=='__main__':
    d=load('2026-10-08'); print(len(d),'dups',d.trip_id.duplicated().sum())
    both=d.pickup_community_area.notna()&d.dropoff_community_area.notna(); tr=d.pickup_census_tract.notna()&d.dropoff_census_tract.notna()
    print('both ends in city',both.mean().round(3),'both tracts',tr.mean().round(3),'pooled',(d.trips_pooled>1).mean().round(3))
    print(d[both][['trip_seconds','trip_miles','fare','tip','additional_charges']].describe().round(1))
    print(d[both].groupby('pickup_community_area').size().sort_values(ascending=False).head(15).to_dict())
    k=d[tr&(d.trip_seconds>120)&(d.trip_miles>.4)&(d.trips_pooled==1)&d.pickup_community_area.notna()&d.dropoff_community_area.notna()].copy()
    cent=pd.concat([k[['pickup_census_tract','pickup_centroid_longitude','pickup_centroid_latitude']].set_axis(['t','x','y'],axis=1),k[['dropoff_census_tract','dropoff_centroid_longitude','dropoff_centroid_latitude']].set_axis(['t','x','y'],axis=1)]).drop_duplicates('t')
    cu=np.where(g['curb'])[0]; T=cKDTree(xy[cu]); _,i=T.query(np.array([P(c) for c in cent[['x','y']].values])); cent['node']=cu[i]; nd=dict(zip(cent.t,cent.node)); print('tracts',len(cent))
    W={1:50,9:30,2:27,3:22,4:17}; I=[];J=[];Tt=[];L=[]; K=[]
    dt=np.isin(g['ca'],[8,32,33])
    for a,b,c,dr,p,l,nm in g['G']:
        s=l/(W[c]*.44704)+(0 if c==1 else 3)
        if c!=1 and (dt[a]): s*=1.35
        for u,v,o in((a,b,'BF'),(b,a,'BT')):
            if dr in o: I.append(u);J.append(v);Tt.append(s);L.append(l);K.append(0 if c in(1,9) else 2 if dt[a] else 1)
    I,J,Tt,L,K=map(np.array,(I,J,Tt,L,K)); o=np.lexsort((Tt,J,I)); f=np.r_[True,(np.diff(I[o])!=0)|(np.diff(J[o])!=0)]; o=o[f]; I,J,Tt,L,K=I[o],J[o],Tt[o],L[o],K[o]
    M=sp.csr_matrix((Tt,(I,J)),(N,N)); ei={(a,b):n for n,(a,b) in enumerate(zip(I,J))}
    k['o']=k.pickup_census_tract.map(nd);k['q']=k.dropoff_census_tract.map(nd); k=k[k.o!=k.q]; s=k.sample(20000,random_state=1)
    src=np.unique(s.o); t0=time.time(); D,Pp=dijkstra(M,indices=src,return_predecessors=True); print('dij',len(src),time.time()-t0)
    row={n:i for i,n in enumerate(src)}; F=np.zeros((len(s),3)); Ls=np.zeros((len(s),3)); memo={}
    for r,(a,b) in enumerate(zip(s.o,s.q)):
        if (a,b) not in memo:
            f=np.zeros(3);l=np.zeros(3);v=b;pr=Pp[row[a]]
            while v!=a:
                u=pr[v];e=ei[(u,v)];f[K[e]]+=Tt[e];l[K[e]]+=L[e];v=u
            memo[a,b]=(f,l)
        F[r],Ls[r]=memo[a,b]
    s=s.assign(h=s.trip_start_timestamp.str[11:13].astype(int),nm=Ls.sum(1)/1609.34,ff=F.sum(1),f0=F[:,0],f1=F[:,1],f2=F[:,2]); s.to_pickle('calib.pkl')
    r=s.nm/s.trip_miles; print('miles ratio q',r.quantile([.1,.25,.5,.75,.9]).round(2).to_dict())
    from scipy.optimize import nnls
    for h in range(24):
        q=s[s.h==h]; 
        if len(q)<30: continue
        q=q[(q.nm/q.trip_miles).between(.75,1.3)]
        c,_=nnls(np.c_[q[['f0','f1','f2']].values,np.full(len(q),60.)],q.trip_seconds.values); one=(q.trip_seconds/q.ff).median()
        pr=q[['f0','f1','f2']].values@c[:3]+60*c[3]; print(h,len(q),'exp,city,loop,const(min)',c.round(2),'single',round(one,2),'MAPE3',round(((pr-q.trip_seconds).abs()/q.trip_seconds).median(),3),'MAPE1',round(((q.ff*one-q.trip_seconds).abs()/q.trip_seconds).median(),3))
