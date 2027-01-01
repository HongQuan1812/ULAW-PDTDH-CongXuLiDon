#!/bin/sh
# Làm ảnh chụp giả nghiêng 0 tới 3 độ từ các trang PDF có chữ (out/tilt/pdf), rồi đọc bằng code của app: VIETOCR_URL=http://... sh tilt-text.sh
cd "$(dirname "$0")"; API=ulaw-cong-xu-li-don-dev-api
docker run --rm --network none -u 0 -v "$PWD/out/tilt:/f" --volumes-from "$API:ro" --entrypoint sh "$(docker inspect -f '{{.Config.Image}}' $API)" -c '
mkdir -p /f/img; cd /f/img; r(){ pdftoppm -r 200 -f $3 -l $3 -singlefile -png ../pdf/$1.pdf /tmp/$2; pdftotext -f $3 -l $3 ../pdf/$1.pdf $2.truth; }
r ketluan ketluan1 1; r ketluan ketluan2 2; r giaoban giaoban2 2; r hdu hdu1 1; r hocthuat hocthuat1 1; r hocthuat hocthuat6 6
cat > /tmp/p.cjs <<X
const sharp=require("/app/api/node_modules/sharp");(async()=>{for(const n of ["ketluan1","ketluan2","giaoban2","hdu1","hocthuat1","hocthuat6"]){const i=sharp("/tmp/"+n+".png");const m=await i.metadata();
const shade=Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\""+m.width+"\" height=\""+m.height+"\"><defs><linearGradient id=\"g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fff\"/><stop offset=\"1\" stop-color=\"#777\"/></linearGradient></defs><rect width=\"100%\" height=\"100%\" fill=\"url(#g)\"/></svg>");
const b=await i.flatten({background:"#fff"}).composite([{input:shade,blend:"multiply"}]).blur(1).png().toBuffer();
for(const a of [0,0.5,1,1.5,2,3])await sharp(b).rotate(a,{background:"#555"}).jpeg({quality:60}).toFile("/f/img/"+n+"_"+a+".jpg")}})()
X
node /tmp/p.cjs; ls | wc -l'
OUT="$PWD/out/tilt" JOBS="${JOBS:-4}" MEMORY=3g sh app-check.sh tilt-text.mts
