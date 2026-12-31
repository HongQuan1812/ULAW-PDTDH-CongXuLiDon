"""Chấm mask theo nhãn: hai ô cạnh nhau trong nhãn có kẻ ngăn không, ô nào bị kẻ cắt qua chữ. Chạy bằng python trên máy (numpy, pillow), khoảng 10 giây:
python score.py <thư mục nhãn .json> <thư mục out của grid.mts>
Nhãn: size [rộng, cao], xoay, o: [{box: [trái, trên, phải, dưới], nhan: [..]}] (ground-truth). Toạ độ nhãn là ảnh chưa xoay theo chiều đọc, cùng chiều với mask: đừng xoay mask."""
import json,os,sys,numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
Image.MAX_IMAGE_PIXELS=None
LABELS,OUT=sys.argv[1],sys.argv[2]
def one(f):
    """Chấm một ảnh. f: tên tệp nhãn. Trả về tên ảnh, số chỗ ngăn [cả hai, chỉ app, chỉ nháp, không] theo ngang (h), dọc (v), số ô bị kẻ đè; ảnh không có ô bảng: None."""
    T=json.load(open(f'{LABELS}/{f}',encoding='utf8')); n=f[:-5]
    g=Image.open(f'{OUT}/{n}.draft.gray.png').convert('L'); M={w:Image.open(f'{OUT}/{n}.{w}.mask.png').convert('L') for w in('app','draft')}
    W,H=T['size']; W,H=(1400,round(1400*H/W))
    B=[[v*s for v,s in zip(o['box'],(W/T['size'][0],H/T['size'][1])*2)] for o in T['o'] if o['nhan'] and not o['nhan'][0].startswith('#')]
    if not B: return n,None
    A={w:np.array(m.resize((W,H),4))>40 for w,m in M.items()}
    pairs=[]
    for i,a in enumerate(B):
        dn=[(b[1],j) for j,b in enumerate(B) if j!=i and (b[1]+b[3])/2>a[3] and min(a[2],b[2])-max(a[0],b[0])>.5*min(a[2]-a[0],b[2]-b[0])]
        rt=[(b[0],j) for j,b in enumerate(B) if j!=i and (b[0]+b[2])/2>a[2] and min(a[3],b[3])-max(a[1],b[1])>.5*min(a[3]-a[1],b[3]-b[1])]
        if dn: pairs.append(('h',i,min(dn)[1]))
        if rt: pairs.append(('v',i,min(rt)[1]))
    def sep(m,k,i,j):
        a,b=B[i],B[j]
        if k=='h':
            x0,x1=int(max(a[0],b[0])),int(min(a[2],b[2]))+1; y0,y1=int((a[1]+a[3])/2),int((b[1]+b[3])/2)+1; z=m[y0:y1,x0:x1]; z=z|np.roll(z,1,0) if z.size else z
            return z.size>0 and z.mean(1).max()>.6
        y0,y1=int(max(a[1],b[1])),int(min(a[3],b[3]))+1; x0,x1=int((a[0]+a[2])/2),int((b[0]+b[2])/2)+1; z=m[y0:y1,x0:x1]; z=z|np.roll(z,1,1) if z.size else z
        return z.size>0 and z.mean(0).max()>.6
    c=dict(h=[0]*4,v=[0]*4)  # cả hai, chỉ app, chỉ mới, không
    for k,i,j in pairs:
        p,q=sep(A['app'],k,i,j),sep(A['draft'],k,i,j); c[k][0 if p and q else 1 if p else 2 if q else 3]+=1
    k=g.width/T['size'][0]; side=T['xoay'] in(90,270); G=np.array(g); F={w:np.array(m)>40 for w,m in M.items()}
    def strike(w):
        """Số ô bị kẻ cắt qua chữ, tính cả ô #header: hai bên đường kẻ đều có nét chữ (ô khoanh rộng chạm vào kẻ thật thì không tính). Ảnh chụp ngang: đổi vai ngang, dọc."""
        s=0
        for o in T['o']:
            if not o['nhan'] or (o['nhan'][0]!='#header' and o['nhan'][0].startswith('#')): continue
            l,t,q,b=[int(v*k) for v in o['box']]; m=F[w][t:b+1,l:q+1]; a=G[t:b+1,l:q+1]
            if side: m,a=m.T,a.T
            ink=(a<150)&~m; total=ink.sum()
            if not m.any() or total<20: continue
            across=any(min(ink[:c].sum(),ink[c+1:].sum())>=.12*total for c in np.where(m.mean(1)>.4)[0])
            wide=m|np.roll(m,1,1)|np.roll(m,-1,1)
            s+=across or any(min(ink[:,:c].sum(),ink[:,c+1:].sum())>=max(.04*total,15) for c in np.where(wide.mean(0)>.7)[0])
        return int(s)
    return n,dict(o=len(B),**c,de_app=strike('app'),de_draft=strike('draft'))
if __name__=='__main__':
    with ProcessPoolExecutor(5) as ex: R=dict(ex.map(one,sorted(x for x in os.listdir(f'{LABELS}') if x.endswith('.json')),chunksize=4))
    json.dump(R,open(f'{OUT}/cham.json','w')); R={k:v for k,v in R.items() if v}
    tot=lambda k:[sum(v[k][i] for v in R.values()) for i in range(4)]
    print(len(R),'anh; ngang [ca hai, chi app, chi nhap, khong]',tot('h'),'doc',tot('v'),'o bi ke de: app',sum(v['de_app'] for v in R.values()),'draft',sum(v['de_draft'] for v in R.values()),'/',sum(v['o'] for v in R.values()))
    d={k:(v['h'][2]+v['v'][2]-v['h'][1]-v['v'][1]) for k,v in R.items()}
    print('tot hon',sum(x>5 for x in d.values()),'kem hon',sum(x<-5 for x in d.values()),'nhu nhau',sum(abs(x)<=5 for x in d.values()))
    print('KEM NHAT'); [print('  ',k,d[k],R[k]) for k in sorted(d,key=d.get)[:26]]
    print('TOT NHAT'); [print('  ',k,d[k],R[k]) for k in sorted(d,key=lambda k:-d[k])[:8]]
    print('DE CHU'); [print('  ',k,v['de_app'],v['de_draft'],v['o']) for k,v in sorted(R.items(),key=lambda x:-x[1]['de_draft'])[:10]]
