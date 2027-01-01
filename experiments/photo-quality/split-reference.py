"""Đáp án để kiểm phần tách ô của app: chạy bản Python gốc (split_cut.py của ai-service, commit a80a283) trên ảnh sạch có sẵn → /out/python/<ảnh>.json."""
import json, os, sys
from multiprocessing import Pool
import cv2
sys.path.insert(0, '/app'); from split_cut import split_cut
cv2.setNumThreads(1)
def one(name):
    page, grid = (cv2.imread(f'/clean/{name}.{kind}.png', cv2.IMREAD_GRAYSCALE) for kind in ('clean', 'grid'))
    json.dump(split_cut(page, grid), open(f'/out/python/{name}.json', 'w'))
if __name__ == '__main__':
    os.makedirs('/out/python', exist_ok=True)
    names = sorted(file[:-10] for file in os.listdir('/clean') if file.endswith('.clean.png') and not os.path.exists(f'/out/python/{file[:-10]}.json'))
    with Pool(8) as pool: pool.map(one, names, 1)
    print(len(names), 'ảnh')
