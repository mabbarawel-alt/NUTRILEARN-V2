import os
import json
import hashlib
import hmac
import secrets
from typing import Optional, List, Dict, Any
from pathlib import Path
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
import httpx
from dotenv import load_dotenv

# Load environment variables from .env
load_dotenv()

app = FastAPI(
    title="NutriLearn Backend API",
    description="Evidence-based Child Malnutrition Monitoring Platform API",
    version="2.4.0"
)

# Enable CORS for local development and cross-origin access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_KEY") or os.getenv("SUPABASE_ANON_KEY", "")

def get_supabase_headers() -> Dict[str, str]:
    return {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=representation"
    }

def is_supabase_configured() -> bool:
    return bool(SUPABASE_URL and SUPABASE_KEY and "YOUR_PROJECT_ID" not in SUPABASE_URL)

# Local fallback store (persists to a JSON file if cloud database is unreachable)
LOCAL_DB_FILE = BASE_DIR / "local_db.json"

def get_local_db() -> Dict[str, Any]:
    defaults = {
        "children": [],
        "monthly_reports": [],
        "announcements": [],
        "users": [],
        "modules": [],
        "groups": [],
        "activity_logs": [],
        "correction_requests": [],
        "audit_logs": [],
    }
    if LOCAL_DB_FILE.exists():
        try:
            with open(LOCAL_DB_FILE, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, dict):
                    return {**defaults, **loaded}
        except Exception:
            pass
    return defaults

def save_local_db(data: Dict[str, Any]):
    try:
        with open(LOCAL_DB_FILE, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        print("Error saving local db:", e)

# ==============================================================================
# PASSWORD SECURITY (Thesis Chapter 2.2: Security & Privacy)
# Same PBKDF2-HMAC-SHA256 scheme as js/security.js, so hashes made in the
# browser can be verified here and vice versa. Plain-text passwords are never
# stored or returned by the API.
# ==============================================================================
PASSWORD_ITERATIONS = 10000
SECRET_USER_FIELDS = ("password", "passwordHash", "passwordSalt", "passwordAlgo", "passwordIterations")
PUBLIC_ENV_KEYS = ("SUPABASE_URL", "SUPABASE_ANON_KEY", "ENVIRONMENT")

def hash_password(password: str, salt: Optional[str] = None, iterations: int = PASSWORD_ITERATIONS) -> Dict[str, Any]:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations).hex()
    return {
        "passwordHash": digest,
        "passwordSalt": salt,
        "passwordAlgo": "pbkdf2-sha256",
        "passwordIterations": iterations,
    }

def verify_password(password: str, user: Dict[str, Any]) -> bool:
    if not user.get("passwordHash") or not user.get("passwordSalt"):
        return False
    iterations = int(user.get("passwordIterations") or PASSWORD_ITERATIONS)
    candidate = hash_password(password, user["passwordSalt"], iterations)["passwordHash"]
    return hmac.compare_digest(candidate, user["passwordHash"])

def secure_user(user: Dict[str, Any]) -> Dict[str, Any]:
    """Replace a plain-text password with a salted hash (mutates and returns user)."""
    plain = user.pop("password", None)
    if isinstance(plain, str) and plain:
        user.update(hash_password(plain))
    return user

def public_user(user: Dict[str, Any]) -> Dict[str, Any]:
    """Copy of a user record without any credential fields, safe to return to clients."""
    return {k: v for k, v in user.items() if k not in SECRET_USER_FIELDS}

def migrate_local_passwords():
    """One-time upgrade: hash any plain-text passwords left in local_db.json."""
    db = get_local_db()
    users = db.get("users", [])
    if any("password" in u for u in users):
        for u in users:
            secure_user(u)
        db["users"] = users
        save_local_db(db)
        print("[security] Migrated plain-text passwords in local_db.json to salted hashes.")

migrate_local_passwords()

CHILD_DATE_COLUMNS = (
    "birth_date",
    "deworming_date",
    "deworming_next_date",
    "last_assessed",
    "submitted_date",
    "event_date",
)

def _clean_sb_dates(payload: Dict[str, Any], date_keys: tuple = CHILD_DATE_COLUMNS) -> Dict[str, Any]:
    """Convert empty-string date values to None so PostgreSQL DATE columns accept them."""
    cleaned = dict(payload)
    for k in date_keys:
        if k in cleaned and cleaned[k] == "":
            cleaned[k] = None
    return cleaned

def _user_to_supabase_row(user: Dict[str, Any], include_extended: bool = True) -> Dict[str, Any]:
    row: Dict[str, Any] = {
        "id": str(user.get("id") or f"usr-{secrets.token_hex(6)}"),
        "name": user.get("name") or "",
        "email": (user.get("email") or "").strip().lower(),
        "role": user.get("role") or "parent",
        "barangay": user.get("barangay") or "Barangay Manguring",
        "password_hash": user.get("passwordHash") or "",
        "password_salt": user.get("passwordSalt") or "",
        "status": user.get("status") or "Active",
    }
    if include_extended:
        row.update({
            "display_role": user.get("displayRole") or "",
            "zone": user.get("zone") or "",
            "location": user.get("location") or "",
            "relationship": user.get("relationship") or "",
            "is_super_admin": bool(
                user.get("isSuperAdmin")
                or row["id"] == "usr-admin"
                or row["email"] == "mho@nutrilearn.ph"
            ),
            "must_change_password": bool(user.get("mustChangePassword", False)),
            "password_iterations": int(user.get("passwordIterations") or PASSWORD_ITERATIONS),
        })
    return row

def _user_from_supabase_row(row: Dict[str, Any]) -> Dict[str, Any]:
    email = str(row.get("email") or "").strip().lower()
    uid = str(row.get("id") or "")
    mapped: Dict[str, Any] = {
        "id": uid,
        "name": row.get("name") or "",
        "email": email,
        "role": row.get("role") or "parent",
        "barangay": row.get("barangay") or "Barangay Manguring",
        "status": row.get("status") or "Active",
        "isSuperAdmin": bool(
            row.get("is_super_admin")
            or uid == "usr-admin"
            or email == "mho@nutrilearn.ph"
        ),
        "mustChangePassword": bool(row.get("must_change_password", False)),
    }
    if row.get("password_hash"):
        mapped["passwordHash"] = row["password_hash"]
        mapped["passwordSalt"] = row.get("password_salt") or ""
        mapped["passwordAlgo"] = "pbkdf2-sha256"
        mapped["passwordIterations"] = int(row.get("password_iterations") or PASSWORD_ITERATIONS)
    if row.get("display_role"):
        mapped["displayRole"] = row["display_role"]
    if row.get("zone"):
        mapped["zone"] = row["zone"]
    if row.get("location"):
        mapped["location"] = row["location"]
    if row.get("relationship"):
        mapped["relationship"] = row["relationship"]
    return mapped

async def _fetch_merged_users() -> List[Dict[str, Any]]:
    local_users = [dict(u) for u in get_local_db().get("users", [])]
    if not is_supabase_configured():
        return local_users

    try:
        url = f"{SUPABASE_URL}/rest/v1/users?select=*"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, headers=get_supabase_headers())
            if resp.status_code != 200:
                print("Supabase get users status:", resp.status_code, resp.text)
                return local_users
            sb_rows = resp.json()
    except Exception as e:
        print("Supabase get users error:", e)
        return local_users

    if not isinstance(sb_rows, list):
        return local_users

    merged = [dict(u) for u in local_users]
    for sb_row in sb_rows:
        mapped = _user_from_supabase_row(sb_row)
        uid = mapped.get("id")
        email = (mapped.get("email") or "").lower()
        idx = next(
            (
                i for i, u in enumerate(merged)
                if (uid and str(u.get("id")) == str(uid))
                or (email and (u.get("email") or "").lower() == email)
            ),
            None,
        )
        if idx is not None:
            existing = merged[idx]
            combined = {**existing}
            for k, v in mapped.items():
                if v not in (None, ""):
                    combined[k] = v
            combined["isSuperAdmin"] = bool(
                existing.get("isSuperAdmin")
                or mapped.get("isSuperAdmin")
                or combined.get("id") == "usr-admin"
                or (combined.get("email") or "").lower() == "mho@nutrilearn.ph"
            )
            merged[idx] = combined
        else:
            merged.append(mapped)

    for u in merged:
        if u.get("id") == "usr-admin" or (u.get("email") or "").lower() == "mho@nutrilearn.ph":
            u["isSuperAdmin"] = True
    return merged

async def _sync_user_to_supabase(user: Dict[str, Any]) -> None:
    if not is_supabase_configured():
        return
    url = f"{SUPABASE_URL}/rest/v1/users?on_conflict=id"
    headers = {
        **get_supabase_headers(),
        "Prefer": "resolution=merge-duplicates,return=representation",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=[_user_to_supabase_row(user, include_extended=True)], headers=headers)
            if resp.status_code in (200, 201):
                return
            if resp.status_code == 400:
                retry = await client.post(url, json=[_user_to_supabase_row(user, include_extended=False)], headers=headers)
                if retry.status_code not in (200, 201):
                    print("Supabase sync user retry status:", retry.status_code, retry.text)
            else:
                print("Supabase sync user status:", resp.status_code, resp.text)
    except Exception as e:
        print("Supabase sync user error:", e)

# ==============================================================================
# API ENDPOINTS
# ==============================================================================

@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "app": "NutriLearn",
        "version": "2.4.0",
        "supabase_configured": is_supabase_configured(),
        "supabase_url": SUPABASE_URL if is_supabase_configured() else None
    }

# ------------------------------------------------------------------------------
# 1. CHILDREN ENDPOINTS
# ------------------------------------------------------------------------------
@app.get("/api/children")
async def get_children(barangay: Optional[str] = None):
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/children?select=*&order=last_assessed.desc"
            if barangay and barangay != "All Barangays":
                url += f"&barangay=eq.{barangay}"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=get_supabase_headers())
                if resp.status_code == 200:
                    return resp.json()
                print("Supabase get children status:", resp.status_code, resp.text)
        except Exception as e:
            print("Supabase get children error:", e)

    # Fallback to local storage
    db = get_local_db()
    children = db.get("children", [])
    if barangay and barangay != "All Barangays":
        children = [c for c in children if c.get("barangay") == barangay]
    return children

# Fields the app keeps per child that are not columns in the Supabase table
CHILD_EXTRA_FIELDS = (
    "birthDate", "zone", "submittedBy", "growthRecords", "dewormingRecords",
    "followUps", "nextFollowUpDate", "assignedModules", "completedModules",
    "ageMonths", "ageUnit", "heightCm", "weightKg", "muacMm", "muacCm",
    "parentName", "parentPhone", "parentUserId", "hfaStatus", "wfaStatus",
    "wfhStatus", "muacStatus", "dewormingStatus", "dewormingDate",
    "dewormingNextDate", "lastAssessed"
)

def child_extras(child: Dict[str, Any]) -> Dict[str, Any]:
    return {k: child[k] for k in CHILD_EXTRA_FIELDS if k in child}

@app.post("/api/children")
async def save_child(child: Dict[str, Any]):
    first_name = child.get("name", "").split()[0] if child.get("name") else child.get("first_name", "Child")
    last_name = " ".join(child.get("name", "").split()[1:]) if child.get("name") else child.get("last_name", "")
    full_name = child.get("name") or f"{first_name} {last_name}".strip()
    # Use the id the phone generated so later updates (including ones queued
    # while offline) find the same record. Previously the server made its own
    # "ch-<count>" id, which could collide and broke every later update.
    child_id = str(child.get("id") or f"ch-{secrets.token_hex(6)}")
    payload = {
        "id": child_id,
        "name": full_name,
        "first_name": first_name,
        "last_name": last_name,
        "age_months": int(child.get("ageMonths") or child.get("age_months") or 0),
        "sex": child.get("sex", "Male"),
        "parent_name": child.get("parentName") or child.get("parent_name") or "Guardian",
        "parent_phone": child.get("parentPhone") or child.get("parent_phone") or "",
        "barangay": child.get("barangay", "Barangay Manguiring"),
        "height_cm": float(child.get("heightCm") or child.get("height_cm") or 0.0),
        "weight_kg": float(child.get("weightKg") or child.get("weight_kg") or 0.0),
        "muac_mm": int(child.get("muacMm") or child.get("muac_mm") or 0),
        "status": child.get("status", "Normal"),
        "hfa_status": child.get("hfaStatus") or child.get("hfa_status") or "Normal",
        "wfh_status": child.get("wfhStatus") or child.get("wfh_status") or "Normal",
        "wfa_status": child.get("wfaStatus") or child.get("wfa_status") or "Normal",
        "muac_status": child.get("muacStatus") or child.get("muac_status") or "Normal",
        "deworming_status": child.get("dewormingStatus") or child.get("deworming_status") or "Up to Date",
        "deworming_date": child.get("dewormingDate") or child.get("deworming_date") or "",
        "deworming_next_date": child.get("dewormingNextDate") or child.get("deworming_next_date") or "",
        "improved": bool(child.get("improved", False)),
        "last_assessed": child.get("lastAssessed") or child.get("last_assessed") or "2026-09-12",
        "notes": child.get("notes", "")
    }

    sb_synced = False
    sb_row: Optional[Dict[str, Any]] = None
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/children?on_conflict=id"
            headers = {
                **get_supabase_headers(),
                "Prefer": "resolution=merge-duplicates,return=representation",
            }
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=[_clean_sb_dates(payload)], headers=headers)
                if resp.status_code in [200, 201]:
                    data = resp.json()
                    sb_row = data[0] if isinstance(data, list) and data else payload
                    sb_synced = True
                else:
                    print("Supabase insert child status:", resp.status_code, resp.text)
        except Exception as e:
            print("Supabase insert child error:", e)

    # Local cache & fallback (also keeps app-only fields such as growth history and follow-ups)
    db = get_local_db()
    children = db.setdefault("children", [])
    record = {**child_extras(child), **payload}
    existing = next((i for i, c in enumerate(children) if str(c.get("id")) == child_id), None)
    if existing is None:
        children.insert(0, record)
    else:
        children[existing] = {**children[existing], **record}   # replayed offline create
    save_local_db(db)
    if sb_synced and sb_row is not None:
        return {**record, **sb_row}
    return record

@app.put("/api/children/{child_id}")
async def update_child(child_id: str, child: Dict[str, Any]):
    update_data = {
        "name": child.get("name") or f"{child.get('first_name', '')} {child.get('last_name', '')}".strip() or None,
        "age_months": int(child.get("ageMonths") or child.get("age_months") or 0),
        "sex": child.get("sex") or child.get("gender") or "Male",
        "parent_name": child.get("parentName") or child.get("parent_name") or "Guardian",
        "barangay": child.get("barangay") or "Barangay Manguring",
        "height_cm": float(child.get("heightCm") or child.get("height_cm") or 0.0),
        "weight_kg": float(child.get("weightKg") or child.get("weight_kg") or 0.0),
        "muac_mm": int(child.get("muacMm") or child.get("muac_mm") or 0),
        "status": child.get("status", "Normal"),
        "hfa_status": child.get("hfaStatus") or child.get("hfa_status") or "Normal",
        "wfh_status": child.get("wfhStatus") or child.get("wfh_status") or "Normal",
        "wfa_status": child.get("wfaStatus") or child.get("wfa_status") or "Normal",
        "muac_status": child.get("muacStatus") or child.get("muac_status") or "Normal",
        "deworming_status": child.get("dewormingStatus") or child.get("deworming_status") or "Up to Date",
        "deworming_date": child.get("dewormingDate") or child.get("deworming_date") or "",
        "deworming_next_date": child.get("dewormingNextDate") or child.get("deworming_next_date") or "",
        "improved": bool(child.get("improved", False)),
        "last_assessed": child.get("lastAssessed") or child.get("last_assessed") or "2026-08-22",
        "notes": child.get("notes", "")
    }
    update_data = {k: v for k, v in update_data.items() if v is not None}

    sb_updated = False
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/children?id=eq.{child_id}"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.patch(url, json=_clean_sb_dates(update_data), headers=get_supabase_headers())
                if resp.status_code in [200, 204]:
                    sb_updated = True
                else:
                    print("Supabase update child status:", resp.status_code, resp.text)
        except Exception as e:
            print("Supabase update child error:", e)

    # Local cache & fallback
    db = get_local_db()
    for item in db.get("children", []):
        if str(item.get("id")) == str(child_id):
            item.update(child_extras(child))
            item.update(update_data)
            save_local_db(db)
            return item
    if sb_updated:
        return {"success": True, "updated": update_data}
    raise HTTPException(status_code=404, detail="Child record not found.")

@app.delete("/api/children/{child_id}")
async def delete_child(child_id: str):
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/children?id=eq.{child_id}"
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.delete(url, headers=get_supabase_headers())
        except Exception as e:
            print("Supabase delete child error:", e)

    db = get_local_db()
    children = db.get("children", [])
    db["children"] = [c for c in children if str(c.get("id")) != str(child_id)]
    save_local_db(db)
    return {"success": True, "deleted": child_id}

# ------------------------------------------------------------------------------
# 2. MONTHLY REPORTS ENDPOINTS
# ------------------------------------------------------------------------------
@app.get("/api/reports")
async def get_reports():
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/monthly_reports?select=*&order=submitted_date.desc"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=get_supabase_headers())
                if resp.status_code == 200:
                    return resp.json()
        except Exception as e:
            print("Supabase get reports error:", e)

    db = get_local_db()
    return db.get("monthly_reports", [])

@app.post("/api/reports")
async def submit_report(report: Dict[str, Any]):
    payload = {
        "report_code": report.get("reportId") or report.get("report_code") or f"REP-{os.urandom(3).hex().upper()}",
        "barangay": report.get("barangay", "Barangay Manguiring"),
        "chw_name": report.get("chwName") or report.get("chw_name") or "BHW Lead",
        "submitted_date": report.get("submittedDate") or report.get("submitted_date") or "2026-09-12",
        "total_children": int(report.get("totalChildren") or report.get("total_children") or 0),
        "stunted_count": int(report.get("stuntedCount") or report.get("stunted_count") or 0),
        "wasted_count": int(report.get("wastedCount") or report.get("wasted_count") or 0),
        "underweight_count": int(report.get("underweightCount") or report.get("underweight_count") or 0),
        "improved_count": int(report.get("improvedCount") or report.get("improved_count") or 0),
        "stunting_rate": str(report.get("stuntingRate") or report.get("stunting_rate") or "0.0%"),
        "stunting_reduction_achieved": str(report.get("stuntingReductionAchieved") or report.get("stunting_reduction_achieved") or "0.0%"),
        "status": report.get("status", "Pending Review"),
        "notes": report.get("notes", "")
    }

    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/monthly_reports"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=[payload], headers=get_supabase_headers())
                if resp.status_code in [200, 201]:
                    data = resp.json()
                    return data[0] if isinstance(data, list) and data else payload
        except Exception as e:
            print("Supabase submit report error:", e)

    # Report period, child group and overdue follow-ups (Thesis AD 3.2.2) are kept
    # in the local store; the Supabase monthly_reports table has no such columns.
    extras = {
        "report_period": report.get("reportPeriod") or report.get("report_period") or "",
        "child_group": report.get("childGroup") or report.get("child_group") or "",
        "overdue_follow_ups": int(report.get("overdueFollowUps") or report.get("overdue_follow_ups") or 0),
    }
    db = get_local_db()
    db.setdefault("monthly_reports", []).insert(0, {**payload, **extras})
    save_local_db(db)
    return {**payload, **extras}

@app.put("/api/reports/{report_id}")
async def update_report(report_id: str, report: Dict[str, Any]):
    db = get_local_db()
    reports = db.get("monthly_reports", [])
    target = next((r for r in reports if str(r.get("id")) == str(report_id) or str(r.get("report_code")) == str(report_id) or str(r.get("reportId")) == str(report_id)), None)
    if not target:
        raise HTTPException(status_code=404, detail="Report not found.")
    for k in ("status", "notes", "reviewedBy", "reviewedAt"):
        if k in report:
            target[k] = report[k]
    save_local_db(db)
    return target

# ------------------------------------------------------------------------------
# 2b. "TRY IT AT HOME" ACTIVITY LOGS (ERD: ACTIVITY_LOG; Thesis AD 3.2.1 / UC-02)
# Parents' self-reported feeding actions, synced from the phone (also when the
# phone was offline and reconnects) so Health Workers can review them.
# ------------------------------------------------------------------------------
@app.get("/api/activity-logs")
async def get_activity_logs(barangay: Optional[str] = None):
    logs = get_local_db().get("activity_logs", [])
    if barangay:
        logs = [l for l in logs if l.get("barangay") == barangay]
    return logs

@app.post("/api/activity-logs")
async def save_activity_log(entry: Dict[str, Any]):
    if not entry.get("id"):
        raise HTTPException(status_code=400, detail="Activity log id is required.")
    db = get_local_db()
    logs = db.setdefault("activity_logs", [])
    idx = next((i for i, l in enumerate(logs) if l.get("id") == entry["id"]), None)
    if idx is None:
        logs.insert(0, entry)
        saved = entry
    else:
        logs[idx] = {**logs[idx], **entry}   # e.g. BHW evaluation added later
        saved = logs[idx]
    save_local_db(db)
    return saved

# ------------------------------------------------------------------------------
# 3. ANNOUNCEMENTS ENDPOINTS
# ------------------------------------------------------------------------------
@app.get("/api/announcements")
async def get_announcements():
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/announcements?select=*&order=created_at.desc"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=get_supabase_headers())
                if resp.status_code == 200:
                    return resp.json()
        except Exception as e:
            print("Supabase get announcements error:", e)

    db = get_local_db()
    return db.get("announcements", [])

@app.post("/api/announcements")
async def create_announcement(ann: Dict[str, Any]):
    payload = {
        "id": ann.get("id") or f"ann-{secrets.token_hex(4)}",
        "title": ann.get("title", ""),
        "content": ann.get("content") or ann.get("details") or "",
        "category": ann.get("category") or ann.get("type") or "General Notice",
        "priority": ann.get("priority", "normal"),
        "author_name": ann.get("authorName") or ann.get("author_name") or "Dr. Jose Lim",
        "authorName": ann.get("authorName") or ann.get("author_name") or "Dr. Jose Lim",
        "author_role": ann.get("authorRole") or ann.get("author_role") or "mho",
        "author_designation": ann.get("authorDesignation") or ann.get("author_designation") or "Municipal Health Officer",
        "target_audience": ann.get("targetAudience") or ann.get("target_audience") or "both",
        "target_barangays": ann.get("targetBarangays") or ann.get("target_barangays") or ["Barangay Manguring"],
        "targetZones": ann.get("targetZones") or ann.get("targetZone") or "All zones, Barangay Manguring",
        "barangay": ann.get("barangay") or "Barangay Manguring",
        "eventDate": ann.get("eventDate") or ann.get("date") or "",
        "relayByDate": ann.get("relayByDate") or ann.get("relayDeadline") or "",
        "eventTime": ann.get("eventTime") or ann.get("time") or "",
        "location": ann.get("location") or ann.get("venue") or "",
        "status": ann.get("status") or "pending",
        "relayedBy": ann.get("relayedBy") or "",
        "relayNote": ann.get("relayNote") or "",
        "relayedAt": ann.get("relayedAt") or "",
        "createdAt": ann.get("createdAt") or "",
        "pinned": bool(ann.get("pinned", False))
    }

    if is_supabase_configured():
        try:
            sb_payload = {
                "title": payload["title"],
                "content": payload["content"],
                "category": payload["category"],
                "priority": payload["priority"],
                "author_name": payload["author_name"],
                "author_role": payload["author_role"],
                "author_designation": payload["author_designation"],
                "target_audience": payload["target_audience"],
                "target_barangays": payload["target_barangays"],
                "barangay": payload["barangay"],
                "pinned": payload["pinned"],
            }
            url = f"{SUPABASE_URL}/rest/v1/announcements"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=[sb_payload], headers=get_supabase_headers())
                if resp.status_code in [200, 201]:
                    data = resp.json()
                    if isinstance(data, list) and data:
                        return {**payload, **data[0]}
        except Exception as e:
            print("Supabase create announcement error:", e)

    db = get_local_db()
    db.setdefault("announcements", []).insert(0, payload)
    save_local_db(db)
    return payload

@app.put("/api/announcements/{ann_id}/relay")
async def relay_announcement(ann_id: str, body: Dict[str, Any]):
    db = get_local_db()
    anns = db.get("announcements", [])
    target = next((a for a in anns if str(a.get("id")) == str(ann_id)), None)
    if not target:
        raise HTTPException(status_code=404, detail="Announcement not found.")
    relayed_by = body.get("relayedBy") or "Health Worker"
    target["status"] = "relayed"
    target["relayedBy"] = relayed_by
    target["relayedAt"] = body.get("relayedAt") or ""
    target["relayNote"] = body.get("relayNote") or ""
    target["statusText"] = f"Relayed to Parents/Guardians by {relayed_by}"
    save_local_db(db)
    return target

@app.delete("/api/announcements/{ann_id}")
async def delete_announcement(ann_id: str):
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/announcements"
            if ann_id.isdigit():
                url += f"?id=eq.{ann_id}"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.delete(url, headers=get_supabase_headers())
                if resp.status_code in [200, 204]:
                    return {"success": True}
        except Exception as e:
            print("Supabase delete announcement error:", e)

    db = get_local_db()
    db["announcements"] = [a for a in db.get("announcements", []) if str(a.get("id")) != str(ann_id)]
    save_local_db(db)
    return {"success": True}

# ------------------------------------------------------------------------------
# 4. USER ACCOUNTS ENDPOINTS (Req #1, #12)
# ------------------------------------------------------------------------------
@app.get("/api/users")
async def get_users():
    users = await _fetch_merged_users()
    # Never expose passwords or password hashes
    return [public_user(u) for u in users]

def _is_super_admin(users: List[Dict[str, Any]], actor_id: Optional[str]) -> bool:
    if not actor_id:
        return False
    actor = next((u for u in users if str(u.get("id")) == str(actor_id)), None)
    return bool(actor and actor.get("role") == "mho" and actor.get("status", "Active") == "Active" and actor.get("isSuperAdmin"))

@app.post("/api/users")
async def save_user(user: Dict[str, Any]):
    db = get_local_db()
    merged_users = await _fetch_merged_users()
    actor_id = user.pop("actorUserId", None)
    user.pop("isSuperAdmin", None)  # never allow elevation via API

    target_role = str(user.get("role") or "chw").strip().lower()
    if target_role == "mho" and not _is_super_admin(merged_users, actor_id):
        raise HTTPException(status_code=403, detail="Only the Super Admin can create or assign Administrator accounts.")

    secure_user(user)
    user_id = user.get("id") or f"usr-{secrets.token_hex(6)}"
    user["id"] = user_id
    existing_merged = next((u for u in merged_users if str(u.get("id")) == str(user_id)), None)
    if existing_merged is not None:
        if existing_merged.get("isSuperAdmin") and user.get("status") == "Inactive":
            raise HTTPException(status_code=403, detail="The Super Admin account cannot be deactivated.")
        if existing_merged.get("role") == "mho" and not _is_super_admin(merged_users, actor_id):
            raise HTTPException(status_code=403, detail="Only the Super Admin can modify Administrator accounts.")
        saved = {**existing_merged, **user}
    else:
        if not user.get("passwordHash"):
            user.update(hash_password("Temp1234!"))
        if target_role in ("chw", "mho") and "mustChangePassword" not in user:
            user["mustChangePassword"] = True
        saved = user

    local_users = db.setdefault("users", [])
    local_idx = next((i for i, u in enumerate(local_users) if str(u.get("id")) == str(user_id)), None)
    if local_idx is not None:
        local_users[local_idx] = saved
    else:
        local_users.append(saved)
    save_local_db(db)
    await _sync_user_to_supabase(saved)
    return public_user(saved)

@app.put("/api/users/{user_id}")
async def update_user(user_id: str, user: Dict[str, Any]):
    db = get_local_db()
    merged_users = await _fetch_merged_users()
    actor_id = user.pop("actorUserId", None)
    user.pop("isSuperAdmin", None)  # never allow elevation via API

    existing_user = next((u for u in merged_users if str(u.get("id")) == str(user_id)), None)
    if existing_user is None:
        raise HTTPException(status_code=404, detail="User not found.")

    if existing_user.get("isSuperAdmin") and user.get("status") == "Inactive":
        raise HTTPException(status_code=403, detail="The Super Admin account cannot be deactivated.")
    if (existing_user.get("role") == "mho" or user.get("role") == "mho") and not _is_super_admin(merged_users, actor_id):
        raise HTTPException(status_code=403, detail="Only the Super Admin can manage Administrator accounts.")

    secure_user(user)
    updated_user = {**existing_user, **user, "id": existing_user["id"]}
    local_users = db.setdefault("users", [])
    local_idx = next((i for i, u in enumerate(local_users) if str(u.get("id")) == str(user_id)), None)
    if local_idx is not None:
        local_users[local_idx] = updated_user
    else:
        local_users.append(updated_user)
    save_local_db(db)
    await _sync_user_to_supabase(updated_user)
    return public_user(updated_user)

@app.post("/api/auth/register")
async def register(payload: Dict[str, Any]):
    raw_role = str(payload.get("role") or "parent").strip().lower()
    if raw_role != "parent":
        raise HTTPException(
            status_code=403,
            detail="Public registration is restricted to Parent/Guardian accounts only."
        )

    name = str(payload.get("name") or payload.get("fullName") or "").strip()
    email = str(payload.get("email") or "").strip().lower()
    password = str(payload.get("password") or "")
    zone = str(payload.get("zone") or payload.get("location") or "Zone 1, Barangay Manguring").strip()
    relationship = str(payload.get("relationship") or "Mother").strip()
    children_in = payload.get("children") or []

    if not name or not email or len(password) < 6:
        raise HTTPException(status_code=400, detail="Full name, valid email, and password (min 6 characters) are required.")

    merged_users = await _fetch_merged_users()
    if any((u.get("email") or "").lower() == email for u in merged_users):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    db = get_local_db()
    users = db.setdefault("users", [])
    location_val = f"{zone}, Barangay Manguring" if "Barangay" not in zone else zone
    user_id = f"usr-{secrets.token_hex(6)}"
    new_user = {
        "id": user_id,
        "name": name,
        "email": email,
        "role": "parent",
        "displayRole": "Parent/Guardian",
        "relationship": relationship,
        "location": location_val,
        "zone": zone.split(",")[0].strip(),
        "barangay": "Barangay Manguring",
        "status": "Active",
        "lastLogin": "Today",
        "registeredDate": payload.get("registeredDate") or "2026-08-25",
        "isSuperAdmin": False,
        "mustChangePassword": False,
    }
    new_user.update(hash_password(password))
    users.append(new_user)

    created_children = []
    children_store = db.setdefault("children", [])
    for idx, ch in enumerate(children_in):
        cname = str(ch.get("fullName") or ch.get("name") or "").strip()
        if not cname:
            continue
        age_val = int(ch.get("age") or 0)
        age_unit = str(ch.get("ageUnit") or "Months")
        age_months = age_val * 12 if age_unit.lower().startswith("year") else age_val
        parts = cname.split()
        child_rec = {
            "id": ch.get("id") or f"ch-{secrets.token_hex(5)}-{idx}",
            "name": cname,
            "first_name": parts[0] if parts else cname,
            "last_name": " ".join(parts[1:]) if len(parts) > 1 else "",
            "birthDate": ch.get("birthDate") or "",
            "age_months": age_months,
            "ageMonths": age_months,
            "sex": ch.get("gender") or ch.get("sex") or "Male",
            "parent_user_id": user_id,
            "parentUserId": user_id,
            "parent_name": name,
            "parentName": name,
            "parent_phone": email,
            "barangay": "Barangay Manguring",
            "zone": new_user["location"],
            "height_cm": 0.0,
            "heightCm": 0.0,
            "weight_kg": 0.0,
            "weightKg": 0.0,
            "muac_mm": 0,
            "muacMm": 0,
            "status": "Normal",
            "hfa_status": "Normal",
            "wfa_status": "Normal",
            "wfh_status": "Normal",
            "muac_status": "Normal",
            "deworming_status": "Pending Check",
            "improved": False,
            "last_assessed": new_user["registeredDate"],
            "lastAssessed": new_user["registeredDate"],
            "notes": "Registered by Parent/Guardian. Pending Health Worker measurement.",
            "growthRecords": [],
        }
        children_store.insert(0, child_rec)
        created_children.append(child_rec)

    save_local_db(db)

    await _sync_user_to_supabase(new_user)
    if is_supabase_configured() and created_children:
        try:
            sb_headers = {
                **get_supabase_headers(),
                "Prefer": "resolution=merge-duplicates,return=representation",
            }
            sb_children = [
                _clean_sb_dates({
                    "id": c["id"],
                    "name": c["name"],
                    "first_name": c["first_name"],
                    "last_name": c["last_name"],
                    "birth_date": c.get("birthDate") or "",
                    "age_months": c["age_months"],
                    "sex": c["sex"],
                    "parent_user_id": c["parent_user_id"],
                    "parent_name": c["parent_name"],
                    "parent_phone": c["parent_phone"],
                    "barangay": c["barangay"],
                    "zone": c["zone"],
                    "height_cm": c["height_cm"],
                    "weight_kg": c["weight_kg"],
                    "muac_mm": c["muac_mm"],
                    "status": c["status"],
                    "hfa_status": c["hfa_status"],
                    "wfa_status": c["wfa_status"],
                    "wfh_status": c["wfh_status"],
                    "muac_status": c["muac_status"],
                    "deworming_status": c["deworming_status"],
                    "improved": c["improved"],
                    "last_assessed": c["last_assessed"],
                    "notes": c["notes"],
                })
                for c in created_children
            ]
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    f"{SUPABASE_URL}/rest/v1/children?on_conflict=id",
                    json=sb_children,
                    headers=sb_headers,
                )
                if resp.status_code not in (200, 201):
                    print("Supabase register children status:", resp.status_code, resp.text)
        except Exception as e:
            print("Supabase register children error:", e)

    return {"user": public_user(new_user), "children": created_children}

@app.post("/api/auth/change-password")
async def change_password(payload: Dict[str, Any]):
    user_id = str(payload.get("userId") or "").strip()
    email = str(payload.get("email") or "").strip().lower()
    new_password = str(payload.get("newPassword") or "")
    if len(new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters.")

    merged_users = await _fetch_merged_users()
    target = next(
        (u for u in merged_users if (user_id and str(u.get("id")) == user_id) or (email and (u.get("email") or "").lower() == email)),
        None
    )
    if not target:
        raise HTTPException(status_code=404, detail="User account not found.")

    target = dict(target)
    target.update(hash_password(new_password))
    target["mustChangePassword"] = False

    db = get_local_db()
    local_users = db.setdefault("users", [])
    local_idx = next((i for i, u in enumerate(local_users) if str(u.get("id")) == str(target.get("id"))), None)
    if local_idx is not None:
        local_users[local_idx] = target
    else:
        local_users.append(target)

    db.setdefault("audit_logs", []).insert(0, {
        "id": f"aud-{secrets.token_hex(4)}",
        "actor": target.get("name") or email,
        "action": "Completed First-Login Password Change",
        "category": "Security",
        "details": f"{target.get('name')} replaced their temporary password",
        "createdAt": payload.get("updatedAt") or "",
    })
    save_local_db(db)
    await _sync_user_to_supabase(target)
    return {"user": public_user(target)}

@app.post("/api/auth/reset-password")
async def reset_password(payload: Dict[str, Any]):
    email = str(payload.get("email") or "").strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="Email address is required.")
    db = get_local_db()
    db.setdefault("audit_logs", []).insert(0, {
        "id": f"aud-{secrets.token_hex(4)}",
        "action": "Password Reset Requested",
        "category": "Authentication",
        "details": f"Reset link requested for {email}",
        "createdAt": payload.get("requestedAt") or "",
    })
    save_local_db(db)
    return {"success": True, "message": "If an account matches this email, a password reset link has been sent."}

@app.post("/api/auth/login")
async def login(payload: Dict[str, Any]):
    email = str(payload.get("email") or "").strip().lower()
    password = str(payload.get("password") or "")
    role = payload.get("role")
    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required.")

    users = await _fetch_merged_users()
    user = next((u for u in users
                 if (u.get("email") or "").lower() == email or (u.get("name") or "").lower() == email), None)
    # Same message for unknown account and wrong password (no account enumeration)
    if not user or not verify_password(password, user):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    if (user.get("status") or "Active") != "Active":
        raise HTTPException(status_code=403, detail="This account is deactivated. Please contact the Municipal Health Office.")
    if role and user.get("role") != role and not (role == "chw" and user.get("role") == "collector"):
        raise HTTPException(status_code=403, detail="This account is registered under a different portal.")
    return {"user": public_user(user)}

# ------------------------------------------------------------------------------
# 5. MODULES ENDPOINTS (Req #11)
# ------------------------------------------------------------------------------
@app.get("/api/modules")
async def get_modules():
    db = get_local_db()
    return db.get("modules", [])

@app.post("/api/modules")
async def save_module(mod: Dict[str, Any]):
    db = get_local_db()
    modules = db.get("modules", [])
    mod_id = mod.get("id") or f"mod-{len(modules) + 1}"
    mod["id"] = mod_id
    existing_idx = next((i for i, m in enumerate(modules) if m.get("id") == mod_id), None)
    if existing_idx is not None:
        modules[existing_idx] = {**modules[existing_idx], **mod}
        saved = modules[existing_idx]
    else:
        modules.append(mod)
        saved = mod
    db["modules"] = modules
    save_local_db(db)
    return saved

@app.put("/api/modules/{mod_id}")
async def update_module(mod_id: str, mod: Dict[str, Any]):
    db = get_local_db()
    modules = db.get("modules", [])
    existing_idx = next((i for i, m in enumerate(modules) if str(m.get("id")) == str(mod_id)), None)
    if existing_idx is None:
        raise HTTPException(status_code=404, detail="Module not found.")
    modules[existing_idx] = {**modules[existing_idx], **mod, "id": modules[existing_idx]["id"]}
    db["modules"] = modules
    save_local_db(db)
    return modules[existing_idx]

# ------------------------------------------------------------------------------
# 5b. CORRECTION REQUESTS & AUDIT LOGS (Thesis AD 3.2.3 & Data Req 2.3)
# ------------------------------------------------------------------------------
@app.get("/api/correction-requests")
async def get_correction_requests():
    return get_local_db().get("correction_requests", [])

@app.post("/api/correction-requests")
async def create_correction_request(req: Dict[str, Any]):
    db = get_local_db()
    items = db.setdefault("correction_requests", [])
    req_id = req.get("id") or f"cr-{secrets.token_hex(4)}"
    item = {**req, "id": req_id, "status": req.get("status") or "Open"}
    items.insert(0, item)
    save_local_db(db)
    return item

@app.put("/api/correction-requests/{req_id}")
async def update_correction_request(req_id: str, req: Dict[str, Any]):
    db = get_local_db()
    items = db.get("correction_requests", [])
    idx = next((i for i, x in enumerate(items) if str(x.get("id")) == str(req_id)), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Correction request not found.")
    items[idx] = {**items[idx], **req, "id": items[idx]["id"]}
    save_local_db(db)
    return items[idx]

@app.get("/api/audit-logs")
async def get_audit_logs():
    return get_local_db().get("audit_logs", [])

@app.post("/api/audit-logs")
async def create_audit_log(entry: Dict[str, Any]):
    db = get_local_db()
    logs = db.setdefault("audit_logs", [])
    item = {**entry, "id": entry.get("id") or f"aud-{secrets.token_hex(4)}"}
    logs.insert(0, item)
    db["audit_logs"] = logs[:300]
    save_local_db(db)
    return item

# ------------------------------------------------------------------------------
# 6. PARENT GROUPS ENDPOINTS (Req #8)
# ------------------------------------------------------------------------------
@app.get("/api/groups")
async def get_groups():
    db = get_local_db()
    return db.get("groups", [])

@app.post("/api/groups")
async def save_group(grp: Dict[str, Any]):
    db = get_local_db()
    groups = db.get("groups", [])
    grp_id = grp.get("id") or f"grp-{len(groups) + 1}"
    grp["id"] = grp_id
    existing_idx = next((i for i, g in enumerate(groups) if g.get("id") == grp_id), None)
    if existing_idx is not None:
        groups[existing_idx] = {**groups[existing_idx], **grp}
    else:
        groups.append(grp)
    db["groups"] = groups
    save_local_db(db)
    return grp

# ------------------------------------------------------------------------------
# 7. BARANGAYS ENDPOINTS (Admin Master Registry)
# ------------------------------------------------------------------------------
@app.get("/api/barangays")
async def get_barangays():
    db = get_local_db()
    return db.get("barangays", [
        {"id": "brgy-1", "name": "Barangay Manguiring"}
    ])

@app.post("/api/barangays")
async def create_barangay(brgy: Dict[str, Any]):
    db = get_local_db()
    barangays = db.setdefault("barangays", [])
    name = (brgy.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Barangay name is required")
    # Duplicate check
    if any(b.get("name", "").lower() == name.lower() for b in barangays):
        raise HTTPException(status_code=400, detail="Barangay already exists")
    new_id = f"brgy-{int(len(barangays)) + 1}"
    new_brgy = {"id": new_id, "name": name, "created_at": brgy.get("createdAt") or "2026-09-12"}
    barangays.append(new_brgy)
    save_local_db(db)
    return new_brgy

@app.put("/api/barangays/{brgy_id}")
async def update_barangay(brgy_id: str, brgy: Dict[str, Any]):
    db = get_local_db()
    barangays = db.get("barangays", [])
    new_name = (brgy.get("name") or "").strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="New barangay name is required")
    target = next((b for b in barangays if str(b.get("id")) == str(brgy_id)), None)
    if not target:
        raise HTTPException(status_code=404, detail="Barangay not found")
    old_name = target.get("name")
    target["name"] = new_name
    
    # Cascade rename to children, users, reports
    if old_name and old_name != new_name:
        for c in db.get("children", []):
            if c.get("barangay") == old_name:
                c["barangay"] = new_name
        for u in db.get("users", []):
            if u.get("barangay") == old_name:
                u["barangay"] = new_name
        for r in db.get("monthly_reports", []):
            if r.get("barangay") == old_name:
                r["barangay"] = new_name

    save_local_db(db)
    return target

@app.delete("/api/barangays/{brgy_id}")
async def delete_barangay(brgy_id: str):
    db = get_local_db()
    barangays = db.get("barangays", [])
    db["barangays"] = [b for b in barangays if str(b.get("id")) != str(brgy_id)]
    save_local_db(db)
    return {"success": True}


# ==============================================================================
# STATIC FILES & NEXT.JS STATIC EXPORT ROUTING (Render Unified Deploy)
# ==============================================================================

NEXT_OUT_DIR = BASE_DIR / "frontend" / "out"

# Keep /video mounted from root (avoids duplicating 34MB video inside frontend/out)
for folder in ["video", "css", "js", "assets", "icon"]:
    p = BASE_DIR / folder
    if p.exists() and p.is_dir():
        app.mount(f"/{folder}", StaticFiles(directory=str(p)), name=folder)

@app.get("/manifest.json")
async def manifest():
    next_manifest = NEXT_OUT_DIR / "manifest.json"
    if next_manifest.is_file():
        return FileResponse(next_manifest, media_type="application/json")
    f = BASE_DIR / "manifest.json"
    if f.exists():
        return FileResponse(f, media_type="application/json")
    raise HTTPException(status_code=404)

@app.get("/sw.js")
async def service_worker():
    next_sw = NEXT_OUT_DIR / "sw.js"
    if next_sw.is_file():
        return FileResponse(next_sw, media_type="application/javascript")
    f = BASE_DIR / "sw.js"
    if f.exists():
        return FileResponse(f, media_type="application/javascript")
    raise HTTPException(status_code=404)

@app.get("/.env")
async def public_env():
    # The real .env file is NEVER sent: only the browser-safe values are generated here.
    lines = [f"{key}={os.getenv(key, '')}" for key in PUBLIC_ENV_KEYS]
    return Response("\n".join(lines) + "\n", media_type="text/plain",
                    headers={"Cache-Control": "no-store"})

PUBLIC_ROOT_FILES = {"NutriLearn.apk"}

def _safe_next_file(rel_path: str) -> Optional[Path]:
    if not NEXT_OUT_DIR.exists():
        return None
    clean = rel_path.strip("/")
    out_resolved = NEXT_OUT_DIR.resolve()
    candidates = []
    if not clean:
        candidates.append(NEXT_OUT_DIR / "index.html")
    else:
        candidates.extend([
            NEXT_OUT_DIR / clean,
            NEXT_OUT_DIR / clean / "index.html",
            NEXT_OUT_DIR / f"{clean}.html",
        ])
    for cand in candidates:
        try:
            resolved = cand.resolve()
            if (resolved == out_resolved or out_resolved in resolved.parents) and resolved.is_file():
                return resolved
        except Exception:
            continue
    return None

@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404)
    if full_path in PUBLIC_ROOT_FILES:
        file_path = BASE_DIR / full_path
        if file_path.is_file():
            return FileResponse(file_path)

    if NEXT_OUT_DIR.exists():
        found = _safe_next_file(full_path)
        if found is not None:
            return FileResponse(found)
        index_html = NEXT_OUT_DIR / "index.html"
        if index_html.is_file():
            return FileResponse(index_html)

    return FileResponse(BASE_DIR / "index.html")

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8085))
    print(f"🚀 Starting NutriLearn FastAPI Backend on port {port}...")
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
