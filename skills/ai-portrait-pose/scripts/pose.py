#!/usr/bin/env python3
"""写真动作小工具

  pose.py cut   图 文件夹 3x3 [--box 左,上,右,下]   把九宫格切开放大（行x列，单张图写 1x1）
  pose.py zoom  图 输出.jpg 左,上,右,下             放大图里的一块
  pose.py text  3-7 5-1 ...                         打印动作库里的原文
  pose.py grid  3-7 5-1 ... [--set]                 把几个动作写成一段宫格文字（4、6、9 个都行）；--set 写成一组分开的照片
  pose.py sheet 输出.jpg 3-7 5-1 ... [--plain]      把几个动作的图拼成一张，带编号；--plain 不带编号，当参考图用

左,上,右,下 都是百分比，例如 0,40,100,100 就是下面六成。
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HAN = "零一二三四五六七八九"


def block(i):
    """动作库里一个动作的原文：(名字, 各行, 关键)"""
    m = re.fullmatch(r"([1-8])-([1-9])", i)
    if not m:
        sys.exit(f"没有 {i} 这个编号。动作库是 1-1 到 8-9。")
    t = (ROOT / "references" / f"{m[1]}.md").read_text(encoding="utf-8")
    b = re.search(rf"^## {i} (.+?)\n(.*?)(?=^## |\Z)", t, re.S | re.M)
    rows = re.search(r"^```\n(.*?)\n```", b[2], re.S | re.M)[1].split("\n")[1:]  # 框里第一行是名字
    return b[1], rows, re.search(r"^关键：.*", b[2], re.M)[0]


def text(ids):
    for i in ids:
        name, rows, key = block(i)
        print(f"【{i}】{name}", *rows, key, "", sep="\n")


def grid(ids, apart=False):
    n = len(ids)
    c = 3 if n % 3 == 0 else 2 if n % 2 == 0 else n
    r = n // c
    if apart:
        print(f"一组 {n} 张照片，每张单独一幅画面，同一个人，同一套衣服，每张一个动作。")
    else:
        print(f"{HAN[n] if n < 10 else n}宫格，{r} 行 {c} 列，同一个人做 {n} 个动作，顺序从左到右、从上到下。")
    for k, i in enumerate(ids, 1):
        name, rows, _ = block(i)
        print(f"第 {k} {'张' if apart else '格'}，{name}。{''.join(rows)}")


# ---------- 图 ----------
def tag(im, word, size=44):
    """左上角写编号"""
    from PIL import ImageDraw, ImageFont
    try:
        f = ImageFont.load_default(size=size)
    except TypeError:                                   # 旧版 Pillow
        f = ImageFont.load_default()
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = d.textbbox((22, 16), word, font=f)
    d.rectangle((8, 8, x1 + 14, y1 + 12), fill="white")
    d.text((22, 16), word, font=f, fill=(194, 53, 12), stroke_width=1, stroke_fill=(194, 53, 12))
    return im


def fit(im, h):
    from PIL import Image
    return im.resize((max(1, round(im.width * h / im.height)), h), Image.LANCZOS)


def side(ims, gap=12):
    from PIL import Image
    o = Image.new("RGB", (sum(m.width for m in ims) + gap * (len(ims) - 1), max(m.height for m in ims)), "white")
    x = 0
    for m in ims:
        o.paste(m, (x, 0))
        x += m.width + gap
    return o


def spans(gray, parts, ax):
    """在等分点附近找贯穿整张图的分隔线（白线或黑线都行）；没有线就按等分切"""
    import numpy as np
    n = gray.shape[1 - ax]
    lo, hi = np.percentile(gray, 12, axis=ax), np.percentile(gray, 88, axis=ax)
    cuts = []
    for k in range(1, parts):
        c, r = round(n * k / parts), max(6, round(n * .04))
        a, b = max(1, c - r), min(n - 1, c + r)
        wide = slice(max(0, c - 2 * r), min(n, c + 2 * r))
        up, down = lo[a:b] - np.median(lo[wide]), np.median(hi[wide]) - hi[a:b]
        s = up if up.max() >= down.max() else down
        if s.max() < 14:
            cuts.append((c, c))
            continue
        p = q = int(s.argmax())
        lim = s.max() * .55
        while p > 0 and s[p - 1] > lim:
            p -= 1
        while q < len(s) - 1 and s[q + 1] > lim:
            q += 1
        cuts.append((a + p - 1, a + q + 2))             # 线两边的虚边也去掉
    edge = [0] + [v for c in cuts for v in c] + [n]
    return list(zip(edge[::2], edge[1::2]))


def crop(im, box):
    x0, y0, x1, y1 = [float(v) / 100 for v in box.replace("，", ",").split(",")]
    return im.crop((round(x0 * im.width), round(y0 * im.height), round(x1 * im.width), round(y1 * im.height)))


def cut(src, out, size, box=None):
    from PIL import Image, ImageOps
    im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
    if box:
        im = crop(im, box)
    rows, cols = [int(v) for v in re.split(r"[x×X*]", size)]
    try:
        import numpy as np
        g = np.asarray(im.convert("L")).astype(float)
        xs, ys = spans(g, cols, 0), spans(g, rows, 1)
    except ImportError:
        xs = [(im.width * i // cols, im.width * (i + 1) // cols) for i in range(cols)]
        ys = [(im.height * i // rows, im.height * (i + 1) // rows) for i in range(rows)]
    o = Path(out)
    o.mkdir(parents=True, exist_ok=True)
    k = 0
    for r, (y0, y1) in enumerate(ys, 1):
        line = []
        for x0, x1 in xs:
            k += 1
            m = im.crop((x0, y0, x1, y1))
            fit(m, 1200).save(o / f"{k}.jpg", quality=92)
            line.append((k, m))
        for name, a, b in (("全", 0, 1), ("上半", 0, .56), ("下半", .5, 1)):
            part = [tag(fit(m.crop((0, round(a * m.height), m.width, round(b * m.height))), 800 if name == "全" else 640), str(i)) for i, m in line]
            f = o / f"row{r}{ {'全': '', '上半': '-top', '下半': '-bottom'}[name] }.jpg"
            side(part).save(f, quality=92)
    print(f"切成 {k} 格，在 {o}")
    print(f"先看  row1.jpg … row{rows}.jpg（一排一张，带格子号）")
    print("再对  row1-top.jpg（头和手）、row1-bottom.jpg（腿和脚）…")
    print("单格  1.jpg … ，还看不清就用 zoom 放大")


def zoom(src, out, box):
    from PIL import Image, ImageOps
    m = crop(ImageOps.exif_transpose(Image.open(src)).convert("RGB"), box)
    fit(m, 1100).save(out, quality=93)
    print(Path(out).resolve())


def sheet(out, ids, plain=False):
    from PIL import Image
    for i in ids:
        block(i)                                        # 编号不对就停
    n = len(ids)
    c = n if n <= 3 else 2 if n == 4 else 3
    w, h, gap = 420, 560, 12                            # 每格 3:4，比例不同的图四周补上它自己的底色
    o = Image.new("RGB", (c * w + (c - 1) * gap, -(-n // c) * (h + gap) - gap), "white")
    for k, i in enumerate(ids):
        m = Image.open(ROOT / "assets" / f"{i}.jpg").convert("RGB")
        z = min(w / m.width, h / m.height)
        m = m.resize((round(m.width * z), round(m.height * z)), Image.LANCZOS)
        t = Image.new("RGB", (w, h), m.getpixel((3, 3)))
        t.paste(m, ((w - m.width) // 2, h - m.height))
        o.paste(t if plain else tag(t, i), (k % c * (w + gap), k // c * (h + gap)))
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    o.save(out, quality=90)
    print(Path(out).resolve(), o.size)


def main(a):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    box = None
    if "--box" in a:
        k = a.index("--box")
        box = a[k + 1]
        a = a[:k] + a[k + 2:]
    plain = "--plain" in a
    apart = "--set" in a
    a = [v for v in a if v not in ("--plain", "--set")]
    try:
        cmd, rest = a[0], a[1:]
        if cmd == "text" and rest:
            text(rest)
        elif cmd == "grid" and rest:
            grid(rest, apart)
        elif cmd == "cut":
            cut(rest[0], rest[1], rest[2] if len(rest) > 2 else "3x3", box)
        elif cmd == "zoom":
            zoom(rest[0], rest[1], box or rest[2])
        elif cmd == "sheet" and len(rest) > 1:
            sheet(rest[0], rest[1:], plain)
        else:
            print(__doc__)
    except IndexError:
        print(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
