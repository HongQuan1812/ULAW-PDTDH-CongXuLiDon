"""Nhãn, loại ô do code thật của app gắn (out/app, app-labels.mts) có y hệt bản thực nghiệm đã chốt không (out/text-columns/TEXT, classify_by_signs). python3 app-compare.py"""
import importlib.util, json, pathlib
spec = importlib.util.spec_from_file_location("signs", "special-labels.py"); signs = importlib.util.module_from_spec(spec); spec.loader.exec_module(signs)
NAMES = {"#nhan": "label", "#tieu-de": "title", "#khac": "other", None: "value"}
pages = cells = wrong_labels = wrong_kinds = 0
for path in sorted(pathlib.Path("out/app/pages/app").glob("*.json")):
    app, trial = json.loads(path.read_text()), json.loads(pathlib.Path("out/text-columns/TEXT/pages/app", path.name).read_text())
    kinds = signs.classify_by_signs(signs.upright(trial), trial["letter"])
    pages += 1
    for a, t, kind in zip(app["cells"], trial["cells"], kinds):
        cells += 1
        same = all(a[key] == t[key] for key in ("value", "labels", "inTable"))
        wrong_labels += not same
        # Thực nghiệm chưa gán #header
        bad = a["kind"] != "header" and a["kind"] != NAMES[kind]
        wrong_kinds += bad
        if (not same or bad) and wrong_labels + wrong_kinds < 12: print(path.name, a["kind"], kind, a["inTable"], t["inTable"], a["labels"], t["labels"])
print(pages, "ảnh", cells, "ô; nhãn khác", wrong_labels, "; loại khác", wrong_kinds)
