"""Bốc 5 lượt × 30 ảnh để chấm mắt, không trùng ảnh nào của các lần đo trước. Ra out/eye/rounds.json."""
import json, os, random
os.chdir(os.path.dirname(os.path.abspath(__file__)))
load = lambda path: json.load(open(path, encoding='utf-8'))
used = set(os.listdir('out/in')) | {name for s in ('rounds', 'unseen') for part in load(f'out/{s}/rounds.json') for name in part}
pool = sorted(name for name, s in load('../vietocr/out/do-tu-tin/full.json').items() if all(a >= b for a, b in zip(s['new'], (79, 80, 85))) and name not in used)
picked = random.Random(20261231).sample(pool, 150)
os.makedirs('out/eye/pages', exist_ok=True)
json.dump([picked[at:at + 30] for at in range(0, 150, 30)], open('out/eye/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(pool), len(set(picked)))
