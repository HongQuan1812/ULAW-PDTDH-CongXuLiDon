"""Đọc thử k ô có chọn đúng chiều không (probe.json), so với "xoay" của đáp án."""
import json, os
P = json.load(open("out/turn/probe.json")); up = set(json.load(open("out/turn/upside.json")))
mean = lambda cells: sum(p for _, p in cells) / max(1, len(cells))
side = set()
for n in P:
    run = json.load(open(f"out/v12/pages/app/{n}.json")); turn = json.load(open(f"../ground-truth/out/{n}.json"))["xoay"]
    if (run["turned"], turn) == (False, 270): side.add(n)
print(len(P), "ảnh; ngược", len(up), "; nằm ngang mà app không nhận ra", len(side))
for k in (4, 8, 12, 16, 20, 24):
    gap = {n: mean(b[:k]) - mean(a[:k]) for n, (a, b) in P.items() if n not in side}
    wrong = [n for n, g in gap.items() if (g > 0) != (n in up)]
    print(k, "ô: nhầm", len(wrong), [(n[6:], round(gap[n], 2)) for n in wrong][:6], "| ngược: cách biệt nhỏ nhất", round(min(gap[n] for n in up), 2), "| thường: lớn nhất", round(max(g for n, g in gap.items() if n not in up), 2))
gap = {n: mean(b) - mean(a) for n, (a, b) in P.items()}
print("sát nhất:", sorted(((round(abs(g), 2), n[6:], len(P[n][0])) for n, g in gap.items()))[:8])
print("nằm ngang:", [(n[6:], round(mean(P[n][0]), 2), round(mean(P[n][1]), 2)) for n in side])
