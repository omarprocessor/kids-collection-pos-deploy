from __future__ import annotations

from typing import TYPE_CHECKING

from ops_device_service.modules.cash_drawer.module import CashDrawerModule
from ops_device_service.modules.customer_display.module import CustomerDisplayModule
from ops_device_service.modules.printers.module import PrintersModule
from ops_device_service.modules.scanners.module import ScannersModule

if TYPE_CHECKING:
    from ops_device_service.core.module_base import HardwareModule

# Active modules ship with full hardware support.
ACTIVE_MODULES: list[type[HardwareModule]] = [
    PrintersModule,
]

# Planned modules register API routes and diagnostics but return stub responses.
PLANNED_MODULES: list[type[HardwareModule]] = [
    CashDrawerModule,
    ScannersModule,
    CustomerDisplayModule,
]

ALL_MODULES: list[type[HardwareModule]] = ACTIVE_MODULES + PLANNED_MODULES
