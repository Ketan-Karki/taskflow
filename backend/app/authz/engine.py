"""Policy decision point.

    authorize(user, Action.TASK_DELETE, task)   # raises if denied
    engine.evaluate(user, action, resource)     # returns a Decision
    engine.scope(user, Action.PROJECT_VIEW, Project)  # SQL WHERE clause for list queries

Services call these; nothing else in the codebase decides who may do what.
"""

import logging
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import ColumnElement, and_, not_, or_

from app.authz.actions import Action
from app.authz.conditions import REGISTRY, Condition
from app.core.exceptions import AppError
from app.models import User

logger = logging.getLogger("app.authz")

Rule = str | dict[str, Any]


class PolicyConfigError(ValueError):
    """The policy file is malformed. Raised at startup, never per request."""


@dataclass(frozen=True)
class DenyResponse:
    status: int = 403
    code: str = "FORBIDDEN"
    message: str | None = None


@dataclass(frozen=True)
class Policy:
    action: str
    rule: Rule
    description: str = ""
    deny: DenyResponse = DenyResponse()


@dataclass(frozen=True)
class Decision:
    allowed: bool
    action: str
    # The leaf condition that failed, when one can be singled out.
    failed: Condition | None = None
    policy: Policy | None = None


class AuthorizationError(AppError):
    def __init__(self, decision: Decision) -> None:
        policy = decision.policy
        deny = policy.deny if policy else DenyResponse()
        message = (
            deny.message
            or (decision.failed.message if decision.failed else None)
            or "You are not allowed to perform this action"
        )
        details = None
        if deny.status != 404:  # Don't explain why a hidden resource is hidden.
            details = {
                "action": decision.action,
                "reason": decision.failed.name if decision.failed else None,
            }
        super().__init__(message, code=deny.code, status_code=deny.status, details=details)
        self.decision = decision


class PolicyEngine:
    def __init__(self, policies: dict[str, Policy]) -> None:
        self.policies = policies

    # --- Loading ---------------------------------------------------------------------

    @classmethod
    def from_file(cls, path: Path) -> "PolicyEngine":
        with open(path, encoding="utf-8") as fh:
            return cls.from_dict(yaml.safe_load(fh))

    @classmethod
    def from_dict(cls, document: dict[str, Any], *, require_all_actions: bool = True):
        if not isinstance(document, dict) or not isinstance(document.get("policies"), dict):
            raise PolicyConfigError("Policy document must contain a 'policies' mapping")

        known_actions = {a.value for a in Action}
        policies: dict[str, Policy] = {}
        for action, spec in document["policies"].items():
            if action not in known_actions:
                raise PolicyConfigError(f"Unknown action {action!r}")
            if not isinstance(spec, dict) or "rule" not in spec:
                raise PolicyConfigError(f"Policy {action!r} must define a 'rule'")
            cls._validate_rule(spec["rule"], action)
            deny_spec = spec.get("deny") or {}
            unknown = set(deny_spec) - {"status", "code", "message"}
            if unknown:
                raise PolicyConfigError(f"Policy {action!r} has unknown deny keys {unknown}")
            policies[action] = Policy(
                action=action,
                rule=spec["rule"],
                description=spec.get("description", ""),
                deny=DenyResponse(**deny_spec),
            )

        missing = known_actions - policies.keys()
        if require_all_actions and missing:
            raise PolicyConfigError(f"No policy defined for: {', '.join(sorted(missing))}")
        return cls(policies)

    @classmethod
    def _validate_rule(cls, rule: Rule, action: str) -> None:
        if isinstance(rule, str):
            if rule not in REGISTRY:
                raise PolicyConfigError(f"Policy {action!r} uses unknown condition {rule!r}")
            return
        if not isinstance(rule, dict) or len(rule) != 1:
            raise PolicyConfigError(f"Policy {action!r}: each rule node needs exactly one key")
        ((op, operand),) = rule.items()
        if op in ("all", "any"):
            if not isinstance(operand, list) or not operand:
                raise PolicyConfigError(f"Policy {action!r}: '{op}' needs a non-empty list")
            for child in operand:
                cls._validate_rule(child, action)
        elif op == "not":
            cls._validate_rule(operand, action)
        else:
            raise PolicyConfigError(f"Policy {action!r}: unknown operator {op!r}")

    # --- Evaluation ------------------------------------------------------------------

    def evaluate(self, subject: User, action: Action | str, resource: Any = None) -> Decision:
        action = str(action)
        policy = self.policies.get(action)
        if policy is None:
            logger.error("No policy for action %s; denying", action)
            return Decision(allowed=False, action=action)
        allowed, failed = self._eval(policy.rule, subject, resource)
        decision = Decision(allowed=allowed, action=action, failed=failed, policy=policy)
        if not allowed:
            logger.info(
                "Denied %s for user %s (%s)",
                action,
                getattr(subject, "id", None),
                failed.name if failed else "rule",
            )
        return decision

    def authorize(self, subject: User, action: Action | str, resource: Any = None) -> None:
        decision = self.evaluate(subject, action, resource)
        if not decision.allowed:
            raise AuthorizationError(decision)

    def _eval(self, rule: Rule, subject: User, resource: Any) -> tuple[bool, Condition | None]:
        if isinstance(rule, str):
            cond = REGISTRY[rule]
            return (True, None) if cond.check(subject, resource) else (False, cond)
        ((op, operand),) = rule.items()
        if op == "all":
            for child in operand:
                ok, failed = self._eval(child, subject, resource)
                if not ok:
                    return False, failed
            return True, None
        if op == "any":
            results = [self._eval(child, subject, resource) for child in operand]
            if any(ok for ok, _ in results):
                return True, None
            return False, None
        ok, _ = self._eval(operand, subject, resource)  # "not"
        return (not ok), None

    # --- Query scoping ---------------------------------------------------------------

    def scope(self, subject: User, action: Action | str, model: type) -> ColumnElement[bool]:
        """Compile the action's rule to a SQL predicate over `model`."""
        policy = self.policies.get(str(action))
        if policy is None:
            raise PolicyConfigError(f"No policy for {action}")
        return self._to_sql(policy.rule, subject, model, str(action))

    def _to_sql(self, rule: Rule, subject: User, model: type, action: str):
        if isinstance(rule, str):
            builder = REGISTRY[rule].sql.get(model)
            if builder is None:
                raise PolicyConfigError(
                    f"Condition {rule!r} in {action!r} has no SQL form for {model.__name__}; "
                    "it cannot be used in a policy that scopes list queries"
                )
            return builder(subject)
        ((op, operand),) = rule.items()
        if op == "all":
            return and_(*(self._to_sql(c, subject, model, action) for c in operand))
        if op == "any":
            return or_(*(self._to_sql(c, subject, model, action) for c in operand))
        return not_(self._to_sql(operand, subject, model, action))


@lru_cache
def get_policy_engine() -> PolicyEngine:
    from app.core.config import get_settings

    path = get_settings().policy_file
    engine = PolicyEngine.from_file(path)
    logger.info("Loaded %d policies from %s", len(engine.policies), path)
    return engine


def authorize(subject: User, action: Action | str, resource: Any = None) -> None:
    get_policy_engine().authorize(subject, action, resource)


def scope(subject: User, action: Action | str, model: type) -> ColumnElement[bool]:
    return get_policy_engine().scope(subject, action, model)
