import os
import json
import hashlib
import hmac
import secrets
from datetime import date, datetime, timezone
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
        "deleted_ids": {
            "users": [],
            "children": [],
            "announcements": [],
            "barangays": [],
        },
    }
    if LOCAL_DB_FILE.exists():
        try:
            with open(LOCAL_DB_FILE, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, dict):
                    merged = {**defaults, **loaded}
                    if not isinstance(merged.get("deleted_ids"), dict):
                        merged["deleted_ids"] = dict(defaults["deleted_ids"])
                    else:
                        merged["deleted_ids"] = {**defaults["deleted_ids"], **merged["deleted_ids"]}
                    return merged
        except Exception:
            pass
    return defaults

def _deleted_set(db: Dict[str, Any], bucket: str) -> set:
    raw = (db.get("deleted_ids") or {}).get(bucket) or []
    return {str(x).strip().lower() for x in raw if str(x).strip()}

def _mark_deleted(db: Dict[str, Any], bucket: str, *identifiers: Optional[str]) -> None:
    deleted = db.setdefault("deleted_ids", {})
    items = list(deleted.get(bucket) or [])
    existing = {str(x).strip().lower() for x in items}
    for ident in identifiers:
        val = str(ident or "").strip()
        if val and val.lower() not in existing:
            items.append(val)
            existing.add(val.lower())
    deleted[bucket] = items[-500:]

def _unmark_deleted(db: Dict[str, Any], bucket: str, *identifiers: Optional[str]) -> None:
    deleted = db.get("deleted_ids")
    if not isinstance(deleted, dict):
        return
    targets = {str(ident or "").strip().lower() for ident in identifiers if str(ident or "").strip()}
    if not targets:
        return
    items = deleted.get(bucket) or []
    deleted[bucket] = [x for x in items if str(x).strip().lower() not in targets]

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

def compute_age_months_from_dob(dob_str: Optional[str], as_of_str: Optional[str] = None) -> Optional[int]:
    """Compute completed months from a YYYY-MM-DD birth date up to as_of_str (or today)."""
    raw = str(dob_str or "").strip()
    if not raw:
        return None
    try:
        dob = date.fromisoformat(raw[:10])
    except ValueError:
        return None
    ref = date.today()
    if as_of_str:
        try:
            ref = date.fromisoformat(str(as_of_str).strip()[:10])
        except ValueError:
            pass
    if dob > ref:
        return None
    months = (ref.year - dob.year) * 12 + (ref.month - dob.month)
    if ref.day < dob.day:
        months -= 1
    return max(0, months)

def _apply_dynamic_age(child: Dict[str, Any]) -> Dict[str, Any]:
    """Ensure birthDate/birth_date sync and dynamically compute ageMonths from DOB."""
    out = dict(child)
    dob = str(out.get("birthDate") or out.get("birth_date") or "").strip()
    if dob:
        out["birthDate"] = dob
        out["birth_date"] = dob
        computed = compute_age_months_from_dob(dob)
        if computed is not None:
            out["ageMonths"] = computed
            out["age_months"] = computed
    return out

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

def _default_prototype_user(uid: str) -> Dict[str, Any]:
    templates = {
        "usr-admin": {
            "id": "usr-admin",
            "name": "Dr. Jose Lim",
            "email": "mho@nutrilearn.ph",
            "role": "mho",
            "displayRole": "Administrator",
            "location": "Municipal Health Office, Calabanga",
            "zone": "All Zones",
            "barangay": "All Barangays",
            "status": "Active",
            "lastLogin": "Today",
            "registeredDate": "2026-08-01",
            "isSuperAdmin": True,
            "mustChangePassword": False,
        },
        "usr-1": {
            "id": "usr-1",
            "name": "Nurse Ana Reyes",
            "email": "ana.reyes@nutrilearn.ph",
            "role": "chw",
            "displayRole": "Health Worker",
            "location": "Zone 1, Barangay Manguring",
            "zone": "Zone 1",
            "barangay": "Barangay Manguring",
            "status": "Active",
            "lastLogin": "Today",
            "registeredDate": "2026-08-10",
            "mustChangePassword": False,
        },
        "usr-2": {
            "id": "usr-2",
            "name": "Maria Santos",
            "email": "maria.santos@nutrilearn.ph",
            "role": "parent",
            "displayRole": "Parent/Guardian",
            "relationship": "Mother",
            "location": "Zone 1, Barangay Manguring",
            "zone": "Zone 1",
            "barangay": "Barangay Manguring",
            "status": "Active",
            "lastLogin": "Today",
            "registeredDate": "2026-08-12",
            "mustChangePassword": False,
        },
    }
    rec = dict(templates[uid])
    rec.update(hash_password("Password123!"))
    return rec

async def _fetch_merged_users() -> List[Dict[str, Any]]:
    db = get_local_db()
    deleted_markers = _deleted_set(db, "users")
    all_local = [dict(u) for u in db.get("users", [])]
    local_users = [
        u for u in all_local
        if str(u.get("id") or "").lower() not in deleted_markers
        and str(u.get("email") or "").strip().lower() not in deleted_markers
    ]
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

    def _find_local_proto(uid: str) -> Dict[str, Any]:
        for src in (all_local,):
            found = next((u for u in src if str(u.get("id") or "") == uid), None)
            if found:
                rec = dict(found)
                if not rec.get("passwordHash"):
                    rec.update(hash_password("Password123!"))
                if uid == "usr-admin":
                    rec["isSuperAdmin"] = True
                return rec
        return _default_prototype_user(uid)

    if len(sb_rows) == 0:
        for proto_id in ("usr-admin", "usr-1", "usr-2"):
            proto = _find_local_proto(proto_id)
            p_email = (proto.get("email") or "").strip().lower()
            if proto_id == "usr-admin" or (
                proto_id.lower() not in deleted_markers and p_email not in deleted_markers
            ):
                await _sync_user_to_supabase(proto)
        return local_users

    # Supabase returned rows (service key active): treat Supabase as authoritative,
    # enriching each row with matching local metadata (e.g., lastLogin/passwordIterations).
    merged: List[Dict[str, Any]] = []
    to_sync: List[Dict[str, Any]] = []
    for sb_row in sb_rows:
        mapped = _user_from_supabase_row(sb_row)
        uid = str(mapped.get("id") or "")
        email = (mapped.get("email") or "").lower()
        if uid.lower() in deleted_markers or (email and email in deleted_markers):
            continue
        existing = next(
            (
                u for u in local_users
                if (uid and str(u.get("id")) == uid)
                or (email and (u.get("email") or "").lower() == email)
            ),
            None,
        )
        if existing is not None:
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
            if uid in ("usr-admin", "usr-1", "usr-2") and not mapped.get("passwordHash") and combined.get("passwordHash"):
                to_sync.append(combined)
            merged.append(combined)
        else:
            if uid in ("usr-admin", "usr-1", "usr-2") and not mapped.get("passwordHash"):
                mapped.update(hash_password("Password123!"))
                to_sync.append(mapped)
            merged.append(mapped)

    def _has_user(target_id: str, target_email: str) -> bool:
        return any(
            str(u.get("id") or "") == target_id or (u.get("email") or "").strip().lower() == target_email
            for u in merged
        )

    admin_missing = not _has_user("usr-admin", "mho@nutrilearn.ph")
    bhw_missing = not _has_user("usr-1", "ana.reyes@nutrilearn.ph")
    parent_missing = not _has_user("usr-2", "maria.santos@nutrilearn.ph")

    if admin_missing:
        admin_user = _find_local_proto("usr-admin")
        merged.append(admin_user)
        to_sync.append(admin_user)

    # One-time seed of BHW & Parent prototype accounts if Supabase never had them yet
    if admin_missing or (bhw_missing and parent_missing):
        for proto_id, proto_email in (("usr-1", "ana.reyes@nutrilearn.ph"), ("usr-2", "maria.santos@nutrilearn.ph")):
            if (
                not _has_user(proto_id, proto_email)
                and proto_id.lower() not in deleted_markers
                and proto_email not in deleted_markers
            ):
                proto_user = _find_local_proto(proto_id)
                merged.append(proto_user)
                to_sync.append(proto_user)

    for sync_u in to_sync:
        await _sync_user_to_supabase(sync_u)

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
        "supabase_service_key_set": bool(os.getenv("SUPABASE_SERVICE_KEY")),
        "supabase_url": SUPABASE_URL if is_supabase_configured() else None
    }

# ------------------------------------------------------------------------------
# 1. CHILDREN ENDPOINTS
# ------------------------------------------------------------------------------
JSON_WRAPPER_PREFIX = "__JSON__:"

def _merge_supabase_rows(
    sb_rows: List[Dict[str, Any]],
    local_rows: List[Dict[str, Any]],
    id_key: str = "id",
    fallback_id_key: Optional[str] = None,
    deleted_ids: Optional[set] = None,
) -> List[Dict[str, Any]]:
    """Merge Supabase rows with local_db.json rows so app-only fields and local-only records are preserved."""
    def _row_key(item: Dict[str, Any]) -> str:
        val = item.get(id_key) or (item.get(fallback_id_key) if fallback_id_key else None)
        return str(val) if val is not None else ""

    del_set = deleted_ids or set()
    local_by_id = {_row_key(r): r for r in local_rows if _row_key(r) and _row_key(r).lower() not in del_set}
    merged: List[Dict[str, Any]] = []
    seen: set = set()
    for row in sb_rows:
        rid = _row_key(row)
        if rid and rid.lower() in del_set:
            continue
        local_match = local_by_id.get(rid, {})
        non_null_sb = {k: v for k, v in row.items() if v is not None}
        merged.append({**local_match, **non_null_sb})
        if rid:
            seen.add(rid)
    for local_row in local_rows:
        rid = _row_key(local_row)
        if rid and rid.lower() in del_set:
            continue
        if not rid or rid not in seen:
            merged.append(local_row)
    return merged

LEGACY_ORPHAN_CHILD_IDS = {"ch-4", "ch-5", "ch-6"}

@app.get("/api/children")
async def get_children(barangay: Optional[str] = None):
    db = get_local_db()
    deleted_children = _deleted_set(db, "children") | LEGACY_ORPHAN_CHILD_IDS
    current_users = await _fetch_merged_users()
    valid_parent_ids = {
        str(u.get("id"))
        for u in current_users
        if u.get("role") == "parent" and u.get("id")
    }
    valid_parent_names = {
        str(u.get("name") or "").strip().lower()
        for u in current_users
        if u.get("role") == "parent" and str(u.get("name") or "").strip()
    }

    def _is_connected_child(c: Dict[str, Any]) -> bool:
        cid = str(c.get("id") or "").strip().lower()
        if cid in deleted_children:
            return False
        puid = str(c.get("parentUserId") or c.get("parent_user_id") or "").strip()
        pname = str(c.get("parentName") or c.get("parent_name") or "").strip().lower()
        if puid:
            return puid in valid_parent_ids
        return bool(pname and pname in valid_parent_names)

    local_children = [
        c for c in db.get("children", [])
        if _is_connected_child(c)
    ]
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/children?select=*&order=last_assessed.desc"
            if barangay and barangay != "All Barangays":
                url += f"&barangay=eq.{barangay}"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=get_supabase_headers())
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and len(sb_rows) > 0:
                        for row in sb_rows:
                            rid = str(row.get("id") or "").strip().lower()
                            if rid in LEGACY_ORPHAN_CHILD_IDS:
                                try:
                                    await client.delete(
                                        f"{SUPABASE_URL}/rest/v1/children?id=eq.{row.get('id')}",
                                        headers=get_supabase_headers(),
                                    )
                                except Exception:
                                    pass
                        local_filtered = (
                            [c for c in local_children if c.get("barangay") == barangay]
                            if barangay and barangay != "All Barangays"
                            else local_children
                        )
                        merged = _merge_supabase_rows(sb_rows, local_filtered, deleted_ids=deleted_children)
                        return [_apply_dynamic_age(c) for c in merged if _is_connected_child(c)]
                else:
                    print("Supabase get children status:", resp.status_code, resp.text)
        except Exception as e:
            print("Supabase get children error:", e)

    if barangay and barangay != "All Barangays":
        return [_apply_dynamic_age(c) for c in local_children if c.get("barangay") == barangay]
    return [_apply_dynamic_age(c) for c in local_children]

# Fields the app keeps per child that are not columns in the Supabase table
CHILD_EXTRA_FIELDS = (
    "birthDate", "zone", "submittedBy", "growthRecords", "dewormingRecords",
    "followUps", "nextFollowUpDate", "assignedModules", "completedModules",
    "ageMonths", "ageUnit", "heightCm", "weightKg", "muacMm", "muacCm",
    "parentName", "parentPhone", "parentUserId", "hfaStatus", "wfaStatus",
    "wfhStatus", "muacStatus", "dewormingStatus", "dewormingDate",
    "dewormingNextDate", "lastAssessed",
    "caseStatus", "caseClosedDate", "caseCloseNote", "transferredFrom", "transferredAt"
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
    birth_date = str(child.get("birthDate") or child.get("birth_date") or "").strip()
    height_cm = float(child.get("heightCm") or child.get("height_cm") or 0.0)
    weight_kg = float(child.get("weightKg") or child.get("weight_kg") or 0.0)
    if height_cm <= 0 or weight_kg <= 0:
        raise HTTPException(
            status_code=400,
            detail="Weight (kg) and height (cm) must be measured when recording a child health profile."
        )
    last_assessed = child.get("lastAssessed") or child.get("last_assessed") or date.today().isoformat()
    computed_age = compute_age_months_from_dob(birth_date, last_assessed) or compute_age_months_from_dob(birth_date)
    age_months = computed_age if computed_age is not None else int(child.get("ageMonths") or child.get("age_months") or 0)
    payload = {
        "id": child_id,
        "name": full_name,
        "first_name": first_name,
        "last_name": last_name,
        "birth_date": birth_date,
        "age_months": age_months,
        "sex": child.get("sex", "Male"),
        "parent_user_id": child.get("parentUserId") or child.get("parent_user_id") or None,
        "parent_name": child.get("parentName") or child.get("parent_name") or "Guardian",
        "parent_phone": child.get("parentPhone") or child.get("parent_phone") or "",
        "barangay": child.get("barangay", "Barangay Manguiring"),
        "height_cm": height_cm,
        "weight_kg": weight_kg,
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
        "last_assessed": last_assessed,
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
    _unmark_deleted(db, "children", child_id)
    children = db.setdefault("children", [])
    record = _apply_dynamic_age({**child_extras(child), **payload})
    existing = next((i for i, c in enumerate(children) if str(c.get("id")) == child_id), None)
    if existing is None:
        children.insert(0, record)
    else:
        children[existing] = {**children[existing], **record}   # replayed offline create
    save_local_db(db)
    if sb_synced and sb_row is not None:
        return _apply_dynamic_age({**record, **sb_row})
    return record

@app.put("/api/children/{child_id}")
async def update_child(child_id: str, child: Dict[str, Any]):
    db_snapshot = get_local_db()
    existing_local = next(
        (c for c in db_snapshot.get("children", []) if str(c.get("id")) == str(child_id)),
        {}
    )
    birth_date = str(
        child.get("birthDate")
        or child.get("birth_date")
        or existing_local.get("birthDate")
        or existing_local.get("birth_date")
        or ""
    ).strip()
    computed_age = compute_age_months_from_dob(birth_date)
    age_months = (
        computed_age
        if computed_age is not None
        else int(child.get("ageMonths") or child.get("age_months") or existing_local.get("ageMonths") or 0)
    )
    update_data = {
        "name": child.get("name") or f"{child.get('first_name', '')} {child.get('last_name', '')}".strip() or None,
        "birth_date": birth_date if birth_date else None,
        "age_months": age_months,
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
    if child.get("caseStatus") is not None:
        update_data["case_status"] = child.get("caseStatus")
    if child.get("caseClosedDate") is not None:
        update_data["case_closed_date"] = child.get("caseClosedDate") or ""
    if child.get("caseCloseNote") is not None:
        update_data["case_close_note"] = child.get("caseCloseNote") or ""
    update_data = {k: v for k, v in update_data.items() if v is not None}

    sb_updated = False
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/children?id=eq.{child_id}"
            sb_patch = _clean_sb_dates(update_data, CHILD_DATE_COLUMNS + ("case_closed_date",))
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.patch(url, json=sb_patch, headers=get_supabase_headers())
                if resp.status_code == 400:
                    for extra_k in ("case_status", "case_closed_date", "case_close_note"):
                        sb_patch.pop(extra_k, None)
                    resp = await client.patch(url, json=sb_patch, headers=get_supabase_headers())
                if resp.status_code in [200, 204]:
                    patched_rows = resp.json() if resp.status_code == 200 else []
                    if resp.status_code == 200 and isinstance(patched_rows, list) and len(patched_rows) == 0:
                        upsert_headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
                        up_resp = await client.post(
                            f"{SUPABASE_URL}/rest/v1/children?on_conflict=id",
                            json=[{"id": child_id, **sb_patch}],
                            headers=upsert_headers,
                        )
                        sb_updated = up_resp.status_code in (200, 201)
                    else:
                        sb_updated = True
                else:
                    print("Supabase update child status:", resp.status_code, resp.text)
        except Exception as e:
            print("Supabase update child error:", e)

    # Local cache & fallback
    db = get_local_db()
    _unmark_deleted(db, "children", child_id)
    for item in db.get("children", []):
        if str(item.get("id")) == str(child_id):
            item.update(child_extras(child))
            item.update(update_data)
            item.update(_apply_dynamic_age(item))
            save_local_db(db)
            return item
    new_record = _apply_dynamic_age({"id": child_id, **child_extras(child), **update_data})
    db.setdefault("children", []).insert(0, new_record)
    save_local_db(db)
    return new_record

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
    _mark_deleted(db, "children", child_id)
    save_local_db(db)
    return {"success": True, "deleted": child_id}

# ------------------------------------------------------------------------------
# 2. MONTHLY REPORTS ENDPOINTS
# ------------------------------------------------------------------------------
@app.get("/api/reports")
async def get_reports():
    db = get_local_db()
    local_reports = db.get("monthly_reports", [])
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/monthly_reports?select=*&order=submitted_date.desc"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=get_supabase_headers())
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and len(sb_rows) > 0:
                        return _merge_supabase_rows(sb_rows, local_reports, fallback_id_key="report_code")
        except Exception as e:
            print("Supabase get reports error:", e)

    return local_reports

@app.post("/api/reports")
async def submit_report(report: Dict[str, Any]):
    report_code = str(report.get("reportId") or report.get("report_code") or f"REP-{os.urandom(3).hex().upper()}")
    report_id = str(report.get("id") or report_code)
    payload = {
        "id": report_id,
        "report_code": report_code,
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

    sb_row: Optional[Dict[str, Any]] = None
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/monthly_reports?on_conflict=id"
            headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=[_clean_sb_dates(payload)], headers=headers)
                if resp.status_code in [200, 201]:
                    data = resp.json()
                    if isinstance(data, list) and data:
                        sb_row = data[0]
                else:
                    print("Supabase submit report status:", resp.status_code, resp.text)
        except Exception as e:
            print("Supabase submit report error:", e)

    # Report period, child group and overdue follow-ups (Thesis AD 3.2.2) are kept
    # in the local store; the Supabase monthly_reports table has no such columns.
    extras = {
        "reportId": report_code,
        "report_period": report.get("reportPeriod") or report.get("report_period") or "",
        "child_group": report.get("childGroup") or report.get("child_group") or "",
        "overdue_follow_ups": int(report.get("overdueFollowUps") or report.get("overdue_follow_ups") or 0),
    }
    full_record = {**payload, **extras}
    db = get_local_db()
    existing_reports = [
        r for r in db.setdefault("monthly_reports", [])
        if str(r.get("id")) != report_id and str(r.get("report_code")) != report_code
    ]
    existing_reports.insert(0, full_record)
    db["monthly_reports"] = existing_reports
    save_local_db(db)
    if sb_row is not None:
        return {**full_record, **sb_row}
    return full_record

@app.put("/api/reports/{report_id}")
async def update_report(report_id: str, report: Dict[str, Any]):
    db = get_local_db()
    reports = db.get("monthly_reports", [])
    target = next((r for r in reports if str(r.get("id")) == str(report_id) or str(r.get("report_code")) == str(report_id) or str(r.get("reportId")) == str(report_id)), None)
    if target is None:
        target = {"id": report_id, "report_code": report_id}
        reports.insert(0, target)
    for k in ("status", "notes", "reviewedBy", "reviewedAt"):
        if k in report:
            target[k] = report[k]
    save_local_db(db)

    if is_supabase_configured():
        try:
            sb_patch = {k: target[k] for k in ("status", "notes") if k in target}
            if sb_patch:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    await client.patch(
                        f"{SUPABASE_URL}/rest/v1/monthly_reports?or=(id.eq.{report_id},report_code.eq.{report_id})",
                        json=sb_patch,
                        headers=get_supabase_headers(),
                    )
        except Exception as e:
            print("Supabase update report error:", e)

    return target

# ------------------------------------------------------------------------------
# 2b. "TRY IT AT HOME" ACTIVITY LOGS (ERD: ACTIVITY_LOG; Thesis AD 3.2.1 / UC-02)
# Parents' self-reported feeding actions, synced from the phone (also when the
# phone was offline and reconnects) so Health Workers can review them.
# ------------------------------------------------------------------------------
def _activity_to_supabase(entry: Dict[str, Any]) -> Dict[str, Any]:
    payload: Dict[str, Any] = {
        "id": str(entry.get("id") or ""),
        "child_id": str(entry.get("childId") or "").strip() or None,
        "child_name": str(entry.get("childName") or ""),
        "parent_name": str(entry.get("parentName") or ""),
        "barangay": str(entry.get("barangay") or ""),
        "action_title": str(entry.get("activityTitle") or ""),
        "time_submitted": str(entry.get("completedAt") or ""),
        "ingredients_used": str(entry.get("ingredientsUsed") or ""),
        "child_acceptance": str(entry.get("childAcceptance") or ""),
        "parent_notes": JSON_WRAPPER_PREFIX + json.dumps(entry),
        "evaluation_status": str(entry.get("status") or "Pending Review"),
        "bhw_feedback": str(entry.get("bhwFeedback") or ""),
        "evaluated_by": str(entry.get("evaluatedBy") or ""),
    }
    raw_date = str(entry.get("completionDate") or "").strip()
    if raw_date:
        try:
            date.fromisoformat(raw_date[:10])
            payload["date_submitted"] = raw_date[:10]
        except ValueError:
            pass
    return payload

def _activity_from_supabase(row: Dict[str, Any]) -> Dict[str, Any]:
    raw_notes = str(row.get("parent_notes") or "")
    if raw_notes.startswith(JSON_WRAPPER_PREFIX):
        try:
            parsed = json.loads(raw_notes[len(JSON_WRAPPER_PREFIX):])
            if isinstance(parsed, dict):
                if row.get("evaluation_status"):
                    parsed["status"] = row["evaluation_status"]
                if row.get("bhw_feedback"):
                    parsed["bhwFeedback"] = row["bhw_feedback"]
                if row.get("evaluated_by"):
                    parsed["evaluatedBy"] = row["evaluated_by"]
                return parsed
        except Exception:
            pass
    return {
        "id": str(row.get("id") or ""),
        "activityId": str(row.get("action_category") or ""),
        "activityTitle": str(row.get("action_title") or ""),
        "parentUserId": "",
        "parentName": str(row.get("parent_name") or ""),
        "childId": str(row.get("child_id") or "") or None,
        "childName": str(row.get("child_name") or "") or None,
        "barangay": str(row.get("barangay") or ""),
        "completedAt": str(row.get("time_submitted") or ""),
        "completionDate": str(row.get("date_submitted") or ""),
        "ingredientsUsed": str(row.get("ingredients_used") or ""),
        "childAcceptance": str(row.get("child_acceptance") or ""),
        "notes": raw_notes,
        "status": str(row.get("evaluation_status") or "Pending Review"),
        "bhwFeedback": str(row.get("bhw_feedback") or ""),
        "evaluatedBy": str(row.get("evaluated_by") or ""),
    }

async def _sync_activity_to_supabase(entry: Dict[str, Any]) -> None:
    if not is_supabase_configured():
        return
    try:
        headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{SUPABASE_URL}/rest/v1/try_home_submissions?on_conflict=id",
                json=[_activity_to_supabase(entry)],
                headers=headers,
            )
            if resp.status_code not in (200, 201):
                print("Supabase sync activity status:", resp.status_code, resp.text)
    except Exception as e:
        print("Supabase sync activity error:", e)

@app.get("/api/activity-logs")
async def get_activity_logs(barangay: Optional[str] = None):
    local_logs = get_local_db().get("activity_logs", [])
    merged_logs = local_logs
    if is_supabase_configured():
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    f"{SUPABASE_URL}/rest/v1/try_home_submissions?select=*&order=created_at.desc",
                    headers=get_supabase_headers(),
                )
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and len(sb_rows) > 0:
                        parsed_sb = [_activity_from_supabase(r) for r in sb_rows]
                        merged_logs = _merge_supabase_rows(parsed_sb, local_logs)
        except Exception as e:
            print("Supabase get activity logs error:", e)
    if barangay:
        merged_logs = [l for l in merged_logs if l.get("barangay") == barangay]
    return merged_logs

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
    await _sync_activity_to_supabase(saved)
    return saved

# ------------------------------------------------------------------------------
# 3. ANNOUNCEMENTS ENDPOINTS
# ------------------------------------------------------------------------------
@app.get("/api/announcements")
async def get_announcements():
    db = get_local_db()
    deleted_anns = _deleted_set(db, "announcements")
    local_anns = [
        a for a in db.get("announcements", [])
        if str(a.get("id") or "").lower() not in deleted_anns
    ]
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/announcements?select=*&order=created_at.desc"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=get_supabase_headers())
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and len(sb_rows) > 0:
                        return _merge_supabase_rows(sb_rows, local_anns, deleted_ids=deleted_anns)
        except Exception as e:
            print("Supabase get announcements error:", e)

    return local_anns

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
        "deliveryMode": ann.get("deliveryMode") or ann.get("delivery_mode") or "relay",
        "relayedBarangays": ann.get("relayedBarangays") or ann.get("relayed_barangays") or {},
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

    sb_row: Optional[Dict[str, Any]] = None
    if is_supabase_configured():
        try:
            sb_payload = _clean_sb_dates({
                "id": payload["id"],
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
                "event_date": payload["eventDate"] or None,
                "event_time": payload["eventTime"],
                "location": payload["location"],
                "relay_by_date": payload["relayByDate"],
                "delivery_mode": payload["deliveryMode"],
                "relayed_barangays": payload["relayedBarangays"],
                "pinned": payload["pinned"],
                "status": payload["status"],
            })
            url = f"{SUPABASE_URL}/rest/v1/announcements?on_conflict=id"
            headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=[sb_payload], headers=headers)
                if resp.status_code == 400:
                    core_payload = _clean_sb_dates({
                        "id": payload["id"],
                        "title": payload["title"],
                        "content": payload["content"],
                        "category": payload["category"],
                        "barangay": payload["barangay"],
                        "event_date": payload["eventDate"] or None,
                        "status": payload["status"],
                    })
                    resp = await client.post(url, json=[core_payload], headers=headers)
                if resp.status_code in [200, 201]:
                    data = resp.json()
                    if isinstance(data, list) and data:
                        sb_row = data[0]
        except Exception as e:
            print("Supabase create announcement error:", e)

    db = get_local_db()
    _unmark_deleted(db, "announcements", payload["id"])
    anns_list = [a for a in db.setdefault("announcements", []) if str(a.get("id")) != str(payload["id"])]
    anns_list.insert(0, payload)
    db["announcements"] = anns_list
    save_local_db(db)
    if sb_row is not None:
        return {**payload, **sb_row}
    return payload

@app.put("/api/announcements/{ann_id}")
async def update_announcement(ann_id: str, ann: Dict[str, Any]):
    db = get_local_db()
    anns = db.setdefault("announcements", [])
    target = next((a for a in anns if str(a.get("id")) == str(ann_id)), None)

    editable_map = {
        "title": ann.get("title"),
        "content": ann.get("content") if ann.get("content") is not None else ann.get("details"),
        "category": ann.get("category") if ann.get("category") is not None else ann.get("type"),
        "targetZones": ann.get("targetZones") if ann.get("targetZones") is not None else ann.get("targetZone"),
        "barangay": ann.get("barangay"),
        "deliveryMode": ann.get("deliveryMode") if ann.get("deliveryMode") is not None else ann.get("delivery_mode"),
        "relayedBarangays": ann.get("relayedBarangays") if ann.get("relayedBarangays") is not None else ann.get("relayed_barangays"),
        "eventDate": ann.get("eventDate") if ann.get("eventDate") is not None else ann.get("date"),
        "relayByDate": ann.get("relayByDate") if ann.get("relayByDate") is not None else ann.get("relayDeadline"),
        "eventTime": ann.get("eventTime") if ann.get("eventTime") is not None else ann.get("time"),
        "location": ann.get("location") if ann.get("location") is not None else ann.get("venue"),
        "status": ann.get("status"),
    }
    clean_updates = {k: v for k, v in editable_map.items() if v is not None}

    if target is None:
        target = {"id": ann_id, "barangay": "Barangay Manguring", "status": "pending", **clean_updates}
        anns.insert(0, target)
    else:
        target.update(clean_updates)

    _unmark_deleted(db, "announcements", ann_id)
    save_local_db(db)

    if is_supabase_configured():
        try:
            sb_patch: Dict[str, Any] = {}
            if "title" in clean_updates:
                sb_patch["title"] = clean_updates["title"]
            if "content" in clean_updates:
                sb_patch["content"] = clean_updates["content"]
            if "category" in clean_updates:
                sb_patch["category"] = clean_updates["category"]
            if "barangay" in clean_updates:
                sb_patch["barangay"] = clean_updates["barangay"]
            if "deliveryMode" in clean_updates:
                sb_patch["delivery_mode"] = clean_updates["deliveryMode"]
            if "relayedBarangays" in clean_updates:
                sb_patch["relayed_barangays"] = clean_updates["relayedBarangays"]
            if "eventDate" in clean_updates:
                sb_patch["event_date"] = clean_updates["eventDate"] or None
            if "eventTime" in clean_updates:
                sb_patch["event_time"] = clean_updates["eventTime"]
            if "location" in clean_updates:
                sb_patch["location"] = clean_updates["location"]
            if "relayByDate" in clean_updates:
                sb_patch["relay_by_date"] = clean_updates["relayByDate"]
            if "status" in clean_updates:
                sb_patch["status"] = clean_updates["status"]
            if sb_patch:
                sb_patch = _clean_sb_dates(sb_patch)
                url = f"{SUPABASE_URL}/rest/v1/announcements?id=eq.{ann_id}"
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.patch(url, json=sb_patch, headers=get_supabase_headers())
                    if resp.status_code == 200 and isinstance(resp.json(), list) and len(resp.json()) == 0:
                        upsert_headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
                        await client.post(
                            f"{SUPABASE_URL}/rest/v1/announcements?on_conflict=id",
                            json=[{"id": ann_id, "title": target.get("title", ""), **sb_patch}],
                            headers=upsert_headers,
                        )
                    elif resp.status_code not in (200, 204):
                        print("Supabase update announcement status:", resp.status_code, resp.text)
        except Exception as e:
            print("Supabase update announcement error:", e)

    return target

@app.put("/api/announcements/{ann_id}/relay")
async def relay_announcement(ann_id: str, body: Dict[str, Any]):
    db = get_local_db()
    anns = db.setdefault("announcements", [])
    target = next((a for a in anns if str(a.get("id")) == str(ann_id)), None)
    if target is None:
        target = {
            "id": ann_id,
            "title": body.get("title") or "Community Announcement",
            "barangay": _norm_brgy(body.get("barangay") or "Barangay Manguring"),
            "status": "pending",
        }
        anns.insert(0, target)
    relayed_by = body.get("relayedBy") or "Health Worker"
    relayed_at = body.get("relayedAt") or ""
    relay_note = body.get("relayNote") or ""
    barangay = _norm_brgy(body.get("barangay") or target.get("barangay"))
    if barangay.lower() == "all barangays":
        barangay = "Barangay Manguring"

    relayed_map = dict(target.get("relayedBarangays") or {})
    relayed_map[barangay] = {
        "relayedBy": relayed_by,
        "relayedAt": relayed_at,
        "relayNote": relay_note,
    }
    target["relayedBarangays"] = relayed_map
    if (target.get("barangay") or "").lower() != "all barangays":
        target["status"] = "relayed"
    target["relayedBy"] = relayed_by
    target["relayedAt"] = relayed_at
    target["relayNote"] = relay_note
    target["statusText"] = f"Relayed to Parents/Guardians by {relayed_by}"
    save_local_db(db)

    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/announcements?id=eq.{ann_id}"
            relay_patch = {
                "status": target.get("status", "relayed"),
                "relayed_by": relayed_by,
                "relayed_at": relayed_at,
                "relay_note": relay_note,
                "relayed_barangays": relayed_map,
            }
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.patch(
                    url,
                    json=relay_patch,
                    headers=get_supabase_headers(),
                )
                if resp.status_code == 200 and isinstance(resp.json(), list) and len(resp.json()) == 0:
                    upsert_headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
                    await client.post(
                        f"{SUPABASE_URL}/rest/v1/announcements?on_conflict=id",
                        json=[{
                            "id": ann_id,
                            "title": target.get("title") or "Community Announcement",
                            "barangay": target.get("barangay") or barangay,
                            **relay_patch,
                        }],
                        headers=upsert_headers,
                    )
        except Exception as e:
            print("Supabase relay announcement error:", e)

    return target

@app.delete("/api/announcements/{ann_id}")
async def delete_announcement(ann_id: str):
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/announcements?id=eq.{ann_id}"
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.delete(url, headers=get_supabase_headers())
        except Exception as e:
            print("Supabase delete announcement error:", e)

    db = get_local_db()
    db["announcements"] = [a for a in db.get("announcements", []) if str(a.get("id")) != str(ann_id)]
    _mark_deleted(db, "announcements", ann_id)
    save_local_db(db)
    return {"success": True, "deleted": ann_id}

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
    _unmark_deleted(db, "users", user_id, saved.get("email"))
    save_local_db(db)
    await _sync_user_to_supabase(saved)
    return public_user(saved)

@app.put("/api/users/{user_id}")
async def update_user(user_id: str, user: Dict[str, Any]):
    db = get_local_db()
    merged_users = await _fetch_merged_users()
    actor_id = user.pop("actorUserId", None)
    user.pop("isSuperAdmin", None)  # never allow elevation via API

    req_email = (user.get("email") or "").strip().lower()
    existing_user = next(
        (
            u for u in merged_users
            if str(u.get("id")) == str(user_id)
            or (req_email and (u.get("email") or "").strip().lower() == req_email)
        ),
        None,
    )
    target_role = str(user.get("role") or (existing_user or {}).get("role") or "chw").strip().lower()

    if existing_user is None:
        if target_role == "mho" and not _is_super_admin(merged_users, actor_id):
            raise HTTPException(status_code=403, detail="Only the Super Admin can manage Administrator accounts.")
        secure_user(user)
        updated_user = {**user, "id": user_id}
        if not updated_user.get("passwordHash"):
            updated_user.update(hash_password("Temp1234!"))
    else:
        if existing_user.get("isSuperAdmin") and user.get("status") == "Inactive":
            raise HTTPException(status_code=403, detail="The Super Admin account cannot be deactivated.")
        if (existing_user.get("role") == "mho" or target_role == "mho") and not _is_super_admin(merged_users, actor_id):
            raise HTTPException(status_code=403, detail="Only the Super Admin can manage Administrator accounts.")
        secure_user(user)
        updated_user = {**existing_user, **user, "id": existing_user["id"]}

    local_users = db.setdefault("users", [])
    local_idx = next(
        (
            i for i, u in enumerate(local_users)
            if str(u.get("id")) == str(updated_user["id"])
            or (req_email and (u.get("email") or "").strip().lower() == req_email)
        ),
        None,
    )
    if local_idx is not None:
        local_users[local_idx] = updated_user
    else:
        local_users.append(updated_user)
    _unmark_deleted(db, "users", user_id, updated_user.get("id"), updated_user.get("email"))
    save_local_db(db)
    await _sync_user_to_supabase(updated_user)
    return public_user(updated_user)

@app.delete("/api/users/{user_id}")
async def delete_user(user_id: str, actor_user_id: Optional[str] = None, email: Optional[str] = None):
    merged_users = await _fetch_merged_users()
    norm_email = (email or "").strip().lower()
    existing_user = next(
        (
            u for u in merged_users
            if str(u.get("id")) == str(user_id)
            or (norm_email and (u.get("email") or "").strip().lower() == norm_email)
        ),
        None,
    )

    target_email = ((existing_user or {}).get("email") or norm_email).strip().lower()
    if existing_user is not None:
        if existing_user.get("isSuperAdmin") or str(existing_user.get("id")) == "usr-admin" or target_email == "mho@nutrilearn.ph":
            raise HTTPException(status_code=403, detail="The Super Admin account cannot be removed.")
        if actor_user_id and str(actor_user_id) == str(existing_user.get("id")):
            raise HTTPException(status_code=403, detail="You cannot remove your own currently signed-in account.")
        if existing_user.get("role") == "mho" and not _is_super_admin(merged_users, actor_user_id):
            raise HTTPException(status_code=403, detail="Only the Super Admin can remove Administrator accounts.")
    elif str(user_id) == "usr-admin" or target_email == "mho@nutrilearn.ph":
        raise HTTPException(status_code=403, detail="The Super Admin account cannot be removed.")

    db = get_local_db()
    local_users = db.get("users", [])
    resolved_id = str((existing_user or {}).get("id") or user_id)
    target_name = str((existing_user or {}).get("name") or "").strip().lower()
    is_parent_delete = (existing_user or {}).get("role") == "parent"
    db["users"] = [
        u for u in local_users
        if str(u.get("id")) not in (str(user_id), resolved_id)
        and not (target_email and (u.get("email") or "").strip().lower() == target_email)
    ]
    _mark_deleted(db, "users", user_id, resolved_id, target_email)

    removed_child_ids: List[str] = []
    removed_group_ids: List[str] = []
    if is_parent_delete:
        id_set = {str(user_id), resolved_id}
        kept_children = []
        for ch in db.get("children", []):
            ch_puid = str(ch.get("parentUserId") or ch.get("parent_user_id") or "").strip()
            ch_pname = str(ch.get("parentName") or ch.get("parent_name") or "").strip().lower()
            matches = (ch_puid and ch_puid in id_set) or (not ch_puid and target_name and ch_pname == target_name)
            if matches and ch.get("id"):
                removed_child_ids.append(str(ch["id"]))
                _mark_deleted(db, "children", str(ch["id"]))
            else:
                kept_children.append(ch)
        db["children"] = kept_children

        kept_groups = []
        for g in db.get("groups", []):
            g_pname = str(g.get("parentName") or "").strip().lower()
            g_cid = str(g.get("childId") or "")
            if (g_cid and g_cid in removed_child_ids) or (target_name and g_pname == target_name):
                if g.get("id"):
                    removed_group_ids.append(str(g["id"]))
            else:
                kept_groups.append(g)
        db["groups"] = kept_groups

    db.setdefault("audit_logs", []).insert(0, {
        "id": f"aud-{secrets.token_hex(4)}",
        "actor": actor_user_id or "Administrator",
        "action": "Removed User Account",
        "category": "User Management",
        "details": f"Removed {(existing_user or {}).get('name') or user_id} ({target_email or user_id})",
        "createdAt": "",
    })
    save_local_db(db)

    if is_supabase_configured():
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                for del_id in {str(user_id), resolved_id}:
                    resp = await client.delete(
                        f"{SUPABASE_URL}/rest/v1/users?id=eq.{del_id}",
                        headers=get_supabase_headers(),
                    )
                    if resp.status_code not in (200, 204):
                        print("Supabase delete user status:", resp.status_code, resp.text)
                if target_email:
                    await client.delete(
                        f"{SUPABASE_URL}/rest/v1/users?email=eq.{target_email}",
                        headers=get_supabase_headers(),
                    )
                if is_parent_delete:
                    for del_id in {str(user_id), resolved_id}:
                        await client.delete(
                            f"{SUPABASE_URL}/rest/v1/children?parent_user_id=eq.{del_id}",
                            headers=get_supabase_headers(),
                        )
                    for rcid in removed_child_ids:
                        await client.delete(
                            f"{SUPABASE_URL}/rest/v1/children?id=eq.{rcid}",
                            headers=get_supabase_headers(),
                        )
                    for rgid in removed_group_ids:
                        await client.delete(
                            f"{SUPABASE_URL}/rest/v1/parent_groups?id=eq.{rgid}",
                            headers=get_supabase_headers(),
                        )
        except Exception as e:
            print("Supabase delete user error:", e)

    return {"success": True, "deleted": user_id}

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
    barangay_val = _norm_brgy(payload.get("barangay"))
    if barangay_val.lower() == "all barangays":
        barangay_val = "Barangay Manguring"
    password = str(payload.get("password") or "")
    zone = str(payload.get("zone") or payload.get("location") or f"Zone 1, {barangay_val}").strip()
    short_zone = zone.split(",")[0].strip() or "Zone 1"
    relationship = str(payload.get("relationship") or "Mother").strip()
    children_in = payload.get("children") or []

    if not name or not email or len(password) < 6:
        raise HTTPException(status_code=400, detail="Full name, valid email, and password (min 6 characters) are required.")

    merged_users = await _fetch_merged_users()
    if any((u.get("email") or "").lower() == email for u in merged_users):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    db = get_local_db()
    users = db.setdefault("users", [])
    location_val = f"{short_zone}, {barangay_val}"
    user_id = str(payload.get("id") or f"usr-{secrets.token_hex(6)}")
    _unmark_deleted(db, "users", user_id, email)
    new_user = {
        "id": user_id,
        "name": name,
        "email": email,
        "role": "parent",
        "displayRole": "Parent/Guardian",
        "relationship": relationship,
        "location": location_val,
        "zone": short_zone,
        "barangay": barangay_val,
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
        birth_date = str(ch.get("birthDate") or ch.get("birth_date") or "").strip()
        computed_age = compute_age_months_from_dob(birth_date)
        age_val = int(ch.get("age") or 0)
        age_unit = str(ch.get("ageUnit") or "Months")
        age_months = (
            computed_age
            if computed_age is not None
            else (age_val * 12 if age_unit.lower().startswith("year") else age_val)
        )
        parts = cname.split()
        child_rec = {
            "id": ch.get("id") or f"ch-{secrets.token_hex(5)}-{idx}",
            "name": cname,
            "first_name": parts[0] if parts else cname,
            "last_name": " ".join(parts[1:]) if len(parts) > 1 else "",
            "birthDate": birth_date,
            "birth_date": birth_date,
            "age_months": age_months,
            "ageMonths": age_months,
            "sex": ch.get("gender") or ch.get("sex") or "Male",
            "parent_user_id": user_id,
            "parentUserId": user_id,
            "parent_name": name,
            "parentName": name,
            "parent_phone": email,
            "barangay": barangay_val,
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
def _module_to_supabase_lesson(mod: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(mod.get("id") or ""),
        "title": str(mod.get("title") or "Untitled Module"),
        "description": str(mod.get("description") or ""),
        "content": JSON_WRAPPER_PREFIX + json.dumps(mod),
        "status": str(mod.get("status") or "published"),
    }

def _module_from_supabase_lesson(row: Dict[str, Any]) -> Dict[str, Any]:
    raw_content = str(row.get("content") or "")
    if raw_content.startswith(JSON_WRAPPER_PREFIX):
        try:
            parsed = json.loads(raw_content[len(JSON_WRAPPER_PREFIX):])
            if isinstance(parsed, dict):
                if row.get("status"):
                    parsed["status"] = row["status"]
                if row.get("title"):
                    parsed["title"] = row["title"]
                return parsed
        except Exception:
            pass
    return {
        "id": str(row.get("id") or ""),
        "title": str(row.get("title") or ""),
        "description": str(row.get("description") or ""),
        "status": str(row.get("status") or "published").lower(),
    }

async def _sync_module_to_supabase(mod: Dict[str, Any]) -> None:
    if not is_supabase_configured():
        return
    try:
        headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{SUPABASE_URL}/rest/v1/lessons?on_conflict=id",
                json=[_module_to_supabase_lesson(mod)],
                headers=headers,
            )
            if resp.status_code not in (200, 201):
                print("Supabase sync lesson status:", resp.status_code, resp.text)
    except Exception as e:
        print("Supabase sync lesson error:", e)

@app.get("/api/modules")
async def get_modules():
    db = get_local_db()
    local_mods = db.get("modules", [])
    if is_supabase_configured():
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(f"{SUPABASE_URL}/rest/v1/lessons?select=*", headers=get_supabase_headers())
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and len(sb_rows) > 0:
                        parsed_sb = [_module_from_supabase_lesson(r) for r in sb_rows]
                        return _merge_supabase_rows(parsed_sb, local_mods)
        except Exception as e:
            print("Supabase get lessons error:", e)
    return local_mods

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
    await _sync_module_to_supabase(saved)
    return saved

@app.put("/api/modules/{mod_id}")
async def update_module(mod_id: str, mod: Dict[str, Any]):
    db = get_local_db()
    modules = db.get("modules", [])
    existing_idx = next((i for i, m in enumerate(modules) if str(m.get("id")) == str(mod_id)), None)
    if existing_idx is None:
        saved = {**mod, "id": mod_id}
        modules.append(saved)
    else:
        modules[existing_idx] = {**modules[existing_idx], **mod, "id": modules[existing_idx]["id"]}
        saved = modules[existing_idx]
    db["modules"] = modules
    save_local_db(db)
    await _sync_module_to_supabase(saved)
    return saved

# ------------------------------------------------------------------------------
# 5b. CORRECTION REQUESTS & AUDIT LOGS (Thesis AD 3.2.3 & Data Req 2.3)
# ------------------------------------------------------------------------------
def _correction_to_supabase(item: Dict[str, Any], include_child_fk: bool = True) -> Dict[str, Any]:
    child_id = str(item.get("childId") or "").strip() or None
    payload: Dict[str, Any] = {
        "id": str(item.get("id") or ""),
        "child_id": child_id if include_child_fk else None,
        "assigned_to": str(item.get("assignedTo") or ""),
        "message": JSON_WRAPPER_PREFIX + json.dumps(item),
        "status": str(item.get("status") or "Open"),
    }
    if payload["status"] == "Resolved":
        payload["resolved_at"] = datetime.now(timezone.utc).isoformat()
    else:
        payload["resolved_at"] = None
    return payload

def _correction_from_supabase(row: Dict[str, Any]) -> Dict[str, Any]:
    raw_msg = str(row.get("message") or "")
    if raw_msg.startswith(JSON_WRAPPER_PREFIX):
        try:
            parsed = json.loads(raw_msg[len(JSON_WRAPPER_PREFIX):])
            if isinstance(parsed, dict):
                if row.get("status"):
                    parsed["status"] = row["status"]
                if row.get("id"):
                    parsed["id"] = str(row["id"])
                return parsed
        except Exception:
            pass
    return {
        "id": str(row.get("id") or ""),
        "childId": str(row.get("child_id") or ""),
        "childName": "",
        "barangay": "",
        "assignedTo": str(row.get("assigned_to") or ""),
        "message": raw_msg,
        "requestedBy": "",
        "requestedAt": str(row.get("requested_at") or ""),
        "status": str(row.get("status") or "Open"),
    }

async def _sync_correction_to_supabase(item: Dict[str, Any]) -> None:
    if not is_supabase_configured():
        return
    try:
        headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{SUPABASE_URL}/rest/v1/correction_requests?on_conflict=id",
                json=[_correction_to_supabase(item, include_child_fk=True)],
                headers=headers,
            )
            if resp.status_code in (400, 409) and str(item.get("childId") or "").strip():
                resp = await client.post(
                    f"{SUPABASE_URL}/rest/v1/correction_requests?on_conflict=id",
                    json=[_correction_to_supabase(item, include_child_fk=False)],
                    headers=headers,
                )
            if resp.status_code not in (200, 201):
                print("Supabase sync correction status:", resp.status_code, resp.text)
    except Exception as e:
        print("Supabase sync correction error:", e)

def _audit_to_supabase(item: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(item.get("id") or ""),
        "action": str(item.get("action") or "System Action"),
        "category": str(item.get("category") or "System"),
        "details": JSON_WRAPPER_PREFIX + json.dumps(item),
    }

def _audit_from_supabase(row: Dict[str, Any]) -> Dict[str, Any]:
    raw_details = str(row.get("details") or "")
    if raw_details.startswith(JSON_WRAPPER_PREFIX):
        try:
            parsed = json.loads(raw_details[len(JSON_WRAPPER_PREFIX):])
            if isinstance(parsed, dict):
                if row.get("id"):
                    parsed["id"] = str(row["id"])
                return parsed
        except Exception:
            pass
    return {
        "id": str(row.get("id") or ""),
        "actor": "",
        "action": str(row.get("action") or ""),
        "category": str(row.get("category") or ""),
        "details": raw_details,
        "createdAt": str(row.get("created_at") or ""),
    }

async def _sync_audit_to_supabase(item: Dict[str, Any]) -> None:
    if not is_supabase_configured():
        return
    try:
        headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{SUPABASE_URL}/rest/v1/audit_logs?on_conflict=id",
                json=[_audit_to_supabase(item)],
                headers=headers,
            )
            if resp.status_code not in (200, 201):
                print("Supabase sync audit status:", resp.status_code, resp.text)
    except Exception as e:
        print("Supabase sync audit error:", e)

@app.get("/api/correction-requests")
async def get_correction_requests():
    local_items = get_local_db().get("correction_requests", [])
    if is_supabase_configured():
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    f"{SUPABASE_URL}/rest/v1/correction_requests?select=*&order=requested_at.desc",
                    headers=get_supabase_headers(),
                )
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and len(sb_rows) > 0:
                        parsed_sb = [_correction_from_supabase(r) for r in sb_rows]
                        return _merge_supabase_rows(parsed_sb, local_items)
        except Exception as e:
            print("Supabase get correction requests error:", e)
    return local_items

@app.post("/api/correction-requests")
async def create_correction_request(req: Dict[str, Any]):
    db = get_local_db()
    items = db.setdefault("correction_requests", [])
    req_id = req.get("id") or f"cr-{secrets.token_hex(4)}"
    item = {**req, "id": req_id, "status": req.get("status") or "Open"}
    idx = next((i for i, x in enumerate(items) if str(x.get("id")) == str(req_id)), None)
    if idx is None:
        items.insert(0, item)
        saved = item
    else:
        items[idx] = {**items[idx], **item}
        saved = items[idx]
    save_local_db(db)
    await _sync_correction_to_supabase(saved)
    return saved

@app.put("/api/correction-requests/{req_id}")
async def update_correction_request(req_id: str, req: Dict[str, Any]):
    db = get_local_db()
    items = db.setdefault("correction_requests", [])
    idx = next((i for i, x in enumerate(items) if str(x.get("id")) == str(req_id)), None)
    if idx is None and is_supabase_configured():
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    f"{SUPABASE_URL}/rest/v1/correction_requests?id=eq.{req_id}&select=*",
                    headers=get_supabase_headers(),
                )
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and len(sb_rows) > 0:
                        existing = _correction_from_supabase(sb_rows[0])
                        items.insert(0, existing)
                        idx = 0
        except Exception as e:
            print("Supabase lookup correction request error:", e)
    if idx is None:
        raise HTTPException(status_code=404, detail="Correction request not found.")
    items[idx] = {**items[idx], **req, "id": items[idx]["id"]}
    saved = items[idx]
    save_local_db(db)
    await _sync_correction_to_supabase(saved)
    return saved

@app.get("/api/audit-logs")
async def get_audit_logs():
    local_logs = get_local_db().get("audit_logs", [])
    if is_supabase_configured():
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    f"{SUPABASE_URL}/rest/v1/audit_logs?select=*&order=created_at.desc&limit=300",
                    headers=get_supabase_headers(),
                )
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and len(sb_rows) > 0:
                        parsed_sb = [_audit_from_supabase(r) for r in sb_rows]
                        return _merge_supabase_rows(parsed_sb, local_logs)[:300]
        except Exception as e:
            print("Supabase get audit logs error:", e)
    return local_logs

@app.post("/api/audit-logs")
async def create_audit_log(entry: Dict[str, Any]):
    db = get_local_db()
    logs = db.setdefault("audit_logs", [])
    item = {**entry, "id": entry.get("id") or f"aud-{secrets.token_hex(4)}"}
    idx = next((i for i, x in enumerate(logs) if str(x.get("id")) == str(item["id"])), None)
    if idx is None:
        logs.insert(0, item)
    else:
        logs[idx] = {**logs[idx], **item}
    db["audit_logs"] = logs[:300]
    save_local_db(db)
    await _sync_audit_to_supabase(item)
    return item

# ------------------------------------------------------------------------------
# 6. PARENT GROUPS ENDPOINTS (Req #8)
# ------------------------------------------------------------------------------
def _group_to_supabase_row(grp: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(grp.get("id") or ""),
        "name": str(grp.get("parentName") or grp.get("name") or "Parent"),
        "barangay": str(grp.get("barangay") or "Barangay Manguring"),
        "venue": str(grp.get("zone") or "Zone 1"),
        "assigned_modules": grp.get("assignedModules") or [],
        "advice_notes": JSON_WRAPPER_PREFIX + json.dumps(grp),
        "case_status": str(grp.get("caseStatus") or "Active"),
        "case_closed_date": grp.get("caseClosedDate") or None,
        "case_close_note": grp.get("caseCloseNote") or None,
    }

def _group_from_supabase_row(row: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    raw_notes = str(row.get("advice_notes") or "")
    if raw_notes.startswith(JSON_WRAPPER_PREFIX):
        try:
            parsed = json.loads(raw_notes[len(JSON_WRAPPER_PREFIX):])
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            pass
    return None

async def _sync_group_to_supabase(grp: Dict[str, Any]) -> None:
    if not is_supabase_configured():
        return
    try:
        headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
        async with httpx.AsyncClient(timeout=10.0) as client:
            sb_row = _group_to_supabase_row(grp)
            resp = await client.post(
                f"{SUPABASE_URL}/rest/v1/parent_groups?on_conflict=id",
                json=[sb_row],
                headers=headers,
            )
            if resp.status_code == 400:
                for extra_k in ("case_status", "case_closed_date", "case_close_note"):
                    sb_row.pop(extra_k, None)
                resp = await client.post(
                    f"{SUPABASE_URL}/rest/v1/parent_groups?on_conflict=id",
                    json=[sb_row],
                    headers=headers,
                )
            if resp.status_code not in (200, 201):
                print("Supabase sync group status:", resp.status_code, resp.text)
    except Exception as e:
        print("Supabase sync group error:", e)

@app.get("/api/groups")
async def get_groups():
    db = get_local_db()
    deleted_children = _deleted_set(db, "children") | LEGACY_ORPHAN_CHILD_IDS
    current_users = await _fetch_merged_users()
    valid_parent_names = {
        str(u.get("name") or "").strip().lower()
        for u in current_users
        if u.get("role") == "parent" and str(u.get("name") or "").strip()
    }

    def _is_connected_group(g: Dict[str, Any]) -> bool:
        cid = str(g.get("childId") or "").strip().lower()
        if cid and cid in deleted_children:
            return False
        pname = str(g.get("parentName") or "").strip().lower()
        return bool(pname and pname in valid_parent_names)

    local_groups = [g for g in db.get("groups", []) if _is_connected_group(g)]
    if is_supabase_configured():
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(f"{SUPABASE_URL}/rest/v1/parent_groups?select=*", headers=get_supabase_headers())
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and len(sb_rows) > 0:
                        parsed_sb = [g for g in (_group_from_supabase_row(r) for r in sb_rows) if g is not None]
                        if parsed_sb:
                            return [g for g in _merge_supabase_rows(parsed_sb, local_groups) if _is_connected_group(g)]
        except Exception as e:
            print("Supabase get groups error:", e)
    return local_groups

@app.post("/api/groups")
async def save_group(grp: Dict[str, Any]):
    db = get_local_db()
    groups = db.get("groups", [])
    grp_id = grp.get("id") or f"grp-{len(groups) + 1}"
    grp["id"] = grp_id
    existing_idx = next((i for i, g in enumerate(groups) if g.get("id") == grp_id), None)
    if existing_idx is not None:
        groups[existing_idx] = {**groups[existing_idx], **grp}
        saved = groups[existing_idx]
    else:
        groups.append(grp)
        saved = grp
    db["groups"] = groups
    save_local_db(db)
    await _sync_group_to_supabase(saved)
    return saved

@app.post("/api/families/transfer")
async def transfer_family(payload: Dict[str, Any]):
    from datetime import date, datetime, timezone

    parent_name = str(payload.get("parentName") or "").strip()
    parent_user_id = str(payload.get("parentUserId") or "").strip()
    from_barangay = _norm_brgy(payload.get("fromBarangay"))
    mode = str(payload.get("mode") or "barangay").strip().lower()
    to_barangay = _norm_brgy(payload.get("toBarangay"))
    to_zone = str(payload.get("toZone") or "Zone 1").split(",")[0].strip() or "Zone 1"
    note = str(payload.get("note") or "").strip()
    deactivate_account = bool(payload.get("deactivateAccount", True))
    actor_name = str(payload.get("actorName") or "Health Worker")
    today_iso = date.today().isoformat()

    if not parent_name and not parent_user_id:
        raise HTTPException(status_code=400, detail="Parent name or user ID is required.")
    if mode not in ("barangay", "moved_out"):
        raise HTTPException(status_code=400, detail="Transfer mode must be 'barangay' or 'moved_out'.")

    db = get_local_db()
    norm_parent = parent_name.lower()

    def _matches_parent(name_val: Optional[str], brgy_val: Optional[str], uid_val: Optional[str] = None) -> bool:
        if parent_user_id and uid_val and str(uid_val) == parent_user_id:
            return True
        return bool(norm_parent and str(name_val or "").strip().lower() == norm_parent and _norm_brgy(brgy_val).lower() == from_barangay.lower())

    updated_users = []
    for u in db.get("users", []):
        if u.get("role") == "parent" and _matches_parent(u.get("name"), u.get("barangay"), u.get("id")):
            if mode == "barangay":
                u["barangay"] = to_barangay
                u["zone"] = to_zone
                u["location"] = f"{to_zone}, {to_barangay}"
            elif deactivate_account:
                u["status"] = "Inactive"
            updated_users.append(u)

    updated_children = []
    for c in db.get("children", []):
        if _matches_parent(c.get("parentName") or c.get("parent_name"), c.get("barangay"), c.get("parentUserId") or c.get("parent_user_id")):
            if mode == "barangay":
                c["barangay"] = to_barangay
                c["zone"] = f"{to_zone}, {to_barangay}"
                c["transferredFrom"] = from_barangay
                c["transferredAt"] = today_iso
                if note:
                    c["caseCloseNote"] = note
            else:
                c["caseStatus"] = "Moved Out"
                c["case_status"] = "Moved Out"
                c["caseClosedDate"] = today_iso
                c["caseCloseNote"] = note or f"Moved out of municipality from {from_barangay}"
            updated_children.append(c)

    updated_groups = 0
    for g in db.get("groups", []):
        if _matches_parent(g.get("parentName"), g.get("barangay")):
            if mode == "barangay":
                g["barangay"] = to_barangay
                g["zone"] = to_zone
                g["transferredFrom"] = from_barangay
                g["transferredAt"] = today_iso
            else:
                g["caseStatus"] = "Moved Out"
                g["caseClosedDate"] = today_iso
                g["caseCloseNote"] = note or f"Moved out of municipality from {from_barangay}"
            updated_groups += 1

    action_label = "Transferred Family Barangay" if mode == "barangay" else "Archived Moved-Out Family"
    details = (
        f"Transferred {parent_name or parent_user_id} from {from_barangay} to {to_zone}, {to_barangay}"
        if mode == "barangay"
        else f"Marked {parent_name or parent_user_id} ({from_barangay}) as Moved Out of Municipality"
    )
    db.setdefault("audit_logs", []).insert(0, {
        "id": f"aud-{secrets.token_hex(4)}",
        "actor": actor_name,
        "action": action_label,
        "category": "Case Management",
        "details": details,
        "createdAt": "",
    })
    save_local_db(db)

    for u in updated_users:
        await _sync_user_to_supabase(u)
    for g in db.get("groups", []):
        if _matches_parent(g.get("parentName"), g.get("barangay")):
            await _sync_group_to_supabase(g)
    if is_supabase_configured() and updated_children:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                for ch in updated_children:
                    patch_body = (
                        {"barangay": ch["barangay"], "zone": ch["zone"]}
                        if mode == "barangay"
                        else {
                            "case_status": "Moved Out",
                            "case_closed_date": today_iso,
                            "case_close_note": ch.get("caseCloseNote") or "",
                            "notes": ch.get("notes") or ch.get("caseCloseNote") or "",
                        }
                    )
                    resp = await client.patch(
                        f"{SUPABASE_URL}/rest/v1/children?id=eq.{ch['id']}",
                        json=patch_body,
                        headers=get_supabase_headers(),
                    )
                    if resp.status_code == 400 and mode != "barangay":
                        await client.patch(
                            f"{SUPABASE_URL}/rest/v1/children?id=eq.{ch['id']}",
                            json={"notes": ch.get("notes") or ch.get("caseCloseNote") or ""},
                            headers=get_supabase_headers(),
                        )
        except Exception as e:
            print("Supabase transfer children error:", e)

    return {
        "success": True,
        "mode": mode,
        "updatedChildren": len(updated_children),
        "updatedGroups": updated_groups,
    }

# ------------------------------------------------------------------------------
# 7. BARANGAYS ENDPOINTS (Admin Master Registry)
# ------------------------------------------------------------------------------
def _norm_brgy(name: Optional[str]) -> str:
    raw = str(name or "").strip()
    if not raw or raw.lower() == "barangay manguiring":
        return "Barangay Manguring"
    return raw

def _normalize_barangay_row(b: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(b.get("id") or f"brgy-{secrets.token_hex(4)}"),
        "name": _norm_brgy(b.get("name")),
        "municipality": str(b.get("municipality") or "Calabanga, Camarines Sur"),
        "zoneCount": max(1, min(20, int(b.get("zoneCount") or b.get("zone_count") or 7))),
        "createdAt": str(b.get("createdAt") or b.get("created_at") or "2026-08-01"),
    }

@app.get("/api/barangays")
async def get_barangays():
    db = get_local_db()
    deleted_brgys = _deleted_set(db, "barangays")
    local_list = [
        _normalize_barangay_row(b)
        for b in db.get("barangays", [{"id": "brgy-1", "name": "Barangay Manguring", "municipality": "Calabanga, Camarines Sur", "zoneCount": 7, "createdAt": "2026-08-01"}])
        if str(b.get("id") or "").lower() not in deleted_brgys
    ]
    if is_supabase_configured():
        try:
            url = f"{SUPABASE_URL}/rest/v1/barangays?select=*&order=created_at.asc"
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=get_supabase_headers())
                if resp.status_code == 200:
                    sb_rows = resp.json()
                    if isinstance(sb_rows, list) and sb_rows:
                        merged = list(local_list)
                        for row in sb_rows:
                            mapped = _normalize_barangay_row(row)
                            if mapped["id"].lower() in deleted_brgys:
                                continue
                            idx = next((i for i, x in enumerate(merged) if x["id"] == mapped["id"] or x["name"].lower() == mapped["name"].lower()), None)
                            if idx is not None:
                                merged[idx] = mapped
                            else:
                                merged.append(mapped)
                        return merged
        except Exception as e:
            print("Supabase get barangays error:", e)
    return local_list

@app.post("/api/barangays")
async def create_barangay(brgy: Dict[str, Any]):
    db = get_local_db()
    barangays = [_normalize_barangay_row(b) for b in db.get("barangays", [])]
    name = _norm_brgy(brgy.get("name"))
    if not str(brgy.get("name") or "").strip():
        raise HTTPException(status_code=400, detail="Barangay name is required")
    if any(b["name"].lower() == name.lower() for b in barangays):
        raise HTTPException(status_code=400, detail="Barangay already exists")
    new_brgy = {
        "id": str(brgy.get("id") or f"brgy-{secrets.token_hex(4)}"),
        "name": name,
        "municipality": str(brgy.get("municipality") or "Calabanga, Camarines Sur").strip() or "Calabanga, Camarines Sur",
        "zoneCount": max(1, min(20, int(brgy.get("zoneCount") or brgy.get("zone_count") or 7))),
        "createdAt": str(brgy.get("createdAt") or "2026-09-12"),
    }
    barangays.append(new_brgy)
    db["barangays"] = barangays
    _unmark_deleted(db, "barangays", new_brgy["id"])
    save_local_db(db)

    if is_supabase_configured():
        try:
            headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.post(
                    f"{SUPABASE_URL}/rest/v1/barangays?on_conflict=id",
                    json=[{
                        "id": new_brgy["id"],
                        "name": new_brgy["name"],
                        "municipality": new_brgy["municipality"],
                        "zone_count": new_brgy["zoneCount"],
                    }],
                    headers=headers,
                )
        except Exception as e:
            print("Supabase create barangay error:", e)

    return new_brgy

@app.put("/api/barangays/{brgy_id}")
async def update_barangay(brgy_id: str, brgy: Dict[str, Any]):
    db = get_local_db()
    barangays = [_normalize_barangay_row(b) for b in db.get("barangays", [])]
    raw_name = str(brgy.get("name") or "").strip()
    if not raw_name:
        raise HTTPException(status_code=400, detail="New barangay name is required")
    new_name = _norm_brgy(raw_name)
    target = next((b for b in barangays if str(b.get("id")) == str(brgy_id)), None)
    if not target:
        raise HTTPException(status_code=404, detail="Barangay not found")
    old_name = target["name"]
    if any(b["name"].lower() == new_name.lower() and b["id"] != target["id"] for b in barangays):
        raise HTTPException(status_code=400, detail="Another barangay with this name already exists")
    target["name"] = new_name
    if brgy.get("municipality"):
        target["municipality"] = str(brgy["municipality"]).strip()
    if brgy.get("zoneCount") or brgy.get("zone_count"):
        target["zoneCount"] = max(1, min(20, int(brgy.get("zoneCount") or brgy.get("zone_count"))))

    # Cascade rename across children, users, reports, announcements, and groups
    if old_name and old_name != new_name:
        for collection_key in ("children", "users", "monthly_reports", "announcements", "groups"):
            for item in db.get(collection_key, []):
                if _norm_brgy(item.get("barangay")) == old_name and (item.get("barangay") or "").lower() != "all barangays":
                    item["barangay"] = new_name

    db["barangays"] = barangays
    save_local_db(db)

    if is_supabase_configured():
        try:
            brgy_row = {
                "name": target["name"],
                "municipality": target["municipality"],
                "zone_count": target["zoneCount"],
            }
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.patch(
                    f"{SUPABASE_URL}/rest/v1/barangays?id=eq.{brgy_id}",
                    json=brgy_row,
                    headers=get_supabase_headers(),
                )
                if resp.status_code == 200 and isinstance(resp.json(), list) and len(resp.json()) == 0:
                    upsert_headers = {**get_supabase_headers(), "Prefer": "resolution=merge-duplicates,return=representation"}
                    await client.post(
                        f"{SUPABASE_URL}/rest/v1/barangays?on_conflict=id",
                        json=[{"id": target["id"], **brgy_row}],
                        headers=upsert_headers,
                    )
        except Exception as e:
            print("Supabase update barangay error:", e)

    return target

@app.delete("/api/barangays/{brgy_id}")
async def delete_barangay(brgy_id: str):
    db = get_local_db()
    barangays = [_normalize_barangay_row(b) for b in db.get("barangays", [])]
    target = next((b for b in barangays if str(b.get("id")) == str(brgy_id)), None)
    if target and (target["id"] == "brgy-1" or target["name"].lower() == "barangay manguring"):
        raise HTTPException(status_code=403, detail="Primary pilot barangay (Barangay Manguring) cannot be removed.")
    db["barangays"] = [b for b in barangays if str(b.get("id")) != str(brgy_id)]
    _mark_deleted(db, "barangays", brgy_id)
    save_local_db(db)

    if is_supabase_configured():
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.delete(f"{SUPABASE_URL}/rest/v1/barangays?id=eq.{brgy_id}", headers=get_supabase_headers())
        except Exception as e:
            print("Supabase delete barangay error:", e)

    return {"success": True}


# ==============================================================================
# STATIC FILES & NEXT.JS STATIC EXPORT ROUTING (Render Unified Deploy)
# ==============================================================================

NEXT_OUT_DIR = BASE_DIR / "frontend" / "out"
NO_CACHE_HEADERS = {
    "Cache-Control": "no-cache, no-store, must-revalidate",
    "Pragma": "no-cache",
    "Expires": "0",
}

@app.get("/manifest.json")
async def manifest():
    next_manifest = NEXT_OUT_DIR / "manifest.json"
    if next_manifest.is_file():
        return FileResponse(next_manifest, media_type="application/json")
    raise HTTPException(status_code=404)

@app.get("/sw.js")
async def service_worker():
    next_sw = NEXT_OUT_DIR / "sw.js"
    if next_sw.is_file():
        return FileResponse(next_sw, media_type="application/javascript", headers=NO_CACHE_HEADERS)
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
            if found.suffix.lower() == ".html":
                return FileResponse(found, headers=NO_CACHE_HEADERS)
            return FileResponse(found)
        index_html = NEXT_OUT_DIR / "index.html"
        if index_html.is_file():
            return FileResponse(index_html, headers=NO_CACHE_HEADERS)

    return Response(
        "NutriLearn is rebuilding. Please refresh in a few seconds.",
        status_code=503,
        media_type="text/plain",
        headers=NO_CACHE_HEADERS,
    )

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8085))
    print(f"🚀 Starting NutriLearn FastAPI Backend on port {port}...")
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
