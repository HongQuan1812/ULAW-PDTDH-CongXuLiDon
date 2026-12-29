"""Bốc 5 lượt × 30 ảnh không trùng nhau, trong các ảnh app nhận (79 / 80 / 85), bỏ 30 ảnh đã dùng lúc viết luật. Ra out/rounds/rounds.json."""
import json, os, random
os.chdir(os.path.dirname(os.path.abspath(__file__)))
scores = json.load(open('../vietocr/out/do-tu-tin/full.json', encoding='utf-8')); used = set(os.listdir('out/in'))
pool = sorted(name for name, s in scores.items() if all(a >= b for a, b in zip(s['new'], (79, 80, 85))) and name not in used)
picked = random.Random(20261229).sample(pool, 150)
os.makedirs('out/rounds/pages', exist_ok=True)
json.dump([picked[at:at + 30] for at in range(0, 150, 30)], open('out/rounds/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('nhận', len(pool), '· bốc', len(set(picked)))
