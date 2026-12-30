"""Vẽ kết quả trace.mts, trái: vệt bước 2 (xanh dương) · phải: đoạn giữ (xanh lá), bị chê không đều (đỏ), thanh không được giữ (cam). Ghi /out/trace/<ảnh>.view.png."""
import glob, json
from PIL import Image, ImageDraw


def draw(path):
    """Vẽ một ảnh. Đầu vào: tệp .json của trace.mts."""
    base = path[:-5]
    gray = Image.open(base + '.gray.png').convert('L')
    traces = gray.convert('RGB')
    traces.paste((0, 90, 255), (0, 0), Image.open(base + '.traces.png').convert('L'))
    kept = gray.point(lambda level: 128 + level // 2).convert('RGB')
    pen = ImageDraw.Draw(kept)

    def line(bar, start, end, color, width):
        """Vẽ một đoạn của thanh. Đầu vào: thanh, hai đầu đoạn theo chiều dài, màu, bề dày."""
        across = lambda at: bar['start'] + (bar['end'] - bar['start']) * min(1, max(0, (at - bar['from']) / max(1, bar['to'] - bar['from'])))
        points = [(start, across(start)), (end, across(end))]
        pen.line([point[::-1] if bar['isVertical'] else point for point in points], fill=color, width=width)

    bars = json.load(open(path))['bars']
    for bar in bars:
        line(bar, bar['from'], bar['to'], (255, 150, 0), 5)
        for start, end, _ in bar['rejected']:
            line(bar, start, end, (230, 0, 0), 7)
        for start, end in bar['spans']:
            line(bar, start, end, (0, 160, 0), 7)
    sheet = Image.new('RGB', (gray.width * 2 + 20, gray.height), 'white')
    sheet.paste(traces, (0, 0))
    sheet.paste(kept, (gray.width + 20, 0))
    sheet.thumbnail((2600, 2000))
    sheet.save(base + '.view.png')


for path in glob.glob('/out/trace/*.json'):
    draw(path)
