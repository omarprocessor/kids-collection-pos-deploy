from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

DEFAULT_CONFIG: dict[str, Any] = {
    'default_printer_id': '',
    'manual_network_printers': [],
    'clear_before_print': True,
}


def config_dir() -> Path:
    override = os.environ.get('OPS_DEVICE_SERVICE_CONFIG')
    if override:
        return Path(override)
    if os.name == 'nt':
        base = os.environ.get('PROGRAMDATA', 'C:\\ProgramData')
        return Path(base) / 'OPSDeviceService'
    return Path.home() / '.config' / 'ops-device-service'


def config_path() -> Path:
    return config_dir() / 'config.json'


def load_config() -> dict[str, Any]:
    path = config_path()
    if not path.exists():
        return dict(DEFAULT_CONFIG)
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
        merged = dict(DEFAULT_CONFIG)
        merged.update(data)
        return merged
    except (json.JSONDecodeError, OSError):
        return dict(DEFAULT_CONFIG)


def save_config(config: dict[str, Any]) -> None:
    config_dir().mkdir(parents=True, exist_ok=True)
    config_path().write_text(json.dumps(config, indent=2), encoding='utf-8')


def set_default_printer(printer_id: str) -> dict[str, Any]:
    config = load_config()
    config['default_printer_id'] = printer_id
    save_config(config)
    return config


def add_network_printer(entry: dict[str, Any]) -> dict[str, Any]:
    config = load_config()
    manual = [m for m in (config.get('manual_network_printers') or []) if m.get('id') != entry['id']]
    manual.append(entry)
    config['manual_network_printers'] = manual
    save_config(config)
    return config


def remove_network_printer(printer_id: str) -> dict[str, Any]:
    config = load_config()
    manual = [m for m in (config.get('manual_network_printers') or []) if m.get('id') != printer_id]
    config['manual_network_printers'] = manual
    if config.get('default_printer_id') == printer_id:
        config['default_printer_id'] = ''
    save_config(config)
    return config
