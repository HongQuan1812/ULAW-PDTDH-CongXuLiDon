"""Gộp kết quả của false-block.mts: chặn oan khi gõ đúng, Khớp nhầm khi gõ sai, trước và sau khi ghép box."""
import collections, glob, json

REDO = {"mismatch", "absent", "unread"}
cases = [case for path in sorted(glob.glob("out/app/false-block/*.json")) for case in json.load(open(path))]
right = [case for case in cases if case["typing"] == "gõ đúng"]
percent = lambda part, whole: f"{100 * part / max(whole, 1):.1f}%"

for when in ("before", "after"):
    print("\n==", {"before": "KHÔNG ghép", "after": "CÓ ghép"}[when], "· gõ đúng")
    for kind in ["Điểm", "Tên môn", "Họ tên", "MSSV", "Ngày sinh", None]:
        group = [case for case in right if kind in (None, case["kind"])]
        count = collections.Counter(case[when] for case in group)
        blocked = sum(count[name] for name in REDO)
        print(f"{kind or 'Tất cả':10}", len(group), *(f"{name} {percent(count[name], len(group))}" for name in ("match", "review", "mismatch", "absent", "unread")), "| chặn oan", blocked, percent(blocked, len(group)))
    # Một dòng: tên môn + điểm; đơn k dòng chọn ngẫu nhiên trên cùng ảnh, trung bình theo ảnh
    rows = collections.defaultdict(lambda: collections.defaultdict(bool))
    for case in right:
        if case["kind"] in ("Tên môn", "Điểm"):
            rows[case["page"]][case["row"]] |= case[when] in REDO
    flat = [blocked for page in rows.values() for blocked in page.values()]
    print("dòng", len(flat), percent(sum(flat), len(flat)), end="")
    for size in (3, 5, 10):
        chances = []
        for page in rows.values():
            if len(page) < size: continue
            good, clean = sum(not blocked for blocked in page.values()), 1
            for index in range(size): clean *= max(0, good - index) / (len(page) - index)
            chances.append(1 - clean)
        print(f" · đơn {size} môn {percent(sum(chances), len(chances))}", end="")
    causes = collections.Counter((case["kind"], case["cause"]) for case in right if case[when] in REDO)
    print("\n", causes.most_common(8))

print("\n== Gõ sai: Khớp nhầm (chỉ key gõ sai)")
for typing in dict.fromkeys(case["typing"] for case in cases):
    group = [case for case in cases if case["typing"] == typing and case["isWrong"]]
    if group: print(f"{typing:20}", len(group), *(f"{when}: khớp nhầm {sum(case[when] == 'match' for case in group)}, chặn {percent(sum(case[when] in REDO for case in group), len(group))}" for when in ("before", "after")), sep=" | ")
changes = collections.Counter((case["typing"], case["before"], case["after"]) for case in cases if case["before"] != case["after"])
print("\nĐổi kết quả:", *changes.most_common(), sep="\n  ")

print("\n== Gõ sai, tính cả dòng: mọi ô đều Khớp mới là lọt")
items = collections.defaultdict(list)
for case in cases:
    if case["typing"] != "gõ đúng": items[case["typing"], case["page"], case["row"]].append(case)
for typing in dict.fromkeys(key[0] for key in items):
    group = [item for key, item in items.items() if key[0] == typing and any(case["isWrong"] for case in item)]
    print(f"{typing:20}", len(group), *(f"{when}: lọt {sum(all(case[when] == 'match' for case in item) for item in group)}, chặn {percent(sum(any(case[when] in REDO for case in item) for item in group), len(group))}" for when in ("before", "after")), sep=" | ")
