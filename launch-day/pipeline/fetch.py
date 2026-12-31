import sys,json,urllib.request,urllib.parse,time,os
from concurrent.futures import ThreadPoolExecutor
B="https://data.cityofchicago.org/resource/6dvr-xwnh.csv"
C="trip_id,trip_start_timestamp,trip_seconds,trip_miles,percent_distance_chicago,pickup_census_tract,dropoff_census_tract,pickup_community_area,dropoff_community_area,fare,tip,additional_charges,shared_trip_match,trips_pooled,pickup_centroid_latitude,pickup_centroid_longitude,dropoff_centroid_latitude,dropoff_centroid_longitude"
def slot(a):
    day,h,m=a; f=f"raw/{day}/{h:02d}{m:02d}.csv"
    if os.path.exists(f): return 0
    q=f"select {C} where trip_start_timestamp='{day}T{h:02d}:{m:02d}:00' limit 50000"
    for k in range(4):
        try:
            d=urllib.request.urlopen(B+"?"+urllib.parse.urlencode({"$query":q}),timeout=50).read()
            open(f,'wb').write(d); return d.count(b'\n')-1
        except Exception as e: err=e; time.sleep(2)
    print('FAIL',a,err); return -1
t=time.time()
for day in sys.argv[1:]:
    os.makedirs(f"raw/{day}",exist_ok=True)
    with ThreadPoolExecutor(8) as p: n=list(p.map(slot,[(day,h,m) for h in range(24) for m in (0,15,30,45)]))
    print(day,sum(x for x in n if x>0),n.count(-1),round(time.time()-t),flush=True)
