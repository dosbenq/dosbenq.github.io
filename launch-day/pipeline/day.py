# one real day -> hour factors, 1-in-10 riders on street corners, and an all-riders demand table for the forecast
import sys,json,numpy as np,pandas as pd,pickle,hashlib
from net import *; from calib import load; from graph import P
from scipy.sparse.csgraph import dijkstra
C=pickle.load(open('cells.pkl','rb')); cen,a,rep=C['cen'],C['a'],C['rep']; nc=len(cen)
Mc,Lc=matrix(False); Mx,Lx=matrix(True)
import os
from collections import Counter
if not os.path.exists('mats.npz'):
    A=dijkstra(Mc,indices=rep)[:,rep]; B=dijkstra(Mx,indices=rep)[:,rep]
    np.savez('mats.npz',A=A,B=B)
z=np.load('mats.npz'); A,B=z['A'],z['B']; print('finite',np.isfinite(A).all(),np.isfinite(B).all(),A.max()/60,B.max()/60)
curbN=np.where(curb&(ca>0))[0]
def tt(M,o,d,k=9.):
    L1=np.abs(xy[o]-xy[d]).sum(-1); ce=np.abs(cen[a[o]]-cen[a[d]]).sum(-1); b=M[a[o],a[d]]
    w=np.clip((ce-1200)/2500,0,1); e=b*np.clip(L1/np.maximum(ce,1),.3,2.2)
    return np.where(ce>0,(1-w)*e+w*np.maximum(b+(L1-ce)/9.,20),L1/8.)
def build(day,rate=.1):
    d=load(day); n0=len(d); d=d[d.pickup_community_area.notna()&d.dropoff_community_area.notna()]; n1=len(d)
    d=d[(d.trip_seconds.between(60,3*3600))&(d.trip_miles.between(.2,60))]; n2=len(d)
    # tract centroids -> corners
    cc=pd.concat([d[[f'{s}_census_tract',f'{s}_centroid_longitude',f'{s}_centroid_latitude',f'{s}_community_area']].set_axis(['t','x','y','ca'],axis=1) for s in('pickup','dropoff')]).dropna().drop_duplicates('t')
    txy=np.array([P(c) for c in cc[['x','y']].values]); _,ti=cKDTree(txy).query(xy[curbN]); tl=cc.t.values
    # keep a corner in its nearest tract only if areas agree
    tn={t:curbN[(ti==i)&(ca[curbN]==int(c))] for i,(t,c) in enumerate(zip(tl,cc.ca))}
    for i,t in enumerate(tl):
        if len(tn[t])==0: tn[t]=curbN[np.hypot(*(xy[curbN]-txy[i]).T).argsort()[:3]]
    byca={}; pop=pd.concat([d.pickup_census_tract,d.dropoff_census_tract]).value_counts()
    for t,c in zip(tl,cc.ca): byca.setdefault(int(c),[]).append(t)
    pc={}
    for c in range(1,78):
        q=byca.get(c,[]); al=curbN[ca[curbN]==c]
        w=dict.fromkeys(al,1/len(al)); s=sum(pop.get(t,0) for t in q)
        for t in q:
            for n in tn[t]: w[n]=w.get(n,0)+pop.get(t,0)/s/len(tn[t])
        k=np.array(list(w)); v=np.array(list(w.values())); pc[c]=(k,v/v.sum())
    u=np.array([int(hashlib.md5(i.encode()).hexdigest()[:8],16)/2**32 for i in d.trip_id]); s=d[u<rate].copy(); rng=np.random.default_rng(int(day.replace('-','')))
    def cand(t,c,k):
        if isinstance(t,str): return rng.choice(tn[t],k)
        n,w=pc[int(c)]; return rng.choice(n,k,p=w)
    O=[];Q=[]; mi=[]
    for t1,c1,t2,c2,m in zip(s.pickup_census_tract,s.pickup_community_area,s.dropoff_census_tract,s.dropoff_community_area,s.trip_miles):
        o=cand(t1,c1,14); q=cand(t2,c2,14); e=np.abs(xy[o]-xy[q]); est=(.55*e.sum(1)+.45*1.22*np.hypot(*e.T))/1609.34+.05
        j=np.abs(np.log(est/m))+(o==q)*9; j=j.argmin(); O.append(o[j]);Q.append(q[j]); mi.append(est[j])
    s['o']=O;s['q']=Q;s['est']=mi; r=s.est/s.trip_miles; print(day,'all',n0,'in city',n1,'clean',n2,'sample',len(s),'corner-miles/recorded q10,50,90',r.quantile([.1,.5,.9]).round(2).tolist())
    s=s[s.o!=s.q]
    h0=pd.to_datetime(s.trip_start_timestamp); s['t']=(h0.dt.hour*3600+h0.dt.minute*60+rng.integers(0,900,len(s))).values-450
    s['t']=s.t.clip(0,86399)
    # hour factors from the precise (tract to tract) trips
    k=d[d.pickup_census_tract.notna()&d.dropoff_census_tract.notna()&(d.trips_pooled==1)&(d.trip_seconds>150)].copy(); tr={t:curbN[np.hypot(*(xy[curbN]-txy[i]).T).argmin()] for i,t in enumerate(tl)}
    o=k.pickup_census_tract.map(tr).values.astype(int);q=k.dropoff_census_tract.map(tr).values.astype(int); k['A']=tt(A,o,q);k['B']=tt(B,o,q);k['h']=k.trip_start_timestamp.str[11:13].astype(int)
    k=k[o!=q]; fa=np.zeros(24);fb=np.zeros(24)
    for h in range(24):
        x=k[(k.h==h)&(k.trip_miles<4)&(k.trip_miles>.6)]; fa[h]=((x.trip_seconds-90)/x.A).median()
        x=k[(k.h==h)&(k.trip_miles>5)&(k.B<k.A*.85)]; fb[h]=((x.trip_seconds-90)/x.B).median()
    sm=lambda f:np.array([(f[(h-1)%24]+2*f[h]+f[(h+1)%24])/4 for h in range(24)]); fa,fb=sm(fa),sm(fb)
    p=np.minimum(k.A*fa[k.h],k.B*fb[k.h])+90; e=(p-k.trip_seconds).abs(); print(' city factor',fa.round(2).tolist());print(' long factor',fb.round(2).tolist()); print(' predicted vs recorded time: median abs %err',round((e/k.trip_seconds).median(),3),'bias min',round((p-k.trip_seconds).mean()/60,2),len(k))
    s=s.sort_values('t'); s['fare']=s.fare.fillna(s.trip_miles*1.3+4)
    # demand of every trip by cell and half hour (this becomes next week's forecast)
    Pc=np.zeros((nc,48)); hh=(pd.to_datetime(d.trip_start_timestamp).dt.hour*2+pd.to_datetime(d.trip_start_timestamp).dt.minute//30).values
    kn=d.pickup_census_tract.notna().values; share={t:np.bincount(a[tn[t]],minlength=nc)/len(tn[t]) for t in tl}; sc={c:np.bincount(a[n],w,minlength=nc) for c,(n,w) in pc.items()}
    for (t,h),n in Counter(zip(d.pickup_census_tract.values[kn],hh[kn])).items(): Pc[:,h]+=share[t]*n
    for (c,h),n in Counter(zip(d.pickup_community_area.values[~kn].astype(int),hh[~kn])).items(): Pc[:,h]+=sc[c]*n
    OD=np.zeros((78,78)); np.add.at(OD,(d.pickup_community_area.astype(int).values,d.dropoff_community_area.astype(int).values),1)
    pickle.dump(dict(s=s,fa=fa,fb=fb,P=Pc,OD=OD,n=(n0,n1,n2),hourly=d.groupby(d.trip_start_timestamp.str[11:13]).size().values),open(f'day-{day}.pkl','wb'))
if __name__=='__main__':
    for x in sys.argv[1:]: build(x)
