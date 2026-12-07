from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET = "dev-only-change-me-dev-only-change-me"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="EOS_", extra="ignore")

    env: str = "development"  # development | test | production
    database_url: str = "postgresql+psycopg://eos:eos_dev_only@localhost:5432/eos"

    @field_validator("database_url")
    @classmethod
    def _normalize_db_url(cls, v: str) -> str:
        # Managed hosts (Render, Heroku) hand out postgres:// or postgresql://;
        # this app uses the psycopg 3 driver.
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v
    secret_key: str = DEV_SECRET  # derives the key that encrypts MFA secrets at rest
    cookie_secure: bool = False  # must be True in production (HTTPS only)
    cors_origins: str = "http://localhost:3000"
    session_ttl_minutes: int = 480
    timezone: str = "Asia/Colombo"
    upload_dir: str = "./storage"
    max_upload_mb: int = 20
    allow_registration: bool = True
    live_rates: bool = True  # fetch reference FX and gold prices from public sources
    register_limit_per_hour: int = 5  # per IP; raise only for automated tests
    # Optional integrations. Nothing is simulated when these are unset.
    anthropic_api_key: str | None = None
    anthropic_model: str = "claude-sonnet-5-5"
    news_feeds: str = ""  # comma-separated RSS/Atom URLs of sources you are licensed to use

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_prod(self) -> bool:
        return self.env == "production"

    def validate_for_runtime(self) -> None:
        if self.is_prod:
            if self.secret_key == DEV_SECRET or len(self.secret_key) < 32:
                raise RuntimeError("EOS_SECRET_KEY must be set to a random value of 32+ characters in production")
            if not self.cookie_secure:
                raise RuntimeError("EOS_COOKIE_SECURE must be true in production")


@lru_cache
def get_settings() -> Settings:
    return Settings()
