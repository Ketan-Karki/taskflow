from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models import User
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse
from app.schemas.common import Envelope, ErrorEnvelope
from app.schemas.user import UserRead
from app.services.auth import AuthService, IssuedTokens

router = APIRouter(prefix="/auth", tags=["auth"])

REFRESH_COOKIE_PATH = "/api/v1/auth"
_errors = {401: {"model": ErrorEnvelope}, 422: {"model": ErrorEnvelope}}


def _token_response(response: Response, issued: IssuedTokens) -> Envelope[TokenResponse]:
    settings = get_settings()
    # The refresh token never reaches JavaScript: httpOnly cookie, scoped to /auth routes.
    response.set_cookie(
        key=settings.refresh_cookie_name,
        value=issued.refresh_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path=REFRESH_COOKIE_PATH,
        expires=issued.refresh_expires_at,
    )
    return Envelope(
        data=TokenResponse(
            access_token=issued.access_token,
            expires_in=issued.expires_in,
            user=UserRead.model_validate(issued.user),
        )
    )


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=Envelope[TokenResponse],
    responses={409: {"model": ErrorEnvelope}, **_errors},
)
def register(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    issued = AuthService(db).register(payload.email, payload.full_name, payload.password)
    return _token_response(response, issued)


@router.post("/login", response_model=Envelope[TokenResponse], responses=_errors)
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    issued = AuthService(db).login(payload.email, payload.password)
    return _token_response(response, issued)


@router.post("/refresh", response_model=Envelope[TokenResponse], responses=_errors)
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    """Exchange the refresh cookie for a new access token. The refresh token is rotated."""
    raw = request.cookies.get(get_settings().refresh_cookie_name)
    issued = AuthService(db).refresh(raw)
    return _token_response(response, issued)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    settings = get_settings()
    AuthService(db).logout(request.cookies.get(settings.refresh_cookie_name))
    response.delete_cookie(settings.refresh_cookie_name, path=REFRESH_COOKIE_PATH)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=Envelope[UserRead], responses=_errors)
def me(user: User = Depends(get_current_user)):
    return Envelope(data=UserRead.model_validate(user))
