"""In bảng điểm của các cách: python3 table.py words edges …"""
import json, sys
logs = {mode: {row['name']: row for line in open(f'out/{mode}.log') if line.startswith('{"name"') for row in [json.loads(line)]} for mode in sys.argv[1:]}
for name in sorted({name for log in logs.values() for name in log}):
    print(name[:32].ljust(33), *(f"{mode}: {row['text']}/{row['label']}/{row['truth']} {row['prepare'] + row['cells'] + row['render']}ms {(row['missing'] + row['wrongLabel'])[:2] or ''}".ljust(44) if (row := log.get(name)) else f'{mode}: -' for mode, log in logs.items()))
for mode, log in logs.items():
    print(mode, {key: sum(row[key] for row in log.values()) for key in ('truth', 'text', 'label')})
