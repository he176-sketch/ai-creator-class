"""检查课堂练习单格式。独立于出卷脚本，不联网。"""
import json
import math
from pathlib import Path
import sys

def require(ok, message):
    if not ok:
        raise ValueError(message)

def words(obj, names):
    require(isinstance(obj, dict), "缺少一组内容")
    for name in names.split():
        value = obj.get(name)
        require(isinstance(value, str) and value.strip() and len(value) <= 500, f"请检查 {name} 文本")

def check(s):
    words(s, "grade topic unit cause tip")
    require(s.get("version") == 1 and type(s.get("demo")) is bool, "请检查版本及示范标记")
    if "requestId" in s:
        words(s, "requestId")
    require(isinstance(s.get("history"), list) and 1 <= len(s["history"]) <= 3, "需要一至三道原题")
    for row in s["history"]:
        words(row, "question work")
    require(isinstance(s.get("tasks"), list) and len(s["tasks"]) == 3, "需要三道练习")
    for task in s["tasks"]:
        words(task, "question hint solution")
        require(isinstance(task.get("fields"), list) and 1 <= len(task["fields"]) <= 3, "每题需一至三个空")
        for field in task["fields"]:
            words(field, "label")
            val = field.get("answer")
            require(type(val) in (int,float) and math.isfinite(val) and abs(val) <= 10**12, "答案应为有限数值，绝对值不超过一万亿")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("请提供一个练习单文件路径。")
    try:
        f=Path(sys.argv[1])
        require(f.stat().st_size <= 65536, "文件不能超过 64 KB")
        check(json.loads(f.read_text(encoding="utf-8-sig")))
    except (OSError, ValueError, OverflowError) as exc:
        sys.exit(str(exc))
    print("格式通过。请另行复核题意和答案。")
