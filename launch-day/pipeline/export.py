import numpy as np,json,gzip,pickle,sys
from net import g,xy,ca,curb,N
OUT='../data/'
def pack(name,arrs,meta={}):
    h={'meta':meta,'arrays':{}}; body=b''
    for k,v in arrs.items():
        v=np.ascontiguousarray(v); body+=b'\0'*((-len(body))%8); h['arrays'][k]=[v.dtype.name,len(body),v.size]; body+=v.tobytes()
    hj=json.dumps(h,separators=(',',':')).encode(); hj+=b' '*((-(len(hj)+4))%8)
    raw=np.uint32(len(hj)).tobytes()+hj+body; z=gzip.compress(raw,9,mtime=0); open(OUT+name,'wb').write(z); print(name,len(raw)//1024,'KB ->',len(z)//1024,'KB')
C=pickle.load(open('cells.pkl','rb')); z=np.load('mats.npz')
sq=lambda M:np.clip(np.round(np.sqrt(M/3600*1.0)*127.5*1.0),0,255).astype(np.uint8) # t = 3600*(v/127.5)^2, up to 4 h
def net():
    names=json.load(open('raw/ca.json')); nm=['']*78
    for r in names: nm[int(r['area_numbe'])]=r['community'].title().replace('Ohare',"O'Hare").replace("O'hare","O'Hare").replace('Mckinley','McKinley')
    pack('net.bin',dict(nx=np.round(xy[:,0]).astype(np.int16),ny=np.round(xy[:,1]).astype(np.int16),nca=(ca+128*(curb&(ca>0))).astype(np.uint8),ncell=C['a'].astype(np.uint16),
        cx=np.round(C['cen'][:,0]).astype(np.int16),cy=np.round(C['cen'][:,1]).astype(np.int16),cca=ca[C['rep']].astype(np.uint8),
        A=sq(z['A']).ravel(),B=sq(z['B']).ravel()),dict(areas=nm,lat0=41.84,lon0=-87.68))
def day(d,prev,name):
    D=pickle.load(open(f'day-{d}.pkl','rb')); H=pickle.load(open(f'day-{prev}.pkl','rb')); s=D['s']; s=s[s.t>=5*3600]
    od=H['OD']; od=od/np.maximum(od.sum(1,keepdims=True),1)
    P=H['P']; k=250/P.max() if P.max()>250 else 1
    pack(name+'.bin',dict(t=s.t.values.astype(np.uint32),o=s.o.values.astype(np.uint16),d=s.q.values.astype(np.uint16),dur=s.trip_seconds.values.astype(np.uint16),mi=np.round(s.trip_miles.values*100).astype(np.uint16),fare=np.round(s.fare.values/2.5).astype(np.uint16),
        P=np.round(P*4).clip(0,65535).astype(np.uint16).ravel(),OD=np.round(od*65535).astype(np.uint16).ravel()),
        dict(date=d,prev=prev,all=int(D['n'][0]),inCity=int(D['n'][1]),clean=int(D['n'][2]),sample=len(s),city=D['fa'].round(3).tolist(),long=D['fb'].round(3).tolist(),hourly=D['hourly'].tolist()))
if __name__=='__main__':
    if 'net' in sys.argv: net()
    if 'thu' in sys.argv: day('2026-10-08','2026-10-01','thursday'); day('2026-10-15','2026-10-08','rain')
    if 'pat' in sys.argv: day('2026-03-14','2026-03-07','parade')
