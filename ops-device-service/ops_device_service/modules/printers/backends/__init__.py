from ops_device_service.modules.printers.backends.bluetooth import BluetoothBackend
from ops_device_service.modules.printers.backends.tcp import TcpBackend
from ops_device_service.modules.printers.backends.usb_linux import UsbLinuxBackend
from ops_device_service.modules.printers.backends.usb_windows import UsbWindowsBackend

BACKENDS = [
    UsbWindowsBackend(),
    UsbLinuxBackend(),
    TcpBackend(),
    BluetoothBackend(),
]
