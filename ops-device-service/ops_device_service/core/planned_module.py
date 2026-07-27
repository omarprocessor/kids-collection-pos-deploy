from __future__ import annotations

from typing import Any

from ops_device_service.core.models import Diagnostic
from ops_device_service.core.module_base import ApiRouter, HardwareModule


class PlannedHardwareModule(HardwareModule):
    """Stub plugin for hardware that is registered but not yet implemented."""

    phase = 'planned'
    label: str = ''

    def register_routes(self, router: ApiRouter) -> None:
        router.add('GET', f'/api/v1/{self.name}', self._status)

    def contribute_diagnostics(self) -> list[Diagnostic]:
        return [
            Diagnostic(
                code=f'{self.name.upper()}_PLANNED',
                level='warning',
                message=f'{self.label or self.name} module coming soon',
            ),
        ]

    def contribute_devices_summary(self) -> dict[str, Any]:
        return {
            self.name: {
                'total': 0,
                'ready': 0,
                'offline': 0,
                'phase': self.phase,
            },
        }

    def _status(self, _body: dict, _params: dict) -> tuple[int, dict]:
        return 200, {
            'ok': True,
            'module': self.name,
            'phase': self.phase,
            'label': self.label or self.name,
            'message': 'Module registered — implementation coming in a future release',
            'devices': [],
        }
