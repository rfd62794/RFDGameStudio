"""Check, narrow down and draw the roadmap in scrapyard.yaml.

    uv run python docs/roadmap/roadmap.py check
    uv run python docs/roadmap/roadmap.py next
    uv run python docs/roadmap/roadmap.py fit --slices 6
    uv run python docs/roadmap/roadmap.py render
"""
import argparse
import sys
from datetime import date
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "scrapyard.yaml"
VIEW = HERE.parent / "design" / "Scrapyard_Long_Term_Roadmap.md"
ALLOWED = {
    "horizon": ["now", "next", "later", "someday"],
    "approval": ["approved", "paused", "wish", "proposed"],
    "priority": ["must", "should", "could"],
    "status": ["done", "doing", "next", "later", "parked"],
}
MAX_OPEN = 5  # open items in a now or next milestone


def is_open(item):
    return item.get("status") not in ("done", "parked")


def open_items(milestone):
    return [i for i in milestone.get("items", []) if is_open(i)]


def slices(items):
    return sum(i["size"] for i in items)


def check(road):
    """Return a list of problems; empty means the roadmap is sound."""
    bad, items, place, seen = [], {}, {}, set()
    horizons = ALLOWED["horizon"]
    for index, m in enumerate(road["milestones"]):
        mid = m.get("id", f"milestone {index + 1}")
        if mid in seen:
            bad.append(f"{mid}: id used twice")
        seen.add(mid)
        if not str(m.get("you_can") or "").startswith("You can "):
            bad.append(f"{mid}: needs a playable sentence starting 'You can '")
        for field in ("horizon", "approval"):
            if m.get(field) not in ALLOWED[field]:
                bad.append(f"{mid}: {field} must be one of {ALLOWED[field]}")
        if "target" in m and m.get("target_is") not in ("approved", "estimate"):
            bad.append(f"{mid}: a target needs target_is: approved or estimate")
        if not m.get("title") or not m.get("items"):
            bad.append(f"{mid}: needs a title and items")
        for item in m.get("items", []):
            iid = item.get("id")
            if not iid or iid in seen:
                bad.append(f"{mid}: item id missing or used twice: {iid}")
                continue
            seen.add(iid)
            items[iid], place[iid] = item, index
            if not isinstance(item.get("size"), int) or item["size"] < 1:
                bad.append(f"{iid}: size must be a whole number of slices, 1 or more")
            for field in ("priority", "status"):
                if item.get(field) not in ALLOWED[field]:
                    bad.append(f"{iid}: {field} must be one of {ALLOWED[field]}")
            if not item.get("title") or item.get("source") not in road["sources"]:
                bad.append(f"{iid}: needs a title and a source listed under sources")
    if bad:
        return bad

    for iid, item in items.items():
        for need in item.get("needs", []):
            if need not in items:
                bad.append(f"{iid}: needs unknown item {need}")
                continue
            if not is_open(item):
                continue
            other = items[need]
            mine, theirs = (road["milestones"][place[x]] for x in (iid, need))
            if place[need] > place[iid]:
                bad.append(f"{iid} ({mine['horizon']}) needs {need} from a later "
                           f"milestone ({theirs['horizon']})")
            if other["status"] == "parked":
                bad.append(f"{iid}: needs parked item {need}")
            if item["priority"] == "must" and other["priority"] != "must" and is_open(other):
                bad.append(f"{iid}: a must item cannot need {need} ({other['priority']})")

    done, path = set(), []

    def walk(iid):
        if iid in path:
            bad.append("cycle: " + " -> ".join(path[path.index(iid):] + [iid]))
        elif iid not in done:
            path.append(iid)
            for need in items[iid].get("needs", []):
                if need in items:
                    walk(need)
            path.pop()
            done.add(iid)

    for iid in items:
        walk(iid)

    ranks = [horizons.index(m["horizon"]) for m in road["milestones"]]
    if ranks != sorted(ranks):
        bad.append("milestones are out of order: now, then next, later, someday")
    active = [m for m in road["milestones"] if m["horizon"] == "now" and open_items(m)]
    if len({m.get("chain", m["id"]) for m in active}) > 1:
        bad.append("only one milestone (or one chain) may be 'now': "
                   + ", ".join(m["id"] for m in active))
    for m in road["milestones"]:
        count = len(open_items(m))
        if m["horizon"] in ("now", "next") and count > MAX_OPEN:
            bad.append(f"{m['id']}: {count} open items, limit {MAX_OPEN} - break it up")
    return bad


def show_next(road, limit=3):
    items = {i["id"]: i for m in road["milestones"] for i in m["items"]}
    ready = [(m, i) for m in road["milestones"] for i in open_items(m)
             if all(items[n]["status"] == "done" for n in i.get("needs", []))]
    for m, i in ready[:limit]:
        print(f"{i['id']:<12} {i['size']} slice(s)  {i['priority']:<6} {i['status']:<6} "
              f"[{m['id']}] {i['title']}")
    if not ready:
        print("Nothing is unblocked.")


def fit(road, budget):
    """Print the whole milestones that fit, in order, then what is left of the next."""
    left, reached = budget, None
    print(f"Budget: {budget} slice(s). Open work only; sizes are estimates.")
    for m in road["milestones"]:
        todo = open_items(m)
        cost = slices(todo)
        if cost <= left:
            left -= cost
            reached = m
            print(f"  fits  {m['id']:<14} {cost:>2}  (left {left})")
            continue
        print(f"  stop  {m['id']:<14} {cost:>2}  does not fit in {left}")
        must = [i for i in todo if i["priority"] == "must"]
        if must and slices(must) <= left:
            left -= slices(must)
            reached = m
            print(f"  must-only version fits: {slices(must)} slice(s) (left {left})")
            for i in must:
                print(f"    keep  {i['id']:<12} {i['size']}  {i['title']}")
            for i in todo:
                if i not in must:
                    print(f"    cut   {i['id']:<12} {i['size']}  {i['title']} ({i['priority']})")
        elif must:
            print(f"  must-only version needs {slices(must)}: does not fit either")
        else:
            print("  it has no must items")
        break
    print("Playable at the end: " + (reached["you_can"] if reached else "nothing new."))


def short_date(value):
    day = value if isinstance(value, date) else date.fromisoformat(str(value))
    return f"{day:%b} {day.day}"


def target_text(m):
    if "target" not in m:
        return "no date" if m["approval"] == "approved" else m["approval"]
    text = short_date(m["target"])
    if m["target_is"] == "estimate":
        text += " (est.)"
    return text + (" *" if m.get("target_note") else "")


def render(road):
    out = [f"# {road['title']}", "",
           "Generated from `docs/roadmap/scrapyard.yaml`. Do not edit this file by hand.", "",
           f"Updated {short_date(road['updated'])}, {road['updated'].year}. "
           "Size = open slices (1 slice = one build task).", "",
           "| Milestone | You can... | Size | Target |", "|---|---|---|---|"]
    for m in road["milestones"]:
        can = m["you_can"].removeprefix("You can ")
        out.append(f"| {m['title']} | {can} | {slices(open_items(m))} | {target_text(m)} |")
    out += [""]
    out += [f"\\* {m['title']}: {m['target_note']}." for m in road["milestones"]
            if m.get("target_note")]
    out += ["", "Dates shown are owner-approved unless marked (est.). Sizes, priorities, item "
            "split, links and the order after the short story are **proposed**.", "",
            "## Limits", ""]
    out += [f"- {line}" for line in road.get("constraints", [])]
    out += ["", "## Items", "",
            "Each line: item, slices, priority, status, id. **approved** = owner said yes; "
            "**paused** = approved, then set aside for the short story; **wish** = wanted, "
            "no plan approved; **proposed** = not approved.", ""]
    for m in road["milestones"]:
        when = target_text(m) if "target" in m else "no date"
        out += [f"### {m['title']}", "", f"{m['horizon']} · {m['approval']} · {when}", ""]
        if m.get("note"):
            out += [m["note"], ""]
        out += [f"- {i['title']} · {i['size']} · {i['priority']} · {i['status']} · `{i['id']}`"
                for i in m["items"]]
        out += [""]
    out += ["## Cut order", ""]
    out += [f"{n}. {line}" for n, line in enumerate(road["cut_order"], 1)]
    out += ["", f"Never cut: {', '.join(road['never_cut'])}.", "",
            "## How to change this roadmap", "",
            "1. Edit `docs/roadmap/scrapyard.yaml` (dropped ideas go under `retired`).",
            "2. `uv run python docs/roadmap/roadmap.py check`",
            "3. `uv run python docs/roadmap/roadmap.py render`", "",
            "- Narrow: `next` lists 3 unblocked items; `fit --slices N` shows what fits.",
            "- One `now` milestone (or chain) at a time, 5 open items at most; else break it up.",
            "- Every milestone ends in something playable. Short on time: cut could, then should.",
            "- New dates and approvals come from the owner; otherwise mark them proposed or est.",
            ""]
    VIEW.write_text("\n".join(out), encoding="utf-8", newline="\n")
    print(f"Wrote {VIEW.relative_to(HERE.parent.parent).as_posix()}")


def main():
    parser = argparse.ArgumentParser(description="Chimera Scrapyard roadmap")
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("check", "next", "render"):
        commands.add_parser(name)
    commands.add_parser("fit").add_argument("--slices", type=int, required=True)
    args = parser.parse_args()

    road = yaml.safe_load(SOURCE.read_text(encoding="utf-8"))
    problems = check(road)
    if problems:
        print("\n".join(problems))
        sys.exit(f"{len(problems)} problem(s). Fix scrapyard.yaml first.")
    if args.command == "check":
        count = sum(len(m["items"]) for m in road["milestones"])
        print(f"OK: {len(road['milestones'])} milestones, {count} items, 0 problems.")
    elif args.command == "next":
        show_next(road)
    elif args.command == "fit":
        fit(road, args.slices)
    else:
        render(road)


if __name__ == "__main__":
    main()
