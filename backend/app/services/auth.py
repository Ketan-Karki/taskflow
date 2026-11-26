import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from app.core import security
from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, ConflictError
from app.models import RefreshToken, User
from app.repositories.users import RefreshTokenRepository, UserRepository

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class IssuedTokens:
    user: User
    access_token: str
    expires_in: int
    refresh_token: str
    refresh_expires_at: datetime


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)
        self.tokens = RefreshTokenRepository(db)

    def register(self, email: str, full_name: str, password: str) -> IssuedTokens:
        if self.users.get_by_email(email):
            raise ConflictError("An account with this email already exists", code="EMAIL_TAKEN")
        user = self.users.add(
            User(email=email, full_name=full_name, password_hash=security.hash_password(password))
        )
        issued = self._issue(user, family_id=str(uuid.uuid4()))
        self.db.commit()
        logger.info("User registered", extra={"extra_fields": {"user_id": user.id}})
        return issued

    def login(self, email: str, password: str) -> IssuedTokens:
        user = self.users.get_by_email(email)
        if not security.verify_password(password, user.password_hash if user else None):
            raise AuthenticationError("Invalid email or password", code="INVALID_CREDENTIALS")
        issued = self._issue(user, family_id=str(uuid.uuid4()))
        self.db.commit()
        return issued

    def refresh(self, raw_token: str | None) -> IssuedTokens:
        stored = self._lookup(raw_token)
        if stored.revoked_at is not None:
            # A revoked token being replayed means it leaked: kill the whole session family.
            logger.warning(
                "Refresh token reuse detected",
                extra={"extra_fields": {"user_id": stored.user_id, "family": stored.family_id}},
            )
            self.tokens.revoke_family(stored.family_id)
            self.db.commit()
            raise AuthenticationError("Session is no longer valid", code="REFRESH_TOKEN_REUSED")
        if stored.expires_at <= datetime.now(UTC):
            raise AuthenticationError("Session has expired", code="REFRESH_TOKEN_EXPIRED")

        stored.revoked_at = datetime.now(UTC)
        user = self.users.get(stored.user_id)
        if user is None:
            raise AuthenticationError("Session is no longer valid", code="REFRESH_TOKEN_INVALID")
        issued = self._issue(user, family_id=stored.family_id)
        self.db.commit()
        return issued

    def logout(self, raw_token: str | None) -> None:
        """Revoke the session family. Logging out without a valid token is not an error."""
        if not raw_token:
            return
        stored = self.tokens.get_by_hash(security.hash_refresh_token(raw_token))
        if stored:
            self.tokens.revoke_family(stored.family_id)
            self.db.commit()

    def _lookup(self, raw_token: str | None) -> RefreshToken:
        if not raw_token:
            raise AuthenticationError("Refresh token is missing", code="REFRESH_TOKEN_MISSING")
        stored = self.tokens.get_by_hash(security.hash_refresh_token(raw_token))
        if stored is None:
            raise AuthenticationError("Session is no longer valid", code="REFRESH_TOKEN_INVALID")
        return stored

    def _issue(self, user: User, family_id: str) -> IssuedTokens:
        settings = get_settings()
        access_token, expires_in = security.create_access_token(user.id)
        raw_refresh = security.new_refresh_token()
        expires_at = datetime.now(UTC) + timedelta(days=settings.refresh_token_ttl_days)
        self.tokens.add(
            RefreshToken(
                user_id=user.id,
                token_hash=security.hash_refresh_token(raw_refresh),
                family_id=family_id,
                expires_at=expires_at,
            )
        )
        return IssuedTokens(user, access_token, expires_in, raw_refresh, expires_at)
