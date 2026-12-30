"""Ghép ảnh gốc | mask trước | mask sau để xem bằng mắt, in số điểm kẻ thêm / mất. Chạy sau masks.mts. Ghi /out/compare/<ảnh>.png."""
import glob, os
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter, ImageOps

HEIGHT = 1000


def rules(mask):
    """Mask thu nhỏ 4 lần. Đầu vào: ảnh mask. Đầu ra: mảng đúng / sai."""
    return np.asarray(mask.resize((mask.width // 4, mask.height // 4), Image.BOX)) > 40


def widen(marks):
    """Nới kẻ 2 điểm mỗi phía, để lệch chút không tính là mất. Đầu vào, đầu ra: mảng đúng / sai."""
    return np.asarray(Image.fromarray(marks).convert('L').filter(ImageFilter.MaxFilter(5))) > 0


def compare(path):
    """Ghép hình, đếm kẻ thêm và mất của một ảnh. Đầu vào: tệp mask mới. Đầu ra: (tên, thêm, mất)."""
    name = os.path.basename(path)[:-4]
    before, after = (Image.open(file).convert('L') for file in (f'/masks/{name}.grid.png', path))
    width = before.width * HEIGHT // before.height
    show = lambda mask: mask.filter(ImageFilter.MaxFilter(3)).resize((width, HEIGHT), Image.BOX).point(lambda level: 255 if level > 50 else 0)
    photo = ImageOps.exif_transpose(Image.open(f'/images/{name}')).convert('RGB').resize((width, HEIGHT))
    sheet = Image.new('RGB', (width * 3 + 20, HEIGHT), (230, 120, 0))
    for index, part in enumerate((photo, show(before), show(after))):
        sheet.paste(part.convert('RGB'), (index * (width + 10), 0))
    sheet.save(f'/out/compare/{name}.png')
    old, new = rules(before), rules(after)
    return name, int((new & ~widen(old)).sum()), int((old & ~widen(new)).sum())


os.makedirs('/out/compare', exist_ok=True)
with ThreadPoolExecutor(5) as pool:
    results = sorted(pool.map(compare, glob.glob('/out/masks/*.png')), key=lambda row: row[2] - row[1])
print(len(results), 'ảnh · tên · thêm · mất')
for row in results:
    print(*row)
