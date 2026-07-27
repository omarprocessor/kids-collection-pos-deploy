def net_id(host: str, port: int) -> str:
    return f'net:{host}:{port}'


def usb_win_id(name: str) -> str:
    return f'usb:win:{name}'


def usb_linux_id(path: str) -> str:
    return f'usb:linux:{path}'


def bt_spp_id(mac: str) -> str:
    return f'bt:spp:{mac.upper()}'


def bt_com_id(port: str) -> str:
    return f'bt:com:{port.upper()}'
