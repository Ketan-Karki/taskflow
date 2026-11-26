from typing import Any, Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class PageMeta(BaseModel):
    page: int
    size: int
    total: int
    pages: int


class Envelope(BaseModel, Generic[T]):
    """Every successful response is wrapped as {"data": ...}."""

    data: T


class PageEnvelope(BaseModel, Generic[T]):
    """Paginated responses add a meta block: {"data": [...], "meta": {...}}."""

    data: list[T]
    meta: PageMeta


class ErrorBody(BaseModel):
    code: str = Field(examples=["NOT_FOUND"])
    message: str
    details: Any = None


class ErrorEnvelope(BaseModel):
    error: ErrorBody


class PageParams(BaseModel):
    page: int = Field(1, ge=1)
    size: int = Field(20, ge=1, le=100)

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.size


def page_meta(params: PageParams, total: int) -> PageMeta:
    pages = (total + params.size - 1) // params.size if total else 0
    return PageMeta(page=params.page, size=params.size, total=total, pages=pages)
