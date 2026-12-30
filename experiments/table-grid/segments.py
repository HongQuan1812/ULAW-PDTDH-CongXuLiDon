"""Cắt cảnh các khúc kẻ chạm chữ: trên là ảnh gốc, dưới là kẻ còn giữ (xanh) và khúc đang xem (đỏ). Kết quả: out/<tên ra>-<số>.png
segments.py <out> over|real <tên ra> [số khúc ngẫu nhiên]; over: đã xóa, real: giữ vì có mực kẻ."""
import json,sys,cv2,glob,random,numpy as np
D,K,O=sys.argv[1:4]; N=int(sys.argv[4]) if len(sys.argv)>4 else 0; L=[]
for f in sorted(glob.glob(D+'/*.draft.json')):
    J=json.load(open(f)); L+=[(f[:-11],d,i,k) for d in 'hv' for i,q in enumerate(J[d]) if not q['why'] for k in q[K]]
random.seed(3)
if N: L=sorted(random.sample(L,N))
C={}; T=[]; W,H=380,130
def pts(q,s,e,d):
    """Các điểm trên tim thanh q từ s tới e; d là chiều (h ngang, v dọc)."""
    xs=[q['from']+8*i for i in range(len(q['c']))]; p=[(x,np.interp(x,xs,q['c'])) for x in np.linspace(s,e,max(2,int((e-s)/8)))]
    return np.round([(y,x) if d=='v' else (x,y) for x,y in p]).astype(np.int32)
for b,d,i,(s,e) in L:
    if b not in C:
        g=cv2.cvtColor(cv2.imdecode(np.fromfile(b+'.draft.gray.png',np.uint8),0),cv2.COLOR_GRAY2BGR); J=json.load(open(b+'.draft.json')); m=g.copy()
        for z in 'hv':
            for q in J[z]:
                if not q['why']:
                    for u,v in q['spans']: cv2.polylines(m,[pts(q,u,v,z)],False,(255,90,0),2)
        C={b:(g,m,J)}
    g,m,J=C[b]; p=pts(J[d][i],s,e,d); x,y=p[len(p)//2]; m=m.copy(); cv2.polylines(m,[p],False,(0,0,230),3)
    w=lambda I:cv2.copyMakeBorder(I[max(0,y-H//2):y+H//2,max(0,x-W//2):x+W//2],max(0,H//2-y),0,max(0,W//2-x),0,cv2.BORDER_CONSTANT,value=(255,255,255))
    t=np.full((2*H+22,W+6,3),0,np.uint8)
    for k,I in enumerate((w(g),w(m))): t[k*H:k*H+I.shape[0],:I.shape[1]]=I
    cv2.putText(t,f"{len(T)+1} {b.split('/')[-1][6:26]}",(4,2*H+16),0,.45,(255,255,255),1); T.append(t)
P=28
for a in range(0,len(T),P):
    U=T[a:a+P]
    while len(U)%4: U.append(np.zeros_like(T[0]))
    cv2.imencode('.png',np.vstack([np.hstack(U[i:i+4]) for i in range(0,len(U),4)]))[1].tofile(f'{D}/{O}-{a//P+1}.png')
