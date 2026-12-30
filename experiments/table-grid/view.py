"""So mask từng ảnh: trái là app, phải là bản nháp (xanh giữ, đỏ ngắn hoặc nét chữ, tím loại vì lí do khác). view.py <out> <tên ảnh>...; ra out/<ảnh>.view.png"""
import cv2,json,sys,numpy as np
C={'':(255,90,0),'ngan':(0,0,230),'chu':(0,0,230)}
D=sys.argv[1]
for n in sys.argv[2:]:
    b=f'{D}/{n}'; g=cv2.imdecode(np.fromfile(b+'.draft.gray.png',np.uint8),0); A=(cv2.cvtColor(g,cv2.COLOR_GRAY2BGR)*.45+140).astype(np.uint8); B=A.copy(); k=1100/g.shape[1]
    m=cv2.imdecode(np.fromfile(b+'.app.mask.png',np.uint8),0); m=cv2.resize(m,A.shape[1::-1]); A[cv2.dilate(m,np.ones((3,3)))>0]=(255,90,0)
    J=json.load(open(b+'.draft.json'))
    for d in 'hv':
        for q in sorted(J[d],key=lambda q:q['why']==''):
            P=np.array([[q['from']+8*i,y] for i,y in enumerate(q['c'])]+[[q['to'],q['c'][-1]]],float); A0=P
            for s in q['spans'] if not q['why'] else [(q['from'],q['to'])]:
              P=A0[(A0[:,0]>=s[0])&(A0[:,0]<=s[1])]
              if len(P)>1: cv2.polylines(B,[np.round(P[:,::-1] if d=='v' else P).astype(np.int32)],False,C.get(q['why'],(200,0,200)),max(2,round((2.5 if not q['why'] else 1.5)/k)))
    cv2.imencode('.png',cv2.resize(np.hstack([A,B]),None,fx=k,fy=k,interpolation=cv2.INTER_AREA))[1].tofile(f'{D}/{n}.view.png')
