from __future__ import annotations

import threading
import time
from typing import Any, Optional

from ops_device_service.core.config import (
    add_network_printer,
    load_config,
    remove_network_printer,
    set_default_printer,
)
from ops_device_service.core.diagnostics import (
    BT_NOT_PAIRED,
    BT_OFFLINE,
    DEFAULT_PRINTER_READY,
    DRIVER_MISSING,
    DRIVER_OK,
    NETWORK_UNREACHABLE,
    NO_DEFAULT_PRINTER,
    READY_TO_PRINT,
    USB_DISCONNECTED,
)
from ops_device_service.core.models import Device, Diagnostic
from ops_device_service.modules.printers.backends import BACKENDS
from ops_device_service.modules.printers.backends.tcp import device_from_network_entry
from ops_device_service.modules.printers.ids import net_id

_CLEAR_BYTES = bytes([0x18, 0x18, 0x18, 0x18, 0x1B, 0x40])
_print_lock = threading.Lock()
_cache: tuple[float, list[Device]] | None = None
_TTL = 30


class PrinterService:
    def discover(self, refresh: bool = False) -> list[Device]:
        global _cache
        now = time.monotonic()
        if not refresh and _cache and now - _cache[0] < _TTL:
            devices = _cache[1]
        else:
            devices = self._run_discovery()
            _cache = (now, devices)

        config = load_config()
        default_id = config.get('default_printer_id') or ''
        result: list[Device] = []
        for d in devices:
            d.is_default = d.id == default_id
            d.status = self._probe(d)
            d.diagnostics = self._diagnostics_for(d)
            result.append(d)
        return result

    def categorized(self, refresh: bool = False) -> dict[str, list[dict]]:
        devices = self.discover(refresh=refresh)
        out: dict[str, list[dict]] = {'usb': [], 'bluetooth': [], 'network': []}
        for d in devices:
            key = d.connection if d.connection in out else 'usb'
            if d.connection == 'network':
                key = 'network'
            elif d.connection == 'bluetooth':
                key = 'bluetooth'
            else:
                key = 'usb'
            out[key].append(d.to_dict())
        return out

    def get_device(self, device_id: str) -> Optional[Device]:
        for d in self.discover():
            if d.id == device_id:
                return d
        return None

    def set_default(self, printer_id: str) -> None:
        set_default_printer(printer_id)
        global _cache
        _cache = None

    def add_network(self, host: str, port: int = 9100, name: str = '') -> Device:
        entry = {
            'id': net_id(host, port),
            'host': host,
            'port': port,
            'name': name or f'{host}:{port}',
        }
        add_network_printer(entry)
        global _cache
        _cache = None
        device = device_from_network_entry(entry)
        device.status = self._probe(device)
        device.diagnostics = self._diagnostics_for(device)
        return device

    def remove_network(self, printer_id: str) -> None:
        remove_network_printer(printer_id)
        global _cache
        _cache = None

    def print_raw(self, data: bytes, printer_id: Optional[str] = None) -> dict[str, Any]:
        config = load_config()
        target_id = printer_id or config.get('default_printer_id') or ''
        if not target_id:
            raise ValueError('No default printer selected')

        device = self.get_device(target_id)
        if device is None:
            raise FileNotFoundError(f'Printer not found: {target_id}')

        payload = data
        if config.get('clear_before_print', True):
            payload = _CLEAR_BYTES + data

        backend = _backend_for(target_id)
        if backend is None:
            raise ValueError(f'No backend for printer: {target_id}')

        started = time.monotonic()
        with _print_lock:
            backend.print_raw(device, payload)

        return {
            'ok': True,
            'printer_id': target_id,
            'bytes_sent': len(payload),
            'duration_ms': int((time.monotonic() - started) * 1000),
        }

    def module_diagnostics(self) -> list[Diagnostic]:
        config = load_config()
        default_id = config.get('default_printer_id') or ''
        if not default_id:
            return [NO_DEFAULT_PRINTER]

        device = self.get_device(default_id)
        if device is None:
            return [USB_DISCONNECTED]

        diags = list(device.diagnostics)
        if device.status == 'ready':
            diags.append(DEFAULT_PRINTER_READY)
            diags.append(READY_TO_PRINT)
        return diags

    def devices_summary(self) -> dict[str, Any]:
        devices = self.discover()
        ready = sum(1 for d in devices if d.status == 'ready')
        offline = sum(1 for d in devices if d.status != 'ready')
        return {'printers': {'total': len(devices), 'ready': ready, 'offline': offline}}

    def _run_discovery(self) -> list[Device]:
        by_id: dict[str, Device] = {}
        for backend in BACKENDS:
            for device in backend.discover():
                by_id[device.id] = device
        config = load_config()
        for entry in config.get('manual_network_printers') or []:
            device = device_from_network_entry(entry)
            by_id[device.id] = device
        return list(by_id.values())

    def _probe(self, device: Device) -> str:
        backend = _backend_for(device.id)
        if backend is None:
            return 'unknown'
        try:
            return backend.probe(device)
        except Exception:
            return 'offline'

    def _diagnostics_for(self, device: Device) -> list[Diagnostic]:
        if device.status == 'ready':
            if device.connection == 'usb':
                return [DRIVER_OK]
            return []
        if device.connection == 'usb':
            return [USB_DISCONNECTED if device.status == 'missing' else DRIVER_MISSING]
        if device.connection == 'bluetooth':
            return [BT_NOT_PAIRED if device.status == 'missing' else BT_OFFLINE]
        if device.connection == 'network':
            return [NETWORK_UNREACHABLE]
        return []


def _backend_for(device_id: str):
    for backend in BACKENDS:
        if backend.supports(device_id):
            return backend
    return None
