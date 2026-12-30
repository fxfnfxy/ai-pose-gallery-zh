#!/usr/bin/env python3
"""把 skills/ai-portrait-pose 的动作库整理为前端可用的 JSON。

来源：https://github.com/kkkm2238/ai-portrait-pose-skill（fork: fxfnfxy）
动作原文与白模图归原作者所有；本脚本只做结构化整理与图片归档。

用法：
    python scripts/import_portrait_pose_skill.py
    python scripts/import_portrait_pose_skill.py --skill-dir ../ai-portrait-pose-skill
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE_REPO = "https://github.com/kkkm2238/ai-portrait-pose-skill"

METHOD = {
    "principles": [
        "左右按画面看：写「画面左边的手」，不写「左手」。人物面对镜头时，人物的左正好是画面的右。",
        "手和腿认根，不认落点：「画面左边的手」是从画面左边的肩膀伸出来的那只，腿看胯。伸到另一边去的，再补一句落在哪。",
        "侧身时手和腿前后叠在一起，分不出画面左右，改用「靠镜头的手」「远处的腿」；斜着站但画面上分得开，仍用画面左右。",
        "高低用身体当尺子：下巴、肩膀、胸口、腰、胯、膝盖。",
        "头歪多少，看下巴到头顶那条线：10 度以内写「一点」，再多写度数，如「约 15 度」「约 25 度」。",
        "碰到哪里，要写用哪一块碰：手掌、手背、指尖、手腕、小臂。「托着脸」不够，「手掌托着画面左边的脸」才够。",
        "看不见的就说看不见：「背到身后，手藏住」。写它是什么样，少写「不要怎样」；拆动作只写动作和镜头，不写长相、衣服和光。",
    ],
    "steps": [
        "先切开放大：九宫格先按行、列切开；每排再切出上半身和腿脚局部，拿不准就再放大一块。",
        "每一格按顺序看：身体朝向与重心 → 头的歪、转、低、抬 → 两只手从肩到落点 → 两条腿从胯到脚 → 镜头景别与角度。",
        "写：名字 + 身体、头、每只手、腿和脚、镜头。两只手做一样的事合成「两只手」；「关键」只给用户看，不放进复制文字。",
        "拿着字再对一遍图：重点核对左右、交叉腿的先后、头歪角度、胯与上身的方向、手的位置、脚尖方向、抬起小腿的方向。",
        "发给用户：先给普通文字拆解，再给一个可直接复制的代码块；宫格先写清几行几列和顺序，再逐格写动作。",
    ],
    "checks": [
        "左右写反了吗？尤其是交叉的手臂、交叉的腿和背影。",
        "交叉的两条腿，哪条在前？脚落在画面哪边？",
        "头歪了一点却写成摆正？歪了 20 度却只写「一点」？",
        "胯和上身往两个方向走时，只写了一个？",
        "手或杯子差了腰、胸口、肩膀、下巴的一截？",
        "脚是踩平还是点地？脚尖朝哪边？",
        "抬起来的小腿往画面哪边去？",
    ],
}


def parse_tags(skill_md: str) -> list[tuple[str, list[str]]]:
    """从 SKILL.md 的「按需要找」解析检索标签及其动作编号。"""
    i = skill_md.find("按需要找：")
    j = skill_md.find("**报编号**")
    if i < 0 or j < 0:
        raise SystemExit("SKILL.md 中没有找到「按需要找」标签区")
    block = skill_md[i:j]
    tags: list[tuple[str, list[str]]] = []
    for line in block.splitlines():
        line = line.strip()
        if not line.startswith("- ") or "：" not in line:
            continue
        for seg in re.split(r"[；，]", line[2:]):
            seg = seg.strip()
            if not seg:
                continue
            if "：" in seg:
                name, rest = seg.split("：", 1)
            else:
                m = re.match(r"^(.*?\S)\s+((?:[1-8]-[1-9](?:\s+|$))+)$", seg)
                if not m:
                    continue
                name, rest = m.group(1), m.group(2)
            ids = re.findall(r"[1-8]-[1-9]", rest)
            if ids:
                tags.append((name.strip(), ids))
    return tags


def parse_reference(path: Path, group: int) -> tuple[dict, list[dict]]:
    text = path.read_text(encoding="utf-8")
    head = re.search(r"^#\s+第\s*(\d+)\s*组[:：]\s*(.+?)\s*$", text, re.M)
    if not head:
        raise SystemExit(f"无法读取组标题：{path}")
    if int(head.group(1)) != group:
        raise SystemExit(f"组号不匹配：{path} -> {head.group(1)}")
    title = head.group(2).strip()
    intro = ""
    after_head = text[head.end():]
    first_section = re.search(r"^##\s+", after_head, re.M)
    if first_section:
        intro = after_head[: first_section.start()].strip()
    poses: list[dict] = []
    for sec in re.split(r"(?m)^##\s+", after_head)[1:]:
        header = sec.split("\n", 1)[0].strip()
        hm = re.match(r"^([1-8]-[1-9])\s+(.+?)\s*$", header)
        if not hm:
            continue
        pid, heading_name = hm.group(1), hm.group(2)
        code = re.search(r"```\n(.*?)\n```", sec, re.S)
        if not code:
            raise SystemExit(f"{path} 的 {pid} 缺少代码块")
        code_lines = [l.strip() for l in code.group(1).splitlines() if l.strip()]
        name = code_lines[0]
        lines = code_lines[1:]
        if not lines:
            raise SystemExit(f"{path} 的 {pid} 没有动作分解行")
        tip_m = re.search(r"^关键：(.+?)\s*$", sec, re.M)
        tip = tip_m.group(1).strip() if tip_m else ""
        img_m = re.search(r'<img\s+src="\.\./assets/([^"]+)"', sec)
        if not img_m:
            raise SystemExit(f"{path} 的 {pid} 缺少白模图引用")
        poses.append({
            "id": pid,
            "group": group,
            "name": name or heading_name,
            "lines": lines,
            "text": name + "\n" + "\n".join(lines),
            "tip": tip,
            "image": f"img/portrait-pose/tiles/{pid}.jpg",
            "sourceImage": img_m.group(1),
            "tags": [],
        })
    return {"id": group, "title": title, "intro": intro, "sheet": f"img/portrait-pose/sheets/{group}.jpg",
            "poses": [p["id"] for p in poses]}, poses


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--skill-dir", default=str(ROOT / "skills" / "ai-portrait-pose"))
    ap.add_argument("--out", default=str(ROOT / "data" / "portrait-poses-zh.json"))
    args = ap.parse_args()
    skill_dir = Path(args.skill_dir).resolve()
    refs_dir = skill_dir / "references"
    assets_dir = skill_dir / "assets"
    examples_dir = skill_dir / "examples"
    skill_md = (skill_dir / "SKILL.md").read_text(encoding="utf-8")

    tags = parse_tags(skill_md)
    tag_by_id: dict[str, list[str]] = {}
    for tag, ids in tags:
        for pid in ids:
            tag_by_id.setdefault(pid, [])
            if tag not in tag_by_id[pid]:
                tag_by_id[pid].append(tag)

    groups: list[dict] = []
    poses: list[dict] = []
    for n in range(1, 9):
        ref = refs_dir / f"{n}.md"
        if not ref.exists():
            raise SystemExit(f"缺少动作原文：{ref}")
        group, items = parse_reference(ref, n)
        if len(items) != 9:
            raise SystemExit(f"{ref} 应有 9 个动作，实际 {len(items)}")
        for p in items:
            p["tags"] = tag_by_id.get(p["id"], [])
        groups.append(group)
        poses.extend(items)

    if len(poses) != 72:
        raise SystemExit(f"应有 72 个动作，实际 {len(poses)}")

    # 归档白模图与九宫格组图（幂等）
    tiles_out = ROOT / "img" / "portrait-pose" / "tiles"
    sheets_out = ROOT / "img" / "portrait-pose" / "sheets"
    tiles_out.mkdir(parents=True, exist_ok=True)
    sheets_out.mkdir(parents=True, exist_ok=True)
    for p in poses:
        src = assets_dir / p["sourceImage"]
        if not src.exists():
            raise SystemExit(f"缺少白模图：{src}")
        shutil.copy2(src, ROOT / p["image"])
    for g in groups:
        src = examples_dir / f"{g['id']}.jpg"
        if not src.exists():
            raise SystemExit(f"缺少组图：{src}")
        shutil.copy2(src, ROOT / g["sheet"])

    data = {
        "title": "写真动作 Skill",
        "subtitle": "72 个 AI 写真动作 + 一套拆动作方法",
        "source": {
            "repo": SOURCE_REPO,
            "fork": "https://github.com/fxfnfxy/ai-portrait-pose-skill",
            "author": "kkkm2238",
            "revision": "fa525eb",
            "license": "未声明许可证；动作文字与白模图保留原作者署名，不纳入本项目 MIT 代码许可。",
        },
        "stats": {"poses": len(poses), "groups": len(groups), "tags": len(tags)},
        "groups": groups,
        "tags": [{"name": name, "ids": ids} for name, ids in tags],
        "poses": poses,
        "method": METHOD,
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {out}: {len(poses)} poses / {len(groups)} groups / {len(tags)} tags")
    untagged = [p["id"] for p in poses if not p["tags"]]
    if untagged:
        print("untagged:", " ".join(untagged))


if __name__ == "__main__":
    main()
