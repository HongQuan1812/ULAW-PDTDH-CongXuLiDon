"""Ghép nhiều hình xem vào một tấm: python sheet.py <tệp ra> <tên ảnh>..."""
import sys, os
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/out/view')
sheet = Image.new('RGB', (2000, 1000 * ((len(sys.argv) - 1) // 2)), 'white')
for at, name in enumerate(sys.argv[2:]):
    image = Image.open(name + '.jpg'); image.thumbnail((990, 990)); sheet.paste(image, (at % 2 * 1000, at // 2 * 1000))
sheet.save('../' + sys.argv[1], quality=85)
