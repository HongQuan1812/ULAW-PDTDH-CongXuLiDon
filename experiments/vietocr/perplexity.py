"""Perplexity của chữ đọc được, bằng mô hình ngôn ngữ nhỏ Qwen3-0.6B-Base: chữ càng giống tiếng Việt thật thì càng thấp.
Chạy: python perplexity.py <kết quả read_pages.json> <tệp ra.json>
Mỗi trang, mỗi cách tách: ghép ô cùng hàng thành một dòng, tính trên mọi dòng: exp(tổng mất mát / tổng token)."""
import json
import math
import sys
from pathlib import Path

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = 'Qwen/Qwen3-0.6B-Base'
BATCH = 64


def page_lines(cells):
    """Ghép ô cùng hàng. Đầu vào: các ô đã đọc. Đầu ra: các dòng chữ (bỏ dòng trống)."""
    lines = {}
    for cell in cells: lines.setdefault(cell['row'], []).append(cell['text'].strip())
    return [' '.join(part for part in parts if part) for _, parts in sorted(lines.items()) if any(parts)]


@torch.no_grad()
def line_losses(model, tokenizer, lines):
    """Tổng mất mát và số token của từng dòng. Đầu vào: mô hình, bộ tách token, các dòng. Đầu ra: [(tổng mất mát, số token)]."""
    found = []
    for start in range(0, len(lines), BATCH):
        # Thêm token đầu câu để token đầu tiên của dòng cũng được chấm
        batch = [tokenizer.eos_token + line for line in lines[start:start + BATCH]]
        encoded = tokenizer(batch, return_tensors='pt', padding=True).to(model.device)
        logits = model(**encoded).logits[:, :-1].float()
        targets = encoded.input_ids[:, 1:]
        mask = encoded.attention_mask[:, 1:].float()
        losses = torch.nn.functional.cross_entropy(logits.transpose(1, 2), targets, reduction='none') * mask
        found += list(zip(losses.sum(1).tolist(), mask.sum(1).tolist()))
    return found


if __name__ == '__main__':
    pages = json.loads(Path(sys.argv[1]).read_text(encoding='utf8'))
    tokenizer = AutoTokenizer.from_pretrained(MODEL)
    tokenizer.padding_side = 'right'
    model = AutoModelForCausalLM.from_pretrained(MODEL, torch_dtype=torch.float16).to('cuda').eval()
    result = {}
    for name, page in pages.items():
        result[name] = {}
        for method in ('rows', 'mask'):
            losses = line_losses(model, tokenizer, page_lines(page[method]))
            loss, tokens = sum(l for l, _ in losses), sum(t for _, t in losses)
            result[name][method] = math.exp(loss / tokens) if tokens else None
    Path(sys.argv[2]).write_text(json.dumps(result), encoding='utf8')
    print('xong', len(result), 'trang')
