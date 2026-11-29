import base64
import hashlib
from cryptography.fernet import Fernet, InvalidToken
def _build_fernet(secret: bytes) -> Fernet:
    digest = hashlib.sha256(b"domi-groq-vault-v1:" + secret).digest()
    return Fernet(base64.urlsafe_b64encode(digest))
def encrypt_api_key(raw_key: str, secret: bytes) -> str:
    cleaned = raw_key.strip()
    return _build_fernet(secret).encrypt(cleaned.encode("utf-8")).decode("utf-8")
def decrypt_api_key(token: str, secret: bytes) -> str:
    if not token:
        return ""
    try:
        return _build_fernet(secret).decrypt(token.encode("utf-8")).decode("utf-8")
    except (InvalidToken, Exception):
        return ""
def mask_api_key(raw_key: str) -> str:
    cleaned = raw_key.strip()
    if len(cleaned) <= 12:
        return "••••••••"
    return f"{cleaned[:8]}••••••••{cleaned[-6:]}"