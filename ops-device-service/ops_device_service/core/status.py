from __future__ import annotations

from ops_device_service.core.diagnostics import (
    SERVICE_RUNNING,
    service_not_ready_diagnostics,
)
from ops_device_service.core.models import Diagnostic
from ops_device_service.version import MIN_PWA_VERSION, SERVICE_NAME, __version__


def build_service_diagnostics(modules_loaded: list[str]) -> list[Diagnostic]:
    return [
        SERVICE_RUNNING,
        Diagnostic(
            code='MODULES_LOADED',
            level='ok',
            message=f'{len(modules_loaded)} hardware module(s) active',
        ),
    ]


def build_health_payload(
    *,
    uptime_sec: int,
    modules: list[str],
    module_phases: dict[str, str] | None = None,
) -> dict:
    import platform
    import socket

    return {
        'ok': True,
        'service': SERVICE_NAME,
        'version': __version__,
        'api_version': 'v1',
        'min_pwa_version': MIN_PWA_VERSION,
        'platform': platform.system().lower(),
        'hostname': socket.gethostname(),
        'uptime_sec': uptime_sec,
        'modules': modules,
        'module_phases': module_phases or {},
    }


def build_status_payload(
    *,
    diagnostics: list[Diagnostic],
    default_printer_id: str,
    devices_summary: dict,
) -> dict:
    return {
        'ok': True,
        'service_status': 'running',
        'diagnostics': [d.to_dict() for d in diagnostics],
        'default_printer_id': default_printer_id,
        'devices_summary': devices_summary,
    }


def service_offline_diagnostics() -> list[dict]:
    return [d.to_dict() for d in service_not_ready_diagnostics()]
