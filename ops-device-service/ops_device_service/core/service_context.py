from __future__ import annotations

import time
from typing import TYPE_CHECKING

from ops_device_service.core.config import load_config
from ops_device_service.core.module_base import ApiRouter, HardwareModule
from ops_device_service.core.status import (
    build_health_payload,
    build_service_diagnostics,
    build_status_payload,
)


def module_phases(modules: dict) -> dict[str, str]:
    return {name: getattr(module, 'phase', 'active') for name, module in modules.items()}

if TYPE_CHECKING:
    pass


class ServiceContext:
    """Shared runtime context passed to every hardware module."""

    def __init__(self) -> None:
        self.started_at = time.monotonic()
        self.modules: dict[str, HardwareModule] = {}
        self.router = ApiRouter()
        self._register_core_routes()

    def register_module(self, module: HardwareModule) -> None:
        module.on_startup()
        module.register_routes(self.router)
        self.modules[module.name] = module

    def shutdown(self) -> None:
        for module in self.modules.values():
            module.on_shutdown()

    def uptime_sec(self) -> int:
        return int(time.monotonic() - self.started_at)

    def _register_core_routes(self) -> None:
        self.router.add('GET', '/api/v1/health', self._handle_health)
        self.router.add('GET', '/api/v1/status', self._handle_status)
        self.router.add('GET', '/api/v1/modules', self._handle_modules)

    def _handle_health(self, _body: dict, _params: dict) -> tuple[int, dict]:
        return 200, build_health_payload(
            uptime_sec=self.uptime_sec(),
            modules=sorted(self.modules.keys()),
            module_phases=module_phases(self.modules),
        )

    def _handle_modules(self, _body: dict, _params: dict) -> tuple[int, dict]:
        items = []
        for name, module in sorted(self.modules.items()):
            items.append({
                'name': name,
                'phase': getattr(module, 'phase', 'active'),
                'label': getattr(module, 'label', name),
            })
        return 200, {'ok': True, 'modules': items}

    def _handle_status(self, _body: dict, _params: dict) -> tuple[int, dict]:
        config = load_config()
        diagnostics = build_service_diagnostics(sorted(self.modules.keys()))
        devices_summary: dict = {}

        for module in self.modules.values():
            diagnostics.extend(module.contribute_diagnostics())
            devices_summary.update(module.contribute_devices_summary())

        return 200, build_status_payload(
            diagnostics=diagnostics,
            default_printer_id=config.get('default_printer_id', ''),
            devices_summary=devices_summary,
        )


def create_context(module_classes: list[type[HardwareModule]]) -> ServiceContext:
    ctx = ServiceContext()
    for cls in module_classes:
        ctx.register_module(cls(ctx))
    return ctx
