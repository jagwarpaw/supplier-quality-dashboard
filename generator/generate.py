"""Fake supplier quality data for the supplier quality dashboard.

Every company, person and part here is fictional. The data is shaped like a
mid-size medtech supply base in EMEA, with five planted stories so every view
has something real to show (see STORIES below).

Run:  python3 generator/generate.py   (writes site/data.json)
Same seed, same data. Weights, bands and 8D times come from settings.json.
Standard library only.
"""

import json
import math
import random
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "site" / "data.json"
SETTINGS = json.loads((HERE / "settings.json").read_text())

rng = random.Random(SETTINGS["seed"])
TODAY = date.fromisoformat(SETTINGS["today"])


# ---------------------------------------------------------------- calendar
def month_start(d):
    return d.replace(day=1)


def add_months(d, n):
    y, m = divmod(d.month - 1 + n, 12)
    return date(d.year + y, m + 1, 1)


LAST_FULL = add_months(month_start(TODAY), -1)              # Nov 2026
MONTHS = [add_months(LAST_FULL, -i) for i in range(SETTINGS["months"] - 1, -1, -1)]
FIRST = MONTHS[0]
SEASON = {1: 1.0, 2: 1.0, 3: 1.1, 4: 1.0, 5: 1.05, 6: 1.0,
          7: 0.85, 8: 0.6, 9: 1.1, 10: 1.1, 11: 1.05, 12: 0.75}


def mkey(d):
    return d.strftime("%Y-%m")


def workdays_after(d, n):
    while n > 0:
        d += timedelta(days=1)
        if d.weekday() < 5:
            n -= 1
    return d


# ---------------------------------------------------------------- master data
SQES = ["A. Visser", "M. Kowalczyk", "L. Fournier", "S. Brennan"]

COMMODITIES = {
    "Machined metal": ["Burr", "Dimension out of tolerance", "Surface finish", "Thread defect", "Wrong material cert"],
    "Injection-moulded plastics": ["Short shot", "Flash", "Sink marks", "Contamination", "Dimension out of tolerance"],
    "PCBA and electronics": ["Solder defect", "Wrong component", "Missing component", "Functional test fail", "ESD damage"],
    "Cables and harnesses": ["Crimp defect", "Wrong length", "Insulation damage", "Continuity fail", "Labelling"],
    "Sterile barrier packaging": ["Seal integrity", "Pinhole", "Print defect", "Particulate", "Wrong dimension"],
}

# id, name, country, commodity, criticality, base ppm, base on-time rate
SUPPLIERS = [
    ("SUP-001", "Aldenmoor Precision GmbH", "Germany", "Machined metal", "A", 250, 0.96),
    ("SUP-002", "Brekkel Fijnmechanica BV", "Netherlands", "Machined metal", "B", 400, 0.94),
    ("SUP-003", "Corvane Usinage SAS", "France", "Machined metal", "B", 600, 0.92),
    ("SUP-004", "Dunmara Engineering Ltd", "Ireland", "Machined metal", "A", 300, 0.95),
    ("SUP-005", "Ostravik Strojirny s.r.o.", "Czechia", "Machined metal", "C", 900, 0.90),
    ("SUP-006", "Eskelund Kunststoff GmbH", "Germany", "Injection-moulded plastics", "A", 350, 0.95),
    ("SUP-007", "Valtessa Stampaggio S.r.l.", "Italy", "Injection-moulded plastics", "A", 300, 0.95),   # story 1
    ("SUP-008", "Plastimor Polska Sp. z o.o.", "Poland", "Injection-moulded plastics", "B", 700, 0.91),
    ("SUP-009", "Fennwick Polymers Ltd", "Ireland", "Injection-moulded plastics", "B", 450, 0.93),
    ("SUP-010", "Moulages Ternier SA", "France", "Injection-moulded plastics", "C", 1100, 0.89),
    ("SUP-011", "Kalvenhof Elektronik GmbH", "Germany", "PCBA and electronics", "A", 300, 0.94),         # story 2
    ("SUP-012", "Brightwater Circuits BV", "Netherlands", "PCBA and electronics", "A", 200, 0.97),
    ("SUP-013", "Tisza Elektro Kft.", "Hungary", "PCBA and electronics", "B", 650, 0.92),               # story 4
    ("SUP-014", "Lumareo Elettronica S.r.l.", "Italy", "PCBA and electronics", "B", 500, 0.93),
    ("SUP-015", "Wroclawska Elektronika Sp. z o.o.", "Poland", "PCBA and electronics", "C", 800, 0.90),
    ("SUP-016", "Harnessa Kabeltechnik GmbH", "Germany", "Cables and harnesses", "B", 400, 0.94),
    ("SUP-017", "Celtic Loom Systems Ltd", "Ireland", "Cables and harnesses", "B", 350, 0.95),
    ("SUP-018", "Brnovak Kabely a.s.", "Czechia", "Cables and harnesses", "C", 700, 0.91),
    ("SUP-019", "Danubia Wire Kft.", "Hungary", "Cables and harnesses", "B", 150, 0.78),                  # story 5
    ("SUP-020", "Faisceaux Loirac SAS", "France", "Cables and harnesses", "C", 900, 0.90),
    ("SUP-021", "Sterivane Packaging BV", "Netherlands", "Sterile barrier packaging", "A", 150, 0.97),    # story 3
    ("SUP-022", "Emballages Corvel SAS", "France", "Sterile barrier packaging", "A", 250, 0.95),
    ("SUP-023", "Pakmed Opakowania Sp. z o.o.", "Poland", "Sterile barrier packaging", "B", 400, 0.93),
    ("SUP-024", "Imballi Serrano S.r.l.", "Italy", "Sterile barrier packaging", "B", 350, 0.94),
    ("SUP-025", "Northgate Medical Packaging Ltd", "Ireland", "Sterile barrier packaging", "A", 200, 0.96),
]

STORIES = {
    "SUP-007": "Slides from green to red over the last six months, driven by one repeat defect (short shot on one part).",
    "SUP-011": "Went red after a solder defect escape; recovered once the SCAR was closed and verified effective.",
    "SUP-021": "Critical supplier whose ISO 13485 certificate expires within 60 days.",
    "SUP-013": "PPAP backlog on one supplier that blocks the Project Aurora launch on 2027-02-15.",
    "SUP-019": "Excellent quality but poor delivery, so the sub-scores disagree.",
}


def ppm_profile(sid, base, i, n):
    """Monthly target ppm. i = month index, n = number of months."""
    from_end = n - 1 - i
    if sid == "SUP-007":                       # slide over last 6 months
        return base if from_end >= 6 else base * (1 + (6 - from_end) * 3.5)
    if sid == "SUP-011":                       # bad 13..8 months ago, then recover
        return base * 5 if 8 <= from_end <= 13 else base * (0.8 if from_end < 8 else 1)
    return base * rng.uniform(0.6, 1.4)


def otd_profile(sid, base, i, n):
    if sid == "SUP-019":
        return base + rng.uniform(-0.05, 0.03)
    return min(0.995, base + rng.uniform(-0.04, 0.03))


# ---------------------------------------------------------------- generate
def poisson(lam):
    if lam > 30:
        return max(0, round(rng.gauss(lam, math.sqrt(lam))))
    L, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= L:
            return k
        k += 1


def build():
    suppliers, parts = [], []
    for sid, name, country, comm, crit, ppm, otd in SUPPLIERS:
        cert_type = "ISO 13485" if crit in "AB" or comm == "Sterile barrier packaging" else "ISO 9001"
        expiry = TODAY + timedelta(days=rng.randint(120, 900))
        if sid == "SUP-021":
            expiry = TODAY + timedelta(days=41)
        interval = {"A": 365, "B": 730, "C": 1095}[crit]
        last_audit = TODAY - timedelta(days=rng.randint(30, interval - 10))
        if sid == "SUP-010":                     # one surveillance audit slipped
            last_audit = TODAY - timedelta(days=interval + 23)
        suppliers.append({
            "id": sid, "name": name, "country": country, "commodity": comm,
            "criticality": crit, "status": "Approved", "owner": SQES[int(sid[-3:]) % 4],
            "certificate": cert_type, "certificate_expiry": expiry.isoformat(),
            "last_audit": last_audit.isoformat(),
            "next_audit": (last_audit + timedelta(days=interval)).isoformat(),
            "story": STORIES.get(sid, ""),
        })
        for k in range(rng.randint(4, 8)):
            parts.append({
                "id": f"P-{sid[-3:]}-{k + 1:02d}", "supplier": sid,
                "description": f"{comm.split()[0]} component {k + 1}",
                "revision": rng.choice("ABCD"), "ctq": rng.random() < 0.2,
                "status": "Qualified",
            })
    by_sup = {}
    for p in parts:
        by_sup.setdefault(p["supplier"], []).append(p)
    sup_map = {s["id"]: s for s in suppliers}

    # receipts and incoming NCs
    receipts, ncs = [], []
    n = len(MONTHS)
    for sid, name, country, comm, crit, base_ppm, base_otd in SUPPLIERS:
        for i, m in enumerate(MONTHS + [month_start(TODAY)]):
            ppm = ppm_profile(sid, base_ppm, min(i, n - 1), n)
            otd = otd_profile(sid, base_otd, min(i, n - 1), n)
            last_day = TODAY.day if m == month_start(TODAY) else 28
            lots = poisson(10 * SEASON[m.month] * (last_day / 28))
            for _ in range(lots):
                part = rng.choice(by_sup[sid])
                if sid == "SUP-007" and i >= n - 6 and rng.random() < 0.6:
                    part = by_sup[sid][0]
                d = m + timedelta(days=rng.randint(0, last_day - 1))
                qty = rng.choice([250, 500, 1000, 2000, 5000])
                on_time = rng.random() < otd
                lot = {"id": f"L-{len(receipts) + 1:05d}", "supplier": sid, "part": part["id"],
                       "date": d.isoformat(), "qty": qty, "rejected": 0, "result": "Accepted",
                       "on_time": on_time}
                if rng.random() < min(0.6, ppm / 32000):
                    lot["rejected"] = max(1, round(qty * rng.uniform(0.015, 0.065)))
                    lot["result"] = "Rejected"
                    cats = COMMODITIES[comm]
                    cat = cats[0] if sid == "SUP-007" and i >= n - 6 else rng.choice(cats)
                    if sid == "SUP-011" and 8 <= n - 1 - i <= 13:
                        cat = "Solder defect"
                    nc = make_nc(sid, part["id"], d, "Incoming", cat, lot["rejected"], lot["id"])
                    if sid == "SUP-007" and i >= n - 6:
                        nc["severity"] = "Major"
                    ncs.append(nc)
                receipts.append(lot)

    # in-process and field NCs (not tied to a lot)
    for _ in range(round(len(ncs) * 0.3)):
        sid = rng.choice(SUPPLIERS)[0]
        part = rng.choice(by_sup[sid])
        d = FIRST + timedelta(days=rng.randint(0, (TODAY - FIRST).days))
        where = "In-process" if rng.random() < 0.75 else "Field / complaint"
        ncs.append(make_nc(sid, part["id"], d, where, rng.choice(COMMODITIES[sup_map[sid]["commodity"]]),
                           rng.randint(1, 40), None))
    ncs.sort(key=lambda x: x["date"])
    for k, nc in enumerate(ncs):
        nc["id"] = f"NC-{k + 1:04d}"
    mark_repeats(ncs)

    scars = make_scars(ncs)
    ppaps = make_ppaps(parts, by_sup)
    audits = make_audits(suppliers)
    scorecards = make_scorecards(suppliers, receipts, scars, ppaps)

    # supplier status follows the latest band
    latest = {s["supplier"]: s for s in scorecards if s["month"] == mkey(LAST_FULL)}
    for s in suppliers:
        if latest[s["id"]]["band"] == "red":
            s["status"] = "Conditional"
    return {
        "meta": {"generated_for": SETTINGS["today"], "seed": SETTINGS["seed"], "fictional": True,
                 "settings": {k: v for k, v in SETTINGS.items() if not k.startswith("_")},
                 "months": [mkey(m) for m in MONTHS]},
        "suppliers": suppliers, "parts": parts, "receipts": receipts, "ncs": ncs,
        "scars": scars, "ppaps": ppaps, "audits": audits, "scorecards": scorecards,
    }


def make_nc(sid, part, d, where, cat, qty, lot):
    sev = rng.choices(["Minor", "Major", "Critical"], [0.55, 0.38, 0.07])[0]
    if where == "Field / complaint" and sev == "Minor":
        sev = "Major"
    return {"id": None, "supplier": sid, "part": part, "date": d.isoformat(), "detection": where,
            "category": cat, "qty": qty, "severity": sev, "lot": lot,
            "disposition": rng.choice(["Return to supplier", "Scrap", "Rework", "Use as is"]),
            "cost_eur": round(qty * rng.uniform(4, 30) + (1500 if where == "Field / complaint" else 150)),
            "repeat": False}


def mark_repeats(ncs):
    seen = {}
    for nc in ncs:
        key = (nc["supplier"], nc["part"], nc["category"])
        d = date.fromisoformat(nc["date"])
        prev = seen.get(key)
        if prev and (d - prev).days <= 365:
            nc["repeat"] = True
        seen[key] = d


STAGES = ["containment", "root_cause", "corrective_action", "effectiveness"]


def make_scars(ncs):
    days = SETTINGS["scar_stage_days"]
    scars, open_for = [], {}
    for nc in ncs:
        trigger = nc["severity"] in ("Major", "Critical") and (nc["repeat"] or nc["severity"] == "Critical"
                                                               or rng.random() < 0.85)
        if not trigger:
            continue
        key = (nc["supplier"], nc["category"])
        if key in open_for and nc["date"] <= open_for[key]["_until"]:
            open_for[key]["ncs"].append(nc["id"])
            continue
        issue = date.fromisoformat(nc["date"]) + timedelta(days=rng.randint(1, 5))
        if issue > TODAY:
            continue
        due = {
            "containment": workdays_after(issue, days["containment"]),
            "root_cause": issue + timedelta(days=days["root_cause"]),
            "corrective_action": issue + timedelta(days=days["corrective_action"]),
            "effectiveness": issue + timedelta(days=days["effectiveness"]),
        }
        story_slow = nc["supplier"] == "SUP-007" and (TODAY - issue).days < 200
        slow = story_slow or nc["supplier"] in ("SUP-010", "SUP-015", "SUP-023") or (
            nc["supplier"] not in STORIES and rng.random() < 0.5)
        done, cursor = {}, issue
        for st in STAGES:
            planned = (due[st] - cursor).days
            actual = cursor + timedelta(days=max(1, round(planned * (rng.uniform(1.1, 2.2) if slow
                                                                      else rng.uniform(0.5, 1.05)))))
            if actual > TODAY:
                break
            done[st] = actual
            cursor = actual
        if nc["supplier"] == "SUP-011" and len(done) == 4:
            pass  # the recovery story: closed and effective
        stage = next((s for s in STAGES if s not in done), "closed")
        scar = {
            "id": f"SCAR-{len(scars) + 1:03d}", "supplier": nc["supplier"], "ncs": [nc["id"]],
            "category": nc["category"], "issued": issue.isoformat(), "stage": stage,
            "status": "Closed" if stage == "closed" else "Open",
            "due": {s: due[s].isoformat() for s in STAGES},
            "done": {s: done[s].isoformat() for s in done},
            "closed": done["effectiveness"].isoformat() if stage == "closed" else None,
            "owner": SQES[int(nc["supplier"][-3:]) % 4],
            "_until": (issue + timedelta(days=days["effectiveness"])).isoformat(),
        }
        scars.append(scar)
        open_for[key] = scar
    for s in scars:
        del s["_until"]
    return scars


def make_ppaps(parts, by_sup):
    ppaps = []
    reasons = ["New part", "Design change", "New source", "Tooling move"]
    for _ in range(54):
        p = rng.choice(parts)
        req = FIRST + timedelta(days=rng.randint(0, (TODAY - FIRST).days - 20))
        due = req + timedelta(days=rng.choice([30, 45, 60]))
        sub = due + timedelta(days=rng.randint(-15, 20))
        first_pass = rng.random() < 0.75
        decided = sub + timedelta(days=rng.randint(5, 25))
        if sub > TODAY:
            status, sub, decided = "Requested", None, None
        elif decided > TODAY:
            status, decided = "Under review", None
        else:
            status = "Approved" if first_pass or rng.random() < 0.8 else "Rejected"
        ppaps.append(ppap_row(p, rng.choice(reasons), req, due, sub, decided, status,
                              first_pass if decided else None, None))
    # story 4: backlog at SUP-013 blocking a launch
    launch = date(2027, 2, 15)
    for p in by_sup["SUP-013"][:5]:
        req = TODAY - timedelta(days=rng.randint(70, 100))
        due = req + timedelta(days=45)
        sub = due + timedelta(days=rng.randint(5, 20)) if rng.random() < 0.4 else None
        ppaps.append(ppap_row(p, "New part", req, due, sub, None,
                              "Under review" if sub else "Requested", None, "Aurora launch " + launch.strftime("%d %b")))
    ppaps.sort(key=lambda x: x["requested"])
    for k, x in enumerate(ppaps):
        x["id"] = f"PPAP-{k + 1:03d}"
    return ppaps


def ppap_row(p, reason, req, due, sub, decided, status, first_pass, blocks):
    return {"id": None, "part": p["id"], "supplier": p["supplier"], "reason": reason,
            "level": rng.choice([2, 3, 3, 3, 4]), "requested": req.isoformat(), "due": due.isoformat(),
            "submitted": sub.isoformat() if sub else None, "decided": decided.isoformat() if decided else None,
            "status": status, "first_pass": first_pass, "blocks": blocks}


def make_audits(suppliers):
    audits = []
    for s in suppliers:
        audits.append({"supplier": s["id"], "date": s["last_audit"], "type": "Surveillance",
                       "result": rng.choices(["Pass", "Pass with findings"], [0.6, 0.4])[0],
                       "major": 0, "minor": rng.randint(0, 3), "observations": rng.randint(0, 4)})
    for sid, d in (("SUP-007", TODAY - timedelta(days=12)), ("SUP-011", TODAY - timedelta(days=330))):
        audits.append({"supplier": sid, "date": d.isoformat(), "type": "For-cause",
                       "result": "Fail" if sid == "SUP-007" else "Pass with findings",
                       "major": 2 if sid == "SUP-007" else 1, "minor": 3, "observations": 2})
    for s in rng.sample(suppliers, 3):
        audits.append({"supplier": s["id"], "date": (TODAY - timedelta(days=rng.randint(400, 700))).isoformat(),
                       "type": "Process", "result": "Pass", "major": 0, "minor": rng.randint(0, 2),
                       "observations": rng.randint(1, 3)})
    audits.sort(key=lambda a: a["date"])
    for k, a in enumerate(audits):
        a["id"] = f"AUD-{k + 1:03d}"
    return audits


# ---------------------------------------------------------------- scoring
def clamp(x, lo=0.0, hi=100.0):
    return max(lo, min(hi, x))


def make_scorecards(suppliers, receipts, scars, ppaps):
    w, bands = SETTINGS["weights"], SETTINGS["bands"]
    zero_ppm, zero_otd = SETTINGS["quality_ppm_zero_score"], SETTINGS["otd_zero_score"]
    rec_by = {}
    for r in receipts:
        rec_by.setdefault((r["supplier"], r["date"][:7]), []).append(r)
    rows, prev = [], {}
    for m in MONTHS:
        for s in suppliers:
            sid = s["id"]
            window3 = [x for k in range(3) for x in rec_by.get((sid, mkey(add_months(m, -k))), [])]
            month = rec_by.get((sid, mkey(m)), [])
            qty = sum(r["qty"] for r in window3) or 1
            ppm3 = sum(r["rejected"] for r in window3) / qty * 1e6
            lar = (sum(r["result"] == "Accepted" for r in month) / len(month)) if month else 1.0
            otd = (sum(r["on_time"] for r in window3) / len(window3)) if window3 else 1.0
            quality = 0.7 * clamp(100 * (1 - ppm3 / zero_ppm)) + 0.3 * clamp(100 * (lar - 0.6) / 0.4)
            delivery = clamp(100 * (otd - zero_otd) / (1 - zero_otd))
            month_end = add_months(m, 1) - timedelta(days=1)
            win_start = add_months(m, -5)
            due_n = ok_n = 0
            for sc in scars:
                if sc["supplier"] != sid:
                    continue
                for st, d in sc["due"].items():
                    dd = date.fromisoformat(d)
                    if win_start <= dd <= month_end:
                        due_n += 1
                        dn = sc["done"].get(st)
                        ok_n += bool(dn and date.fromisoformat(dn) <= dd)
            scar_rate = ok_n / due_n if due_n else 1.0
            p_due = [p for p in ppaps if p["supplier"] == sid
                     and add_months(m, -11) <= date.fromisoformat(p["due"]) <= month_end]
            p_ok = sum(1 for p in p_due if p["submitted"] and p["submitted"] <= p["due"])
            ppap_rate = p_ok / len(p_due) if p_due else 1.0
            resp = 100 * (0.7 * scar_rate + 0.3 * ppap_rate)
            overall = w["quality"] * quality + w["delivery"] * delivery + w["responsiveness"] * resp
            band = "green" if overall >= bands["green"] else "amber" if overall >= bands["amber"] else "red"
            rows.append({
                "supplier": sid, "month": mkey(m), "ppm_3m": round(ppm3), "lot_acceptance": round(lar, 3),
                "otd_3m": round(otd, 3), "lots": len(month), "quality": round(quality, 1),
                "delivery": round(delivery, 1), "responsiveness": round(resp, 1),
                "overall": round(overall, 1), "band": band,
                "change": round(overall - prev[sid], 1) if sid in prev else None,
            })
            prev[sid] = overall
    return rows


if __name__ == "__main__":
    data = build()
    OUT.write_text(json.dumps(data, separators=(",", ":")))
    print({k: len(v) for k, v in data.items() if isinstance(v, list)})
