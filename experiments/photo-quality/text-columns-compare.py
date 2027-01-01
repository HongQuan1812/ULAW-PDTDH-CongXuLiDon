"""So out/text-columns/<bản> với out/final/alpha: điểm "đúng cả 3" từng nửa hồ sơ (chia như special-labels.py), ảnh hơn, ảnh kém."""
import json, pathlib, re, sys, zlib
here = pathlib.Path(__file__).parent
new, old = [{p["file"]: p for p in json.load(open(path))["pages"]} for path in (pathlib.Path(sys.argv[1]) / "score.json", here / "out/final/alpha/score.json")]
half = lambda name: "AB"[zlib.crc32((re.match(r"BDIEM_[A-Z0-9]+?2(LU|NA)\d{6}", name) or [name])[0].encode()) % 2]
for side in "AB":
    names = [n for n in new if half(n) == side]
    total = sum(new[n]["labelled"] for n in names)
    print(f"Nửa {side}: {len(names)} ảnh, đúng cả 3: {100 * sum(old[n]['allRight'] for n in names) / total:.1f} → {100 * sum(new[n]['allRight'] for n in names) / total:.1f}")
changes = sorted(((new[n]["allRight"] - old[n]["allRight"], n) for n in new))
print("hơn", sum(d > 0 for d, _ in changes), "kém", sum(d < 0 for d, _ in changes))
for d, n in [c for c in changes if c[0]]:
    print(f"{d:+5d} / {new[n]['labelled']:4d}  {half(n)}  {n}")
