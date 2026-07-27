from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Literal

DiagnosticLevel = Literal['ok', 'warning', 'error']


@dataclass
class Diagnostic:
    code: str
    level: DiagnosticLevel
    message: str

    def to_dict(self) -> dict[str, str]:
        return asdict(self)


@dataclass
class Device:
    id: str
    name: str
    module: str
    connection: str
    status: str = 'unknown'
    is_default: bool = False
    address: str = ''
    manual: bool = False
    diagnostics: list[Diagnostic] = field(default_factory=list)
    meta: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        d = {
            'id': self.id,
            'name': self.name,
            'connection': self.connection,
            'status': self.status,
            'is_default': self.is_default,
            'diagnostics': [x.to_dict() for x in self.diagnostics],
        }
        if self.address:
            d['address'] = self.address
        if self.manual:
            d['manual'] = True
        if self.meta:
            d.update(self.meta)
        return d
