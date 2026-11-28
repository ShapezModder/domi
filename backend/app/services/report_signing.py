import hashlib
import hmac
import secrets
def generate_verification_code() -> str:
    return f"DOMI-{secrets.token_hex(6).upper()}"
def canonical_report_message(
    verification_code: str,
    interview_id: str,
    candidate_name: str,
    role: str,
    overall_score: float,
    issued_at: str,
) -> str:
    return f"{verification_code}|{interview_id}|{candidate_name.strip()}|{role.strip()}|{float(overall_score):.2f}|{issued_at}"
def sign_report(
    secret: bytes,
    verification_code: str,
    interview_id: str,
    candidate_name: str,
    role: str,
    overall_score: float,
    issued_at: str,
) -> str:
    msg = canonical_report_message(
        verification_code=verification_code,
        interview_id=interview_id,
        candidate_name=candidate_name,
        role=role,
        overall_score=overall_score,
        issued_at=issued_at,
    )
    return hmac.new(secret, msg.encode("utf-8"), hashlib.sha256).hexdigest()
def verify_report_signature(secret: bytes, record: dict) -> bool:
    expected = sign_report(
        secret=secret,
        verification_code=str(record.get("verification_code", "")),
        interview_id=str(record.get("interview_id", "")),
        candidate_name=str(record.get("candidate_name", "")),
        role=str(record.get("role", "")),
        overall_score=float(record.get("overall_score", 0.0)),
        issued_at=str(record.get("issued_at", "")),
    )
    actual = str(record.get("signature", ""))
    return bool(actual) and hmac.compare_digest(expected, actual)
