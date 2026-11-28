from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict
class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")
    app_name: str = "domi API"
    port: int = 8000
    allowed_origins: str = "http://localhost:3000"
    groq_api_key: str = ""
    groq_primary_model: str = "openai/gpt-oss-120b"
    groq_fallback_model: str = "openai/gpt-oss-20b"
    groq_secondary_fallback_model: str = "qwen/qwen3.8-27b"
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    firebase_service_account_json: str = ""
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]
@lru_cache
def get_settings() -> Settings:
    return Settings()
