"""Warlock and sorcerer, level by level: every SRD 5.1 spell of their lists
and what happened to it in the stage 13 audit (prompt 13, item 2.3).

    python scripts/warlock_sorcerer_table.py [before.json]

`before.json` is spells.json before the audit; by default it is read from
the `main` branch (git show main:backend/src/main/resources/spells.json).
Writes docs/zlatopryady/spell-audit-warlock-sorcerer.md.

Statuses: «есть» - was there with the class tag; «исправлен тег» - was
there without it; «добавлено» - was not in the catalogue. Below each
class: spells outside the SRD list that carry the tag (official
additions from other books, listed only) and tags taken away.
"""

import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from audit_spell_classes import ALIASES, CLASS_RU, ROOT, SPELLS, SRD, norm  # noqa: E402

OUT = ROOT / "docs" / "zlatopryady" / "spell-audit-warlock-sorcerer.md"
GEN = {"WARLOCK": "колдуна", "SORCERER": "чародея"}


def load_before():
    if len(sys.argv) > 1:
        return json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    raw = subprocess.run(["git", "show", "main:backend/src/main/resources/spells.json"],
                         cwd=ROOT, capture_output=True, check=True).stdout
    return json.loads(raw.decode("utf-8"))


def find(spells, name):
    by_id = {s["id"]: s for s in spells}
    by_name = {norm(s["name"]): s for s in spells}
    return by_id.get(ALIASES.get(name, "")) or by_name.get(norm(name))


def main():
    before = load_before()
    after = json.loads(SPELLS.read_text(encoding="utf-8"))
    srd = json.loads(SRD.read_text(encoding="utf-8"))
    lines = ["# Колдун и чародей: списки SRD 5.1 по кругам", "",
             "Создано `scripts/warlock_sorcerer_table.py`: «было» — `spells.json` до аудита этапа 13 (ветка `main`), "
             "«стало» — после. Статусы: **есть** — было с тегом класса; **исправлен тег** — было без тега; "
             "**добавлено** — заклинания не было в картотеке.", ""]
    for cls in ("WARLOCK", "SORCERER"):
        lines += [f"## {CLASS_RU[cls].capitalize()}", ""]
        counts = {"есть": 0, "исправлен тег": 0, "добавлено": 0}
        srd_ids = set()
        for level in [str(i) for i in range(10)]:
            names = srd[cls].get(level, [])
            if not names:
                continue
            title = "Заговоры" if level == "0" else f"{level} круг"
            lines += [f"### {title}", "", "| Заклинание | SRD | Статус |", "|---|---|---|"]
            for name in names:
                now = find(after, name)
                was = find(before, name)
                assert now and cls in now["classes"], (cls, name)
                srd_ids.add(now["id"])
                status = "добавлено" if not was else ("есть" if cls in was["classes"] else "исправлен тег")
                counts[status] += 1
                lines.append(f"| {now['nameRu']} | {name} | {status} |")
            lines.append("")
        lines.append("Итого: " + ", ".join(f"{k} — {v}" for k, v in counts.items()) + ".")
        lines.append("")
        extra = sorted((s for s in after if cls in s["classes"] and s["id"] not in srd_ids),
                       key=lambda s: (s["level"], s["nameRu"]))
        lines += [f"**Не из списка SRD, но с тегом {GEN[cls]}** (официальные дополнения из других книг):", ""]
        for lv in sorted({s["level"] for s in extra}):
            title = "заговоры" if lv == 0 else f"{lv} круг"
            lines.append(f"- {title}: " + ", ".join(s["nameRu"] for s in extra if s["level"] == lv))
        removed = sorted(s["nameRu"] for s in before if cls in s["classes"]
                         and not any(a["id"] == s["id"] and cls in a["classes"] for a in after))
        lines += ["", f"**Тег {GEN[cls]} снят** (нет ни в SRD, ни в официальных списках): "
                  + (", ".join(removed) or "—") + ".", ""]
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
