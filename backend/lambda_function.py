import base64
import hashlib
import hmac
import json
import os
import re
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

try:
    import boto3
except ImportError:
    boto3 = None

IN_LAMBDA = bool(os.environ.get("AWS_LAMBDA_FUNCTION_NAME"))
TABLE_NAME = os.environ.get("NOTICES_TABLE", "Notices" if IN_LAMBDA else "").strip()
USE_BEDROCK = os.environ.get("USE_BEDROCK", "true" if IN_LAMBDA else "false").lower() == "true"
BEDROCK_MODEL_ID = os.environ.get("BEDROCK_MODEL_ID", "global.amazon.nova-2-lite-v1:0")
BEDROCK_REGION = os.environ.get("AWS_REGION", "us-east-1")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
DISABLE_APP_CORS = os.environ.get("DISABLE_APP_CORS", "false").lower() == "true"
LOCAL_DB_PATH = (
    "/tmp/local_notices.json"
    if os.environ.get("AWS_LAMBDA_FUNCTION_NAME")
    else os.path.join(os.path.dirname(os.path.abspath(__file__)), "local_notices.json")
)
IST = timezone(timedelta(hours=5, minutes=30))
CATEGORIES = ("Exam", "Placement", "Hackathon", "Fee", "Club", "Academic", "Other")
FIELDS = ("title", "summary", "deadline", "category", "targetGroup", "venue", "actionLink")


# ---------- Storage ----------
def _table():
    if TABLE_NAME and boto3 is not None:
        return boto3.resource("dynamodb").Table(TABLE_NAME)
    return None


def _load_local():
    try:
        with open(LOCAL_DB_PATH, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except FileNotFoundError:
        return []
    except json.JSONDecodeError:
        os.replace(LOCAL_DB_PATH, LOCAL_DB_PATH + ".broken")  # keep a copy
        return []


def _save_local(items):
    temp = LOCAL_DB_PATH + ".tmp"
    with open(temp, "w", encoding="utf-8") as f:
        json.dump(items, f, indent=2)
    os.replace(temp, LOCAL_DB_PATH)


def db_list():
    table = _table()
    if not table:
        return _load_local()
    resp = table.scan()
    items = resp.get("Items", [])
    while "LastEvaluatedKey" in resp:
        resp = table.scan(ExclusiveStartKey=resp["LastEvaluatedKey"])
        items += resp.get("Items", [])
    return items


def db_put(item):
    table = _table()
    if table:
        table.put_item(Item=item)
    else:
        _save_local([n for n in _load_local() if n.get("id") != item["id"]] + [item])


def db_delete(notice_id):
    table = _table()
    if table:
        table.delete_item(Key={"id": notice_id})
    else:
        _save_local([n for n in _load_local() if n.get("id") != notice_id])


# ---------- Extraction ----------
def _prompt(raw_text):
    now = datetime.now(IST).strftime("%Y-%m-%d %H:%M IST")
    return (
        f"You are a college notice parser. Current date/time: {now}.\n"
        "Return ONLY valid JSON with keys: title (max 8 words), summary (1 sentence), "
        "deadline (YYYY-MM-DDTHH:MM, 23:59 if no time, empty string if no date), "
        f"category (one of {', '.join(CATEGORIES)}), targetGroup, venue, actionLink.\n"
        f"Notice text:\n{raw_text or '(See attached image)'}"
    )


def _parse_json(text):
    start, end = text.find("{"), text.rfind("}")
    return json.loads(text[start : end + 1])


def extract_with_bedrock(raw_text, image_b64, image_mime):
    content = [{"text": _prompt(raw_text)}]
    if image_b64:
        fmt = (image_mime or "image/png").split("/")[-1].lower().replace("jpg", "jpeg")
        content.append({"image": {"format": fmt, "source": {"bytes": base64.b64decode(image_b64)}}})
    client = boto3.client("bedrock-runtime", region_name=BEDROCK_REGION)
    resp = client.converse(
        modelId=BEDROCK_MODEL_ID,
        messages=[{"role": "user", "content": content}],
        inferenceConfig={"temperature": 0.1, "maxTokens": 500},
    )
    return _parse_json("".join(c.get("text", "") for c in resp["output"]["message"]["content"]))


def extract_with_gemini(raw_text, image_b64, image_mime):
    parts = [{"text": _prompt(raw_text)}]
    if image_b64:
        parts.append({"inline_data": {"mime_type": image_mime or "image/png", "data": image_b64}})
    payload = {"contents": [{"parts": parts}],
               "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1}}
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read())
    return _parse_json(data["candidates"][0]["content"]["parts"][0]["text"])


MONTH = r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?"
MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()


def _find_date(text, now):
    low = text.lower()
    patterns = (
        (r"\b(?P<y>\d{4})-(?P<m>\d{1,2})-(?P<d>\d{1,2})\b"),
        (r"\b(?P<d>\d{1,2})[/-](?P<m>\d{1,2})[/-](?P<y>\d{4}|\d{2})\b"),
        (rf"\b(?P<d>\d{{1,2}})(?:st|nd|rd|th)?\s+(?P<m>{MONTH})\b(?:,?\s*(?P<y>\d{{4}}))?"),
        (rf"\b(?P<m>{MONTH})\.?\s+(?P<d>\d{{1,2}})(?:st|nd|rd|th)?\b(?:,?\s*(?P<y>\d{{4}}))?"),
    )
    for pattern in patterns:
        for match in re.finditer(pattern, low):
            g = match.groupdict()
            month = int(g["m"]) if g["m"].isdigit() else MONTHS.index(g["m"][:3]) + 1
            year = int(g["y"]) if g["y"] else now.year
            year += 2000 if year < 100 else 0
            try:
                found = datetime(year, month, int(g["d"])).date()
                if not g["y"] and found < now.date():
                    found = found.replace(year=year + 1)
                return found
            except ValueError:
                continue
    if re.search(r"\btomorrow\b", low):
        return (now + timedelta(days=1)).date()
    if re.search(r"\b(today|tonight)\b", low):
        return now.date()
    return None


def extract_rule_based(raw_text):
    text = (raw_text or "").strip()
    low = text.lower()
    rules = (
        ("Exam", r"exams?|viva|mid-?sem|end-?sem|quiz|tests?|backpaper|admit card"),
        ("Placement", r"placements?|intern(ship)?s?|tcs|infosys|ctc|resume|shortlist\w*|recruitment drive"),
        ("Hackathon", r"hackathon|codequest|ideathon|coding contest|ctf|competition"),
        ("Fee", r"fees?|tuition|dues|challan|fine|scholarship"),
        ("Club", r"club|society|fest|workshop|orientation|audition"),
        ("Academic", r"assignment|lab|submission|project|attendance|syllabus|timetable"),
    )
    category = next((c for c, p in rules if re.search(rf"\b(?:{p})\b", low)), "Other")

    time = (23, 59)
    m = re.search(r"\b(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*([ap])\.?m\b", low)
    if m:
        time = (int(m[1]) % 12 + (12 if m[3] == "p" else 0), int(m[2] or 0))
    else:
        m = re.search(r"\b([01]?\d|2[0-3]):([0-5]\d)\b", low)
        if m:
            time = (int(m[1]), int(m[2]))

    day = _find_date(text, datetime.now(IST))
    deadline = f"{day.isoformat()}T{time[0]:02d}:{time[1]:02d}" if day else ""

    link = re.search(r"https?://[^\s<>\"')]+", text)
    link = link[0].rstrip(".,;") if link else ""
    target = re.search(r"\b(?:(?i:b\.?tech|m\.?tech)[^.,\n]{0,30}?(?i:students|year)|CSE|IT|ECE|EEE|(?i:final year|[1-4](?:st|nd|rd|th) year|all students))\b", text)
    venue = re.search(r"(?i)\b(?:venue|location)\s*[:\-]\s*((?:(?!https?:)[^\n.]){2,60})|\b((?:room|hall)\s*(?:no\.?\s*)?\d+[a-z]?)\b", text)
    lines = [s.strip(" *-_⚠️📢🔥") for s in text.splitlines()]
    lines = [s for s in lines if s]
    title = next((s for s in lines if len(s) >= 12), lines[0] if lines else "Campus Notice")

    return {
        "title": title if len(title) <= 60 else title[:57] + "...",
        "summary": re.sub(r"\s+", " ", text)[:180],
        "deadline": deadline,
        "category": category,
        "targetGroup": target[0].strip() if target else "All Students",
        "venue": (venue[1] or venue[2]).strip() if venue else ("Online Portal" if link else "See Notice"),
        "actionLink": link,
    }


def _clean(data):
    n = {f: str(data.get(f) or "").strip() for f in FIELDS}
    n["venue"] = n["venue"] or str(data.get("roomVenue") or "").strip()
    n["title"] = n["title"] or "Campus Notice"
    if n["category"] not in CATEGORIES:
        n["category"] = "Other"
    if n["deadline"]:
        try:
            parsed = datetime.fromisoformat(n["deadline"].replace("Z", "+00:00"))
            if parsed.tzinfo:
                parsed = parsed.astimezone(IST)
            n["deadline"] = parsed.strftime("%Y-%m-%dT%H:%M")
        except ValueError:
            n["deadline"] = ""
    if not re.match(r"https?://", n["actionLink"]):
        n["actionLink"] = ""
    return n


def extract_notice(raw_text, image_b64=None, image_mime=None):
    engines = []
    if USE_BEDROCK and boto3 is not None:
        engines.append(("bedrock", extract_with_bedrock))
    if GEMINI_API_KEY:
        engines.append(("gemini", extract_with_gemini))
    for name, engine in engines:
        try:
            return _clean(engine(raw_text, image_b64, image_mime)), name
        except Exception as e:
            print(f"{name} failed: {type(e).__name__}: {e}")
    if not raw_text:
        raise ValueError("Could not read the image. Set up AI or paste the notice text.")
    return _clean(extract_rule_based(raw_text)), "rule-based"


# ---------- Shapes used by the web page ----------
VENUE = (r"(?:(?:room|lab|lt|hall)[\s-]*(?:no\.?\s*)?[a-z]?-?\d+[a-z]?|seminar hall(?:\s+[a-z0-9]\b)?|"
         r"auditorium(?:\s+(?:hall|annex))?(?:\s+\d+)?|innovation bay|lecture theatre\s+[a-z0-9-]+)")
CLOCK = r"\b\d{1,2}(?::\d{2})?\s*[ap]\.?m\b"


def _when(value):
    """Return a date-time as YYYY-MM-DDTHH:MM in IST, or an empty string."""
    try:
        d = datetime.fromisoformat(str(value or "").replace("Z", "+00:00"))
    except ValueError:
        return ""
    if d.tzinfo:
        d = d.astimezone(IST)
    return d.strftime("%Y-%m-%dT%H:%M")


def _details(value):
    value = value if isinstance(value, dict) else {}
    return {"roomVenue": str(value.get("roomVenue") or "").strip(), "deadline": _when(value.get("deadline"))}


def _to_page(raw_text, data):
    """Add the fields the web page needs, including old vs new details for changes."""
    text = raw_text or ""
    group = re.search(r"\b(?:CSE|IT|ECE|EEE)[\s-]?[1-8][A-Z]?\b|\b(?:Robotics Club|AI/ML Society|Placement Cell|Exam Cell|Coding Club)\b", text, re.I)
    target = group[0] if group else data["targetGroup"]
    venues = [v.strip() for v in re.findall(VENUE, text, re.I)]
    changed = bool(re.search(r"\b(rescheduled|postponed|preponed|shifted|moved|relocated|changed|updated|revised|extended)\b", text, re.I))
    deadline = data["deadline"]
    days = re.search(r"\b(\d{1,2})\s+days?\s+(?:from now|later)\b", text, re.I)
    times = []
    for m in re.finditer(r"\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\b", text, re.I):
        times.append(f"{int(m[1]) % 12 + (12 if m[3].lower() == 'p' else 0):02d}:{int(m[2] or 0):02d}")
    if days:
        day = (datetime.now(IST) + timedelta(days=int(days[1]))).strftime("%Y-%m-%d")
        deadline = f"{day}T{times[-1] if times else '23:59'}"
    old = {"roomVenue": "", "deadline": ""}
    venue = venues[0] if venues else data["venue"]
    if changed:
        if len(venues) > 1:
            old["roomVenue"], venue = venues[0], venues[-1]
        if len(times) > 1 and deadline:
            old["deadline"] = f"{deadline[:10]}T{times[0]}"
            deadline = f"{deadline[:10]}T{times[-1]}"
    changed = changed and bool(old["roomVenue"] or old["deadline"])
    title = re.sub(r"(?i)^(?:urgent\s+update(?:\s+for[^:]+)?|urgent|notice|alert|update)\s*:\s*", "", data["title"])
    return {"title": title, "summary": data["summary"], "deadline": deadline,
            "roomVenue": venue, "targetGroup": target,
            "isChangeAlert": changed, "oldDetails": old,
            "newDetails": {"roomVenue": venue, "deadline": deadline} if changed else {"roomVenue": "", "deadline": ""}}


# ---------- Email reminders (EventBridge Scheduler + SES) ----------
# Set REMINDER_EMAIL in Lambda > Configuration > Environment variables.
REMINDER_EMAIL = os.environ.get("REMINDER_EMAIL", "").strip()


def schedule_reminder(item, context):
    """Book a one-time reminder. Returns True only if AWS accepted it."""
    if not REMINDER_EMAIL or context is None:
        return False
    try:
        now = datetime.now(IST)
        deadline = datetime.fromisoformat(item["deadline"]).replace(tzinfo=IST)
        if deadline <= now:
            return False
        # One day before the deadline; if that has passed, two minutes from now.
        send_at = max(deadline - timedelta(days=1), now + timedelta(minutes=2))
        account = context.invoked_function_arn.split(":")[4]
        boto3.client("scheduler").create_schedule(
            Name=f"nr-{item['id']}",
            ScheduleExpression=f"at({send_at:%Y-%m-%dT%H:%M:%S})",
            ScheduleExpressionTimezone="Asia/Kolkata",
            FlexibleTimeWindow={"Mode": "OFF"},
            ActionAfterCompletion="DELETE",
            Target={
                "Arn": context.invoked_function_arn,
                "RoleArn": f"arn:aws:iam::{account}:role/notice-radar-scheduler",
                "Input": json.dumps({"reminderId": item["id"]}),
            },
        )
        return True
    except Exception as e:
        print(f"schedule failed: {type(e).__name__}: {e}")
        return False


def send_reminder(notice_id):
    """Called by EventBridge Scheduler at the reminder time."""
    item = next((n for n in db_list() if n.get("id") == notice_id), None)
    if not item:
        return {"sent": False}
    text = (f"{item['title']}\n\nGroup: {item.get('targetGroup', '')}\n"
            f"Deadline: {item['deadline'].replace('T', ' ')} IST\n"
            f"Venue: {item.get('venue', '')}\n\n{item.get('summary', '')}")
    boto3.client("sesv2").send_email(
        FromEmailAddress=REMINDER_EMAIL,
        Destination={"ToAddresses": [REMINDER_EMAIL]},
        Content={"Simple": {"Subject": {"Data": f"Reminder: {item['title']}"},
                            "Body": {"Text": {"Data": text}}}},
    )
    return {"sent": True}


# ---------- HTTP helpers ----------
def _response(status, body):
    headers = {"Content-Type": "application/json"}
    if not DISABLE_APP_CORS:
        headers.update({
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
            "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
        })
    return {"statusCode": status, "headers": headers,
            "body": json.dumps(body, default=lambda v: int(v) if hasattr(v, "as_tuple") else str(v))}


def _body(event):
    raw = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode("utf-8")
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError("Request body must be a JSON object.")
    return data


# ---------- CR code (only the CR can publish) ----------
# Set CR_CODE in Lambda > Configuration > Environment variables.
# If CR_CODE is not set, nobody can publish (safe default).
CR_CODE = os.environ.get("CR_CODE", "").strip()


def _cr_ok(event, body=None):
    """True only if the request has the right CR code (in the body or the Authorization header)."""
    if not CR_CODE:
        return False
    given = str((body or {}).get("crCode") or "").strip()
    if not given:
        given = str((event.get("headers") or {}).get("authorization") or "").replace("Bearer ", "", 1).strip()
    return hmac.compare_digest(given.encode(), CR_CODE.encode())


WRONG_CODE = {"error": "Wrong CR code. Only the CR can publish."}


def _save_new(data):
    """Save a notice unless it already exists. Returns (item, is_new)."""
    key = f"{re.sub(r'[^a-z0-9]', '', data['title'].lower()) or data['title']}|{data['deadline']}|{data['venue'].lower()}|{data.get('targetGroup', '').lower()}"
    fingerprint = hashlib.sha256(key.encode()).hexdigest()[:16]
    for item in db_list():
        if item.get("fingerprint") == fingerprint:
            return item, False
    item = {**data, "id": str(uuid.uuid4()), "fingerprint": fingerprint,
            "completed": False, "createdAt": datetime.now(IST).isoformat()}
    db_put(item)
    return item, True


def _seed():
    now = datetime.now(IST)
    samples = (
        ("TCS Placement Drive Registration", "Upload your resume and fill the form.", timedelta(hours=14), "Placement"),
        ("End-Semester Exam Form", "Submit the exam form to avoid a late fine.", timedelta(days=3), "Exam"),
        ("AWS Cloud Club Workshop", "Bring your laptop.", timedelta(days=9), "Club"),
    )
    return sum(
        _save_new(_clean({"title": t, "summary": s, "category": c, "targetGroup": "All Students",
                          "deadline": (now + d).strftime("%Y-%m-%dT%H:%M")}))[1]
        for t, s, d, c in samples
    )


# ---------- Lambda handler ----------
def lambda_handler(event, context):
    if event.get("reminderId"):  # sent by EventBridge Scheduler, not by the web page
        return send_reminder(event["reminderId"])

    method = (event.get("requestContext", {}).get("http", {}).get("method")
              or event.get("httpMethod") or "GET").upper()
    path = (event.get("rawPath") or event.get("path") or "/").rstrip("/") or "/"
    query = event.get("queryStringParameters") or {}

    try:
        if method == "OPTIONS":
            return _response(200, {"ok": True})

        if method == "GET" and path in ("/", "/health"):
            return _response(200, {
                "status": "ok", "service": "Notice Radar API",
                "storage": "dynamodb" if _table() else "local-json",
                "aiEngine": "bedrock" if USE_BEDROCK else "gemini" if GEMINI_API_KEY else "rule-based",
            })

        if method == "GET" and path == "/notices":
            items = db_list()
            category = (query.get("category") or "").lower()
            search = (query.get("q") or "").lower().strip()
            if category and category != "all":
                items = [n for n in items if str(n.get("category", "")).lower() == category]
            if search:
                items = [n for n in items if search in " ".join(str(n.get(f, "")) for f in FIELDS).lower()]
            items.sort(key=lambda n: (bool(n.get("completed")), n.get("deadline") or "9999"))
            return _response(200, {"notices": items, "count": len(items)})

        if method == "POST" and path == "/notices/seed":
            if not _cr_ok(event):
                return _response(401, WRONG_CODE)
            return _response(200, {"added": _seed()})

        if method == "POST" and path == "/notices/parse":
            raw_text = str(_body(event).get("rawText") or "").strip()[:3000]
            if not raw_text:
                return _response(400, {"error": "Send rawText."})
            data, parser = extract_notice(raw_text)
            return _response(200, {"parsed": _to_page(raw_text, data), "parser": parser})

        if method == "POST" and path == "/notices/approve":
            body = _body(event)
            if not _cr_ok(event, body):
                return _response(401, WRONG_CODE)
            data = _clean(body)
            if not body.get("title") or not data["deadline"]:
                return _response(400, {"error": "title and a valid deadline are required."})
            data.update({"roomVenue": data["venue"], "isChangeAlert": bool(body.get("isChangeAlert")),
                         "oldDetails": _details(body.get("oldDetails")),
                         "newDetails": _details(body.get("newDetails")),
                         "seenBy": [], "seenCount": 0, "reminderScheduled": False})
            item, is_new = _save_new(data)
            if not is_new:
                return _response(409, {"error": "This notice is already published."})
            if schedule_reminder(item, context):
                item["reminderScheduled"] = True
                db_put(item)
            return _response(201, {"notice": item})

        seen = re.fullmatch(r"/notices/([\w-]+)/seen", path)
        if seen and method == "POST":
            item = next((n for n in db_list() if n.get("id") == seen[1]), None)
            if not item:
                return _response(404, {"error": "Notice not found"})
            viewer = str(_body(event).get("viewer") or "Student").strip()[:40]
            names = list(item.get("seenBy") or [])
            if viewer not in names:
                names.append(viewer)
            item["seenBy"], item["seenCount"] = names, len(names)
            db_put(item)
            return _response(200, {"notice": {"id": item["id"], "seenBy": names, "seenCount": len(names)}})

        # Step 1: AI reads the notice. Nothing is saved yet.
        if method == "POST" and path == "/notices/extract":
            body = _body(event)
            raw_text = str(body.get("rawText") or "").strip()
            image = body.get("imageBase64")
            if not raw_text and not image:
                return _response(400, {"error": "Send rawText or imageBase64."})
            data, parser = extract_notice(raw_text, image, body.get("imageMime"))
            return _response(200, {"notice": data, "parser": parser})

        # Step 2: the user checks and approves, then it is saved.
        if method == "POST" and path == "/notices":
            body = _body(event)
            if not _cr_ok(event, body):
                return _response(401, WRONG_CODE)
            if not body.get("title") or not body.get("deadline"):
                return _response(400, {"error": "title and deadline are required."})
            data = _clean(body)
            if not data["deadline"]:
                return _response(400, {"error": "deadline must look like 2026-12-18T17:00."})
            item, is_new = _save_new(data)
            if not is_new:
                return _response(409, {"error": "Duplicate notice detected", "notice": item})
            return _response(201, {"notice": item})

        match = re.fullmatch(r"/notices/([\w-]+)", path)
        if match and method in ("PATCH", "DELETE"):
            if not _cr_ok(event, _body(event) if method == "PATCH" else None):
                return _response(401, WRONG_CODE)
            item = next((n for n in db_list() if n.get("id") == match[1]), None)
            if not item:
                return _response(404, {"error": "Notice not found"})
            if method == "DELETE":
                db_delete(match[1])
                return _response(200, {"deleted": match[1]})
            body = _body(event)
            changes = {f: body[f] for f in FIELDS if f in body}
            item.update(_clean({**item, **changes}))
            if "completed" in body:
                if not isinstance(body["completed"], bool):
                    raise ValueError("completed must be true or false.")
                item["completed"] = body["completed"]
            db_put(item)
            return _response(200, {"notice": item})

        return _response(404, {"error": "Route not found"})

    except ValueError as e:  # includes bad JSON and bad base64
        return _response(400, {"error": str(e)})
    except Exception as e:
        print(f"Server error: {type(e).__name__}: {e}")
        return _response(500, {"error": "Internal server error"})