"""Gộp số của official.py và measure-pages.mts thành bảng chính thức: python3 official-sum.py (đọc out/official, out/turn/official)."""
import glob, json, statistics

times = json.load(open("out/turn/official/time.json"))
for way in ("v12", "alpha"):
    pages = {}
    for folder in (f"rest-{way}", way):
        for file in glob.glob(f"out/official/{folder}/measure-*.json"):
            pages.update(json.load(open(file)))
    seconds = [page[way] for page in times.values()]
    print(way, len(pages), "ảnh | tự tin, từ đúng, độ phủ", *[round(sum(m[i] for m in pages.values()) / len(pages), 1) for i in range(3)],
          "| đạt 60/65/65", sum(m[0] >= 60 and m[1] >= 65 and m[2] >= 65 for m in pages.values()),
          "| giây: trung bình", round(statistics.mean(seconds), 1), "trung vị", round(statistics.median(seconds), 1), "lâu nhất", round(max(seconds), 1))
print("từng khâu, trung bình", {step: round(statistics.mean(page[step] for page in times.values()), 2) for step in ("cells", "split", "probe", "read", "flip")})
