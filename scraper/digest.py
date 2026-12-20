"""Daily digest (Phase 9, 2 Dec 2026). Compares the jobs.json from before the
scrape with the one after and writes a Markdown body listing (a) NEW jobs with
fit >= DIGEST_MIN_FIT and (b) strong jobs closing within 3 days. The workflow
posts it as a GitHub issue, which GitHub emails to the repo owner.
Usage: python digest.py OLD.json NEW.json OUT.md  (OUT.md left empty if nothing)"""
import datetime
import json
import sys

DIGEST_MIN_FIT = 50
SITE = "https://liamtp-n.github.io/jobs.html"


def load(p):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f).get("jobs", [])
    except Exception:
        return []


def line(j):
    flags = sorted(set((j.get("flags") or []) + (j.get("advert_flags") or [])))
    bits = [f"**{j.get('fit_score', 0)}**", f"[{j.get('title', '').strip()}]({j.get('url', '')})",
            j.get("organisation", "") or "-"]
    if j.get("closing_iso"):
        bits.append(f"closes {j['closing_iso']}")
    if j.get("salary_text"):
        bits.append(j["salary_text"][:40])
    if flags:
        bits.append("⚠ " + ", ".join(flags))
    return "- " + " · ".join(bits)


def main(old_p, new_p, out_p):
    old_ids = {j.get("id") for j in load(old_p)}
    new = load(new_p)
    today = datetime.date.today()
    fresh = [j for j in new if j.get("id") not in old_ids and (j.get("fit_score") or 0) >= DIGEST_MIN_FIT]
    closing = []
    for j in new:
        c = j.get("closing_iso")
        if c and (j.get("fit_score") or 0) >= DIGEST_MIN_FIT:
            try:
                days = (datetime.date.fromisoformat(c) - today).days
            except ValueError:
                continue  # malformed closing_iso: skip it, do not abort the digest
            if 0 <= days <= 3:
                closing.append(j)
    fresh.sort(key=lambda j: -(j.get("fit_score") or 0))
    closing.sort(key=lambda j: j["closing_iso"])
    body = ""
    if fresh or closing:
        parts = []
        if fresh:
            parts.append(f"### New strong matches ({len(fresh)})\n" + "\n".join(line(j) for j in fresh))
        if closing:
            parts.append(f"### Closing within 3 days ({len(closing)})\n" + "\n".join(line(j) for j in closing))
        parts.append(f"[Open the board]({SITE}) · ⚠ = possible gap found in the advert text; check before applying.")
        body = "\n\n".join(parts)
    with open(out_p, "w", encoding="utf-8") as f:
        f.write(body)
    print(f"digest: {len(fresh)} new, {len(closing)} closing")


if __name__ == "__main__":
    main(*sys.argv[1:4])
