import pickle,json,glob,numpy as np,shapely
from shapely.geometry import shape
from export import pack
from graph import KX,KY
X=[];seen=set()
for f in sorted(glob.glob('raw/low*.json')):
    for r in json.load(open(f)):
        g=r['the_geom']['coordinates'][0][0]; k=(round(g[0][0],6),round(g[0][1],6),len(g))
        if k in seen: continue
        seen.add(k); p=np.array(g); p=np.c_[(p[:,0]+87.68)*KX,(p[:,1]-41.84)*KY]
        e=np.diff(p,axis=0); L=np.hypot(*e.T); i=L.argmax(); a=np.arctan2(e[i,1],e[i,0])%(np.pi/2); R=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]]); u=p@R; lo,hi=u.min(0),u.max(0); w,d=hi-lo
        ar=abs(np.dot(p[:-1,0],p[1:,1])-np.dot(p[1:,0],p[:-1,1]))/2; s=np.sqrt(np.clip(ar/(w*d),.5,1)); c=(lo+hi)/2@R.T
        X.append((c[0],c[1],w*s,d*s,a,int(r['stories'])))
X=np.array(X); T=1500; tx=np.floor((X[:,0]+18000)/T).astype(int); ty=np.floor((X[:,1]+22500)/T).astype(int); key=ty*32+tx; o=np.lexsort((X[:,0],key)); X=X[o]; key=key[o]
u,s=np.unique(key,return_index=True); print(len(X),'houses',len(u),'tiles')
ids,cov=pickle.load(open('areas.pkl','rb')); near=shapely.STRtree(cov).nearest(shapely.points(X[:,:2])); aid=np.array(ids,np.uint8)[near]
pack('houses.bin',dict(area=aid,tile=u.astype(np.uint16),start=s.astype(np.uint32),x=np.round(X[:,0]/.7).astype(np.int16),y=np.round(X[:,1]/.7).astype(np.int16),w=np.clip(np.round(X[:,2]*4),8,255).astype(np.uint8),d=np.clip(np.round(X[:,3]*4),8,255).astype(np.uint8),a=np.round(X[:,4]/(np.pi/2)*255).astype(np.uint8),f=X[:,5].astype(np.uint8)),dict(scale=.7,tile=T,x0=-18000,y0=-22500))
