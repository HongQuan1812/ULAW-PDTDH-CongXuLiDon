"""Bốc 30 ảnh chưa dùng ở lần đo nào để đo cả luồng (README, Kết quả 8). Ra out/final/rounds.json."""
import json, os, random
os.chdir(os.path.dirname(os.path.abspath(__file__)))
load = lambda path: json.load(open(path, encoding='utf-8'))
used = set(os.listdir('out/in')) | {name for s in ('rounds', 'unseen', 'eye') for part in load(f'out/{s}/rounds.json') for name in part}
pool = sorted(name for name, s in load('../vietocr/out/do-tu-tin/full.json').items() if all(a >= b for a, b in zip(s['new'], (79, 80, 85))) and name not in used)
os.makedirs('out/final/pages', exist_ok=True)
json.dump([random.Random(20270101).sample(pool, 30)], open('out/final/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('còn', len(pool), '· bốc 30')
