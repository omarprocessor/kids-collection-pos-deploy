from __future__ import annotations

from ops_device_service.core.models import Diagnostic

SERVICE_RUNNING = Diagnostic(
    code='SERVICE_RUNNING',
    level='ok',
    message='OPS Device Service running',
)

SERVICE_NOT_RUNNING = Diagnostic(
    code='SERVICE_NOT_RUNNING',
    level='error',
    message='OPS Device Service not running',
)

READY_TO_PRINT = Diagnostic(
    code='READY_TO_PRINT',
    level='ok',
    message='Ready to print',
)

NO_DEFAULT_PRINTER = Diagnostic(
    code='NO_DEFAULT_PRINTER',
    level='warning',
    message='No default printer selected',
)

DRIVER_OK = Diagnostic(
    code='DRIVER_OK',
    level='ok',
    message='Driver installed',
)

DRIVER_MISSING = Diagnostic(
    code='DRIVER_MISSING',
    level='error',
    message='Driver missing',
)

DEFAULT_PRINTER_READY = Diagnostic(
    code='DEFAULT_PRINTER_READY',
    level='ok',
    message='Printer connected',
)

USB_DISCONNECTED = Diagnostic(
    code='USB_DISCONNECTED',
    level='error',
    message='USB printer disconnected',
)

BT_NOT_PAIRED = Diagnostic(
    code='BT_NOT_PAIRED',
    level='error',
    message='Bluetooth printer not paired',
)

BT_OFFLINE = Diagnostic(
    code='BT_OFFLINE',
    level='error',
    message='Bluetooth printer offline',
)

NETWORK_UNREACHABLE = Diagnostic(
    code='NETWORK_UNREACHABLE',
    level='error',
    message='Network printer unreachable',
)

PRINT_FAILED = Diagnostic(
    code='PRINT_FAILED',
    level='error',
    message='Could not print receipt',
)


def service_not_ready_diagnostics() -> list[Diagnostic]:
    return [SERVICE_NOT_RUNNING]
