from __future__ import annotations

from typing import Any

from ops_device_service.core.config import load_config
from ops_device_service.core.module_base import ApiRouter, HardwareModule
from ops_device_service.core.service_context import ServiceContext
from ops_device_service.modules.printers.service import PrinterService

_TEST_BYTES = (
    b'\x1b\x40'
    b'\x1b\x61\x01'
    b'OPS Device Service\n'
    b'\x1b\x61\x00'
    b'Test print OK\n\n'
    b'\x1d\x56\x00'
)


class PrintersModule(HardwareModule):
    name = 'printers'
    phase = 'active'
    label = 'Receipt printers'

    def __init__(self, ctx: ServiceContext) -> None:
        super().__init__(ctx)
        self.service = PrinterService()

    def register_routes(self, router: ApiRouter) -> None:
        router.add('GET', '/api/v1/printers', self._list_printers)
        router.add('POST', '/api/v1/printers/default', self._set_default)
        router.add('POST', '/api/v1/printers/network', self._add_network)
        router.add('DELETE', '/api/v1/printers/network/{printer_id}', self._remove_network)
        router.add('POST', '/api/v1/print', self._print)
        router.add('POST', '/api/v1/test-print', self._test_print)

    def contribute_diagnostics(self) -> list:
        return self.service.module_diagnostics()

    def contribute_devices_summary(self) -> dict[str, Any]:
        return self.service.devices_summary()

    def _list_printers(self, body: dict, _params: dict) -> tuple[int, dict]:
        refresh = str(body.get('refresh', 'false')).lower() == 'true'
        config = load_config()
        printers = self.service.categorized(refresh=refresh)
        return 200, {
            'ok': True,
            'default_printer_id': config.get('default_printer_id', ''),
            'printers': printers,
        }

    def _set_default(self, body: dict, _params: dict) -> tuple[int, dict]:
        printer_id = str(body.get('printer_id', '')).strip()
        if not printer_id:
            raise ValueError('printer_id is required')
        self.service.set_default(printer_id)
        return 200, {'ok': True, 'default_printer_id': printer_id}

    def _add_network(self, body: dict, _params: dict) -> tuple[int, dict]:
        host = str(body.get('host', '')).strip()
        if not host:
            raise ValueError('host is required')
        port = int(body.get('port', 9100))
        name = str(body.get('name', '')).strip()
        device = self.service.add_network(host, port, name)
        return 201, {'ok': True, 'printer': device.to_dict()}

    def _remove_network(self, _body: dict, params: dict) -> tuple[int, dict]:
        printer_id = params.get('printer_id', '')
        self.service.remove_network(printer_id)
        return 200, {'ok': True}

    def _print(self, body: dict, _params: dict) -> tuple[int, dict]:
        import base64
        data_b64 = body.get('data', '')
        if not data_b64:
            raise ValueError('Print data is required')
        raw = base64.b64decode(data_b64)
        if len(raw) > 512 * 1024:
            raise ValueError('Print data too large')
        result = self.service.print_raw(raw, body.get('printer_id'))
        return 200, result

    def _test_print(self, body: dict, _params: dict) -> tuple[int, dict]:
        result = self.service.print_raw(_TEST_BYTES, body.get('printer_id'))
        return 200, result
