"""Dính dòng có báo đúng trang hỏng không: bảng văn bản nghiêng, rồi các ảnh thật bị chặn thêm. Chạy sau tilt-text.sh (out/tilt), split-check.mts (out/split/app)."""
import json, pathlib, re, unicodedata
from collections import Counter
LIMIT = 60
words = lambda text: Counter(w for w in re.findall(r'\w+', unicodedata.normalize('NFC', text)) if w.strip('_'))
load = lambda folder: {path.name[:-5]: json.load(open(path))['mergedLines'] for path in pathlib.Path(folder).glob('*.json')}
passes = lambda m: m['hasText'] and m['confidence'] >= 60 and m['realWords'] >= 65 and m['coverage'] >= 65

print('Văn bản nghiêng: % số từ đọc đúng | dính dòng | ba số đo chữ, nghiêng 4° có chặn không')
for name, merged in sorted(load('out/tilt/read').items()):
    run = json.load(open(f'out/tilt/read/{name}.json')); doc = name[:-4]
    truth, read = words(open(f"out/tilt/img/{doc.split('_')[0]}.truth").read()), words(' '.join(c['text'] for c in run['page']['cells']))
    print(f"{doc:15}{100 * sum((truth & read).values()) / sum(truth.values()):6.1f} |{merged:4} {'CHẶN' if merged > LIMIT else '    '} | {'cho qua' if passes(run['measure']) and run['photo']['tilt'] <= 4 else 'chặn'}")

readable = json.load(open('out/app/readable.json'))['app']
real = load('out/split/app'); counts = Counter()
print('Ảnh thật dính dòng trên 40%: % số ô đọc được')
for name, merged in sorted(real.items(), key=lambda item: -item[1]):
    passed = passes(json.load(open(f'out/app/pages/app/{name}.json'))['measure']); blocked = merged > LIMIT
    counts[(passed, blocked)] += 1
    if merged > 40: print(f"{name:45}{merged:4} {'CHẶN' if blocked else '    '} đọc được {readable[name]['share'] * 100:.0f}%" if name in readable else f'{name:45}{merged:4} {"CHẶN" if blocked else "    "} chưa có đáp án', '' if passed else '(ba số đo cũ đã chặn)')
print('ba số đo cho qua / dính dòng chặn thêm:', counts[(True, False)] + counts[(True, True)], '/', counts[(True, True)])
