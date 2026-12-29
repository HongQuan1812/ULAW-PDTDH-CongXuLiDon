"""Bốc 30 ảnh chưa dùng lần nào (ngoài 30 ảnh Kết quả 1 và 150 ảnh Kết quả 2). Ra out/unseen/rounds.json."""
import json, os, random
os.chdir(os.path.dirname(os.path.abspath(__file__)))
scores = json.load(open('../vietocr/out/do-tu-tin/full.json', encoding='utf-8'))
used = set(os.listdir('out/in')) | set(sum(json.load(open('out/rounds/rounds.json', encoding='utf-8')), []))
pool = sorted(name for name, s in scores.items() if all(a >= b for a, b in zip(s['new'], (79, 80, 85))) and name not in used)
os.makedirs('out/unseen/pages', exist_ok=True)
json.dump([random.Random(20261230).sample(pool, 30)], open('out/unseen/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(pool), 30)
