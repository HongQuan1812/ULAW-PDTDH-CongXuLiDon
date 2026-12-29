"""Cộng eye_grades.txt theo lượt: đúng = D + d."""
import collections, os
rows = [line.split() for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'eye_grades.txt'), encoding='utf-8') if line[0] != '#']
for name, at in (('điểm cũ', 1), ('điểm mới', 2), ('tên môn cũ', 3), ('tên môn mới', 4)):
    grades = [(int(r[0]), r[at]) for r in rows if r[1] != 'x' and r[at] != '-']; count = collections.Counter(g for _, g in grades)
    rounds = ' '.join('%d/%d' % (sum(g in 'Dd' for g in part), len(part)) for part in ([g for n, g in grades if (n - 1) // 30 == k] for k in range(5)))
    print(name, '| đúng', count['D'] + count['d'], '/', len(grades), '| lượt', rounds, '|', dict(count))
both = lambda r, i: r[i] in 'Dd' and r[i + 2] in 'Dd'
full = [r for r in rows if r[1] not in 'x-']
print('đúng cả hai', sum(both(r, 1) for r in full), '->', sum(both(r, 2) for r in full), '/', len(full))
for name, i in (('điểm', 1), ('tên môn', 3)):
    print(name, 'cũ sai mới đúng', [r[0] for r in full if r[i] not in 'Dd' and r[i + 1] in 'Dd'], '· cũ đúng mới sai', [r[0] for r in full if r[i] in 'Dd' and r[i + 1] not in 'Dd'])
