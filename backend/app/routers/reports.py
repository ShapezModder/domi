from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from app.core.config import Settings, get_settings
from app.core.database import BaseStore, get_store
from app.services.report_signing import verify_report_signature
router = APIRouter(prefix="/api/reports", tags=["reports"])
@router.get("/verify/{verification_code}")
async def verify_public_report(
    verification_code: str,
    store: BaseStore = Depends(get_store),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    cleaned_code = verification_code.strip().upper()
    if not cleaned_code or len(cleaned_code) > 40:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid verification code")
    record = store.get_verified_report_by_code(cleaned_code)
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verified report not found")
    is_authentic = verify_report_signature(settings.signing_key(), record)
    interview_id = record.get("interview_id")
    turns = store.list_turns(interview_id) if interview_id else []
    return {
        "verified": is_authentic,
        "verification_code": record["verification_code"],
        "candidate_name": record.get("candidate_name") or "Candidate",
        "role": record["role"],
        "difficulty": record["difficulty"],
        "questions_answered": record["questions_answered"],
        "overall_score": float(record["overall_score"]),
        "issued_at": record["issued_at"],
        "signature": record["signature"],
        "report": record["report_json"],
        "turns": turns,
    }
