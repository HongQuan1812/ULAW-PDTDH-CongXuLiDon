"""Chấm chữ đọc được trong khung một dòng. Chạy: python score.py <frames.json> <kết quả.json>
Mỗi khung trong frames.json có thêm "kind": "name" (tên môn) | "grade" (điểm) và "truth": chữ đúng do người đọc ảnh chép lại."""
import json
import re
import sys
import unicodedata
from pathlib import Path


def without_accents(text):
    """Bỏ dấu, hoa thường, dấu câu: như cách app so đoạn trích kiểu Chữ."""
    letters = [char for char in unicodedata.normalize('NFD', text) if not unicodedata.combining(char)]
    return re.sub('[^a-z0-9]+', ' ', ''.join(letters).lower().replace('đ', 'd')).strip()


def with_accents(text):
    """Giữ dấu tiếng Việt, bỏ hoa thường, dấu câu, khoảng trắng."""
    return re.sub(r'\W', '', unicodedata.normalize('NFC', text)).lower()


def is_grade(text, truth):
    """Trong khung chỉ có đúng một số và là điểm đúng."""
    return [number.replace(',', '.') for number in re.findall(r'\d+(?:[.,]\d+)?', text)] == [truth]


if __name__ == '__main__':
    frames, texts = (json.loads(Path(file).read_text(encoding='utf8')) for file in sys.argv[1:3])
    checks = [
        ('Tên môn, bỏ dấu', 'name', lambda text, truth: without_accents(text) == without_accents(truth)),
        ('Tên môn, đúng cả dấu', 'name', lambda text, truth: with_accents(text) == with_accents(truth)),
        ('Ô điểm', 'grade', is_grade),
    ]
    for label, kind, is_right in checks:
        chosen = [frame for frame in frames if frame['kind'] == kind]
        right = sum(is_right(texts[str(frame['id'])], frame['truth']) for frame in chosen)
        print(f'{label}: {right}/{len(chosen)} = {100 * right / max(1, len(chosen)):.1f}%')
