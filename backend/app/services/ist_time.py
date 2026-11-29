from datetime import datetime, timedelta, timezone
IST_TZ = timezone(timedelta(hours=5, minutes=30))
def parse_ist_datetime(value: str) -> datetime:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Scheduled time in IST is required")
    normalized = cleaned.replace("Z", "+00:00")
    parsed = datetime.fromisoformat(normalized)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=IST_TZ)
    return parsed.astimezone(timezone.utc)
def format_ist_datetime(dt_or_iso: datetime | str | None) -> str:
    if not dt_or_iso:
        return ""
    if isinstance(dt_or_iso, str):
        parsed = datetime.fromisoformat(dt_or_iso.replace("Z", "+00:00"))
    else:
        parsed = dt_or_iso
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    ist_dt = parsed.astimezone(IST_TZ)
    return f"{ist_dt.strftime('%d %b %Y, %I:%M %p')} IST"
