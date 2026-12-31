"""
Parse raw Finnish exchange text files (Category / Subject / 1..10 / Useful expressions / patterns)
into data/content.json with many-to-many point linking and Mode 3 situation prompts.
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_FILES = sorted((ROOT / "data").glob("raw_category_*.txt"))
OUT_FILE = ROOT / "data" / "content.json"

# Pattern matchers (regex on Finnish text -> point id)
PATTERN_DEFINITIONS = [
    {
        "id": "pat-oon-past",
        "title": "Oon + past participle",
        "type": "grammar",
        "explanation": "Spoken Finnish for 'have been / have done': oon (olen) + -nut/-nyt/-lut/-lyt/-sut/-syt or -ttu/-tty participle.",
        "examples": [{"fi": "Oon käynyt kaupassa.", "en": "I have been to the shop."}],
        "regex": r"\boon\s+\w+(nut|nyt|lut|lyt|sut|syt|tty|ttu)\b|\bootko\s+\w+(nut|nyt|lut|lyt|tty|ttu)\b",
    },
    {
        "id": "pat-ajattelin",
        "title": "Ajattelin + verb",
        "type": "grammar",
        "explanation": "Used to express 'I was thinking of / planning to...' followed by the basic infinitive verb.",
        "examples": [{"fi": "Ajattelin levätä.", "en": "I was thinking of resting."}],
        "regex": r"\bajattelin\b",
    },
    {
        "id": "pat-mun-pitaa",
        "title": "Mun pitää + verb",
        "type": "grammar",
        "explanation": "Necessity structure in spoken Finnish: genitive pronoun (mun) + pitää/täytyy + basic verb ('I need to / have to...').",
        "examples": [{"fi": "Mun pitää lähteä.", "en": "I need to leave."}],
        "regex": r"\bmun\s+(pitää|täytyy)\b",
    },
    {
        "id": "pat-olisi-kiva",
        "title": "Olisi kiva + verb",
        "type": "grammar",
        "explanation": "Polite conditional 'It would be nice to...' followed by the basic infinitive verb.",
        "examples": [{"fi": "Olisi kiva tavata.", "en": "It would be nice to meet."}],
        "regex": r"\bolisi\s+kiva\b",
    },
    {
        "id": "pat-ma-voisin",
        "title": "Mä voisin / Voitais + verb",
        "type": "grammar",
        "explanation": "Conditional suggestion or offer: 'I could...' (mä voisin) / 'We could...' (me voitais / voitaisiin).",
        "examples": [{"fi": "Mä voisin tehdä sen.", "en": "I could do it."}],
        "regex": r"\b(voisin|voitais|voitaisiin)\b",
    },
    {
        "id": "pat-mulla-on-tulossa",
        "title": "Mulla on ... tulossa",
        "type": "expression",
        "explanation": "Expresses something upcoming: 'I have ... coming up' (e.g. tentti tulossa).",
        "examples": [{"fi": "Mulla on tentti tulossa.", "en": "I have an exam coming up."}],
        "regex": r"\btulossa\b",
    },
    {
        "id": "pat-riippuu-vahan",
        "title": "Riippuu vähän (siitä)...",
        "type": "expression",
        "explanation": "'It depends a little (on...)' — used to give a conditional answer.",
        "examples": [{"fi": "Riippuu vähän siitä, kuinka iso työ se on.", "en": "It depends a little on how big the task is."}],
        "regex": r"\briippuu\b",
    },
    {
        "id": "pat-mun-pitaisi",
        "title": "Mun pitäisi / pitäis + verb",
        "type": "grammar",
        "explanation": "Conditional necessity: 'I should / ought to...' (mun pitäisi / spoken pitäis + basic verb).",
        "examples": [{"fi": "Mun pitäis viimeistellä raportti.", "en": "I should finish a report."}],
        "regex": r"\b(mun\s+)?pitäis(i|ikö)?\b",
    },
    {
        "id": "pat-voisitko",
        "title": "Voisitko + verb?",
        "type": "grammar",
        "explanation": "Polite request: 'Could you...?' (voisitko + basic verb).",
        "examples": [{"fi": "Voisitko auttaa?", "en": "Could you help?"}],
        "regex": r"\bvoisitko\b",
    },
    {
        "id": "pat-oon-yrittanyt",
        "title": "Oon yrittänyt + verb",
        "type": "grammar",
        "explanation": "'I have tried to...' in spoken Finnish.",
        "examples": [{"fi": "Oon yrittänyt lukea.", "en": "I've tried to read."}],
        "regex": r"\b(oon|ootko)\s+yrittänyt\b",
    },
    {
        "id": "pat-en-ole-ehtinyt",
        "title": "En ole ehtinyt + verb",
        "type": "grammar",
        "explanation": "'I haven't had time to...' (negative perfect of ehtiä).",
        "examples": [{"fi": "En ole ehtinyt siivota.", "en": "I haven't had time to clean."}],
        "regex": r"\b(en|enpä)\s+(ole|oo)\s+ehtinyt\b|\ben\s+ehtinyt\b",
    },
    {
        "id": "pat-saan-ttua",
        "title": "Saan + verb + -ttua / tehtyä",
        "type": "grammar",
        "explanation": "Expresses managing to get something done (saada + passive past participle).",
        "examples": [{"fi": "Saan tehtyä sen.", "en": "I'll manage to get it done."}],
        "regex": r"\b(sain|saan|saada|saatiin|saanut)\b.*\b(tehtyä|hoidettua|nukuttua|levättyä)\b",
    },
    {
        "id": "pat-voisinko-saada",
        "title": "Voisinko saada / Saisinko...?",
        "type": "grammar",
        "explanation": "Polite way to ask for something: 'Could I have...?'",
        "examples": [{"fi": "Saisinko kuitin mukaan?", "en": "Could I have the receipt?"}],
        "regex": r"\b(voisinko saada|voisimmeko saada|saisinko)\b",
    },
    {
        "id": "pat-voisitteko",
        "title": "Voisitko vs Voisitteko (Informal vs Polite/Plural)",
        "type": "grammar",
        "explanation": "Voisitko = Could you (informal singular). Voisitteko = Could you (polite or addressing multiple people / staff).",
        "examples": [{"fi": "Voisitteko tarkistaa?", "en": "Could you check?"}],
        "regex": r"\bvoisitteko\b",
    },
    {
        "id": "pat-taidan",
        "title": "Taidan + verb (I think I'll...)",
        "type": "grammar",
        "explanation": "Expresses a gentle decision or assumption: 'I think I'll...' / 'I guess...'",
        "examples": [{"fi": "Taidan ottaa tämän.", "en": "I think I'll take this."}],
        "regex": r"\b(taidan|taidetaan|taitaa)\b",
    },
    {
        "id": "pat-menossa-tulossa",
        "title": "Oon menossa / tulossa / matkalla",
        "type": "grammar",
        "explanation": "Spoken Finnish for ongoing movement: oon menossa (I'm going), oon tulossa (I'm coming), oon matkalla (I'm on my way).",
        "examples": [{"fi": "Oon menossa kauppaan.", "en": "I'm going to the shop."}],
        "regex": r"\b(menossa|tulossa|matkalla)\b",
    },
    {
        "id": "pat-kuinka-kauan",
        "title": "Kuinka kauan kestää?",
        "type": "expression",
        "explanation": "Asking how long something takes: Kuinka kauan + verb + kestää?",
        "examples": [{"fi": "Kuinka kauan matka kestää?", "en": "How long does the journey take?"}],
        "regex": r"\bkuinka kauan\b.*\bkestää\b",
    },
    {
        "id": "pat-mua-sua-feeling",
        "title": "Mua / sua + feeling verb (Mua ärsyttää / jännittää)",
        "type": "grammar",
        "explanation": "Feeling verbs in Finnish use the partitive pronoun (mua = me, sua = you) as the experiencer: Mua ärsyttää / jännittää / väsyttää / pelottaa.",
        "examples": [{"fi": "Mua ärsyttää tämä tilanne.", "en": "This situation annoys me."}],
        "regex": r"\b(mua|sua)\s+(ärsyttää|jännittää|väsyttää|kiinnostaa|pelottaa)\b|\b(jännittääkö|ärsyttää|väsyttää)\b",
    },
    {
        "id": "pat-luulen-uskon",
        "title": "Mä luulen / uskon / tiedän, että...",
        "type": "grammar",
        "explanation": "Expressing thoughts and beliefs with an että-clause ('I think / believe / know that...').",
        "examples": [{"fi": "Mä uskon, että kaikki menee hyvin.", "en": "I believe that everything will go well."}],
        "regex": r"\b(luulen|uskon|huomannut|tiedä)\b",
    },
    {
        "id": "pat-miten-verb",
        "title": "Miten + verb (How is ... going?)",
        "type": "grammar",
        "explanation": "Used to ask how something is going or how someone has been doing/liking something.",
        "examples": [{"fi": "Miten sulla menee?", "en": "How is it going for you?"}],
        "regex": r"\bmiten\b",
    },
]

# Extra keyword matchers for useful expressions so they link across all matching exchanges
EXPR_KEYWORDS = {
    "mitä kuuluu?": r"\bmitä\b.*\bkuuluu\b",
    "miten menee?": r"\bmiten\b.*\bmenee\b",
    "ei mitään ihmeellistä.": r"\bei mitään ihmeellistä\b",
    "viime aikoina": r"\bviime aikoina\b",
    "sain monta asiaa hoidettua.": r"\bhoidettua\b|\btehtyä\b",
    "en ehtinyt.": r"\behtinyt\b",
    "vähän aikaa sitten": r"\baikaa sitten\b|\bminuutti sitten\b|\bkuukausi sitten\b",
    "suurimman osan päivästä": r"\bsuurimman osan\b",
    "ajattelin tehdä...": r"\bajattelin\b",
    "oon sen tarpeessa.": r"\btarpeessa\b",
    "mitä sä oot tehnyt?": r"\bmitä\b.*\boon?\b|\boot\s+tehnyt\b",
    "oon miettinyt...": r"\bmiettinyt\b",
    "on sujunut hyvin.": r"\bsujunut\b",
    "ottaa rennommin": r"\brennommin\b",
    "omaa juttua": r"\bomia juttuja\b",
    "en mitään ihmeellistä.": r"\bei mitään ihmeellistä\b|\ben mitään ihmeellistä\b",
    "tuleva viikko": r"\btulevaa viikkoa\b",
    "en oo vielä varma.": r"\bvarma\b",
    "pitkästä aikaa": r"\bpitkästä aikaa\b",
    "olisi kiva...": r"\bolisi kiva\b|\bkiva\b",
    "silloin tällöin": r"\bsilloin tällöin\b",
    "muuten": r"\bmuuten\b",
    "tämän porukan": r"\bporukan\b",
    "miten sä viihdyt?": r"\bviihdyt\b|\bviihtynyt\b",
    "samoin!": r"\bsamoin\b",
    "mulle sopii.": r"\bsopii\b|\bsopisi\b",
    "kävisikö sulle...?": r"\bkävisikö\b",
    "mielelläni!": r"\bmielelläni\b",
    "saattaa olla": r"\bsaattaa olla\b",
    "sovitaan tarkemmin.": r"\bsovitaan\b",
    "mun täytyy lähteä.": r"\btäytyy\b|\bpitää mennä\b",
    "pidetään yhteyttä.": r"\bpidetään yhteyttä\b",
    "hyvää päivänjatkoa!": r"\bpäivänjatkoa\b",
    "mene rauhassa.": r"\bmene rauhassa\b",
    "en pidättele sua enää.": r"\bpidättele\b",
    "mitä sulle on tapahtunut?": r"\btapahtunut\b",
    "miten oot viihtynyt?": r"\bviihtynyt\b|\bviihdyt\b",
    "lähteä käyntiin": r"\blähtenyt käyntiin\b",
    "oon jo tottunut siihen.": r"\btottunut\b",
    "saada vaihtelua arkeen": r"\bvaihtelua arkeen\b",
}


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s[:40]


def make_situation(subject: str, q_en: str) -> str:
    q_clean = q_en.strip().rstrip("?.!")
    return f"{subject}: {q_clean}."


def parse_file(path: Path):
    lines = [line.strip() for line in path.read_text(encoding="utf-8").splitlines()]
    category = "Everyday Conversations"
    subjects = []
    current_subject = None
    in_expressions = False
    in_patterns = False

    i = 0
    while i < len(lines):
        line = lines[i]
        if not line:
            i += 1
            continue

        cat_match = re.match(r"^Category(?:\s+\d+)?:\s*(.+)$", line)
        if cat_match:
            category = cat_match.group(1).strip()
            i += 1
            continue

        subj_match = re.match(r"^Subject\s+\d+:\s*(.+)$", line)
        if subj_match:
            in_expressions = False
            in_patterns = False
            current_subject = {
                "category": category,
                "subject": subj_match.group(1).strip(),
                "exchanges": [],
                "expressions": [],
            }
            subjects.append(current_subject)
            i += 1
            continue

        if re.match(r"^\d+\s+exchanges$", line, re.I):
            i += 1
            continue

        if line == "Useful expressions":
            in_expressions = True
            i += 1
            continue

        if line.startswith("A few particularly useful patterns"):
            in_expressions = False
            in_patterns = True
            i += 1
            continue

        if in_patterns:
            i += 1
            continue

        if in_expressions and ("=" in line or " — " in line):
            expr_body = line[2:].strip() if line.startswith("- ") else line.strip()
            sep = " — " if " — " in expr_body else "="
            fi_part, en_part = expr_body.split(sep, 1)
            current_subject["expressions"].append(
                {"fi": fi_part.strip(), "en": en_part.strip()}
            )
            i += 1
            continue

        if re.match(r"^\d+\.$", line):
            # Read A (fi, en) and B (fi, en)
            block = []
            j = i + 1
            while j < len(lines) and len(block) < 4:
                if lines[j]:
                    block.append(lines[j])
                j += 1
            if len(block) == 4 and block[0].startswith("A:") and block[2].startswith("B:"):
                q_fi = block[0][2:].strip()
                q_en = block[1].strip()
                a_fi = block[2][2:].strip()
                a_en = block[3].strip()
                current_subject["exchanges"].append(
                    {
                        "q_fi": q_fi,
                        "q_en": q_en,
                        "a_fi": a_fi,
                        "a_en": a_en,
                    }
                )
                i = j
                continue

        i += 1

    return subjects


def build_content():
    all_subjects = []
    for f in RAW_FILES:
        all_subjects.extend(parse_file(f))

    points = []
    point_matchers = []

    # 1. Add category grammar patterns
    for pat in PATTERN_DEFINITIONS:
        points.append(
            {
                "id": pat["id"],
                "title": pat["title"],
                "type": pat["type"],
                "explanation": pat["explanation"],
                "examples": pat["examples"],
            }
        )
        point_matchers.append((pat["id"], re.compile(pat["regex"], re.I)))

    # 2. Add useful expressions (deduplicated by Finnish expression)
    seen_expr_ids = {}
    for subj in all_subjects:
        for expr in subj["expressions"]:
            key = expr["fi"].lower()
            if key in seen_expr_ids:
                continue
            pid = f"exp-{slugify(expr['fi'])}"
            seen_expr_ids[key] = pid
            points.append(
                {
                    "id": pid,
                    "title": expr["fi"],
                    "type": "expression",
                    "explanation": f"Means: \"{expr['en']}\" (from {subj['subject']}).",
                    "examples": [{"fi": expr["fi"], "en": expr["en"]}],
                }
            )
            regex_str = EXPR_KEYWORDS.get(key)
            if not regex_str:
                clean = re.escape(re.sub(r"[.?!]+$", "", expr["fi"]))
                regex_str = clean
            point_matchers.append((pid, re.compile(regex_str, re.I)))

    # 3. Build exchanges and link points many-to-many
    exchanges = []
    counter = 1
    for subj in all_subjects:
        for ex in subj["exchanges"]:
            combined_fi = f"{ex['q_fi']} {ex['a_fi']}"
            linked_ids = []
            for pid, rx in point_matchers:
                if rx.search(combined_fi):
                    linked_ids.append(pid)

            exchanges.append(
                {
                    "id": f"ex-{counter:03d}",
                    "category": subj["category"],
                    "subject": subj["subject"],
                    "situation": make_situation(subj["subject"], ex["q_en"]),
                    "question": {"fi": ex["q_fi"], "en": ex["q_en"]},
                    "answer": {"fi": ex["a_fi"], "en": ex["a_en"]},
                    "pointIds": linked_ids,
                }
            )
            counter += 1

    output = {"points": points, "exchanges": exchanges}
    OUT_FILE.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Generated {len(exchanges)} exchanges and {len(points)} key points -> {OUT_FILE}")


if __name__ == "__main__":
    build_content()
