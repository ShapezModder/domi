from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict
class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")
    app_name: str = "domi API"
    port: int = 8000
    allowed_origins: str = "http://localhost:3000,https://realdomi.cv,https://www.realdomi.cv"
    allowed_origin_regex: str = r"^https://[a-zA-Z0-9-]+\.vercel\.app$"
    groq_api_key: str = ""
    groq_tts_api_key: str = ""
    groq_tts_model: str = "canopylabs/orpheus-v1-english"
    groq_tts_voice: str = "diana"
    groq_primary_model: str = "openai/gpt-oss-120b"
    groq_fallback_model: str = "openai/gpt-oss-20b"
    groq_secondary_fallback_model: str = "qwen/qwen3.8-27b"
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    firebase_service_account_json: str = ""
    report_signing_secret: str = ""
    openface_bin: str = ""
    def cors_origins(self) -> list[str]:
        return [origin.strip().rstrip("/") for origin in self.allowed_origins.split(",") if origin.strip()]
    def cors_origin_regex(self) -> str | None:
        cleaned = self.allowed_origin_regex.strip()
        return cleaned or None
    def signing_key(self) -> bytes:
        raw = self.report_signing_secret or self.supabase_service_role_key or "domi-dev-signing-key"
        return raw.encode("utf-8")
@lru_cache
def get_settings() -> Settings:
    return Settings()
