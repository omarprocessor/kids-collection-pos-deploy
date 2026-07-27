"""Generate localhost TLS materials for OPS HTTPS (port 9103)."""
from __future__ import annotations

import datetime
import ipaddress
import os
import subprocess
import sys
from pathlib import Path


def tls_directory() -> Path:
    config = os.environ.get('OPS_DEVICE_SERVICE_CONFIG')
    if config:
        return Path(config) / 'certs'
    if sys.platform == 'win32':
        program_data = os.environ.get('ProgramData', r'C:\ProgramData')
        return Path(program_data) / 'OPSDeviceService' / 'certs'
    return Path(__file__).resolve().parent.parent / 'certs'


def _generate_with_openssl(cert_dir: Path, crt: Path, key: Path) -> None:
    openssl_cfg = cert_dir / 'openssl.cnf'
    openssl_cfg.write_text(
        '[req]\n'
        'distinguished_name = req_distinguished_name\n'
        'x509_extensions = v3_req\n'
        'prompt = no\n\n'
        '[req_distinguished_name]\n'
        'CN = localhost\n\n'
        '[v3_req]\n'
        'subjectAltName = @alt_names\n\n'
        '[alt_names]\n'
        'DNS.1 = localhost\n'
        'IP.1 = 127.0.0.1\n',
        encoding='utf-8',
    )
    subprocess.run(
        [
            'openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
            '-keyout', str(key),
            '-out', str(crt),
            '-days', '3650',
            '-config', str(openssl_cfg),
            '-extensions', 'v3_req',
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    openssl_cfg.unlink(missing_ok=True)


def _generate_with_cryptography(cert_dir: Path, crt: Path, key: Path) -> None:
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID

    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'localhost')])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(private_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now)
        .not_valid_after(now + datetime.timedelta(days=3650))
        .add_extension(
            x509.SubjectAlternativeName([
                x509.DNSName('localhost'),
                x509.IPAddress(ipaddress.IPv4Address('127.0.0.1')),
            ]),
            critical=False,
        )
        .sign(private_key, hashes.SHA256())
    )
    key.write_bytes(
        private_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        )
    )
    crt.write_bytes(cert.public_bytes(serialization.Encoding.PEM))


def ensure_tls_certificates(cert_dir: Path | None = None) -> tuple[Path, Path]:
    """Create SAN cert for localhost + 127.0.0.1 if missing. Returns (crt, key)."""
    cert_dir = cert_dir or tls_directory()
    cert_dir.mkdir(parents=True, exist_ok=True)
    crt = cert_dir / 'localhost.crt'
    key = cert_dir / 'localhost.key'
    if crt.is_file() and key.is_file():
        return crt, key

    try:
        _generate_with_openssl(cert_dir, crt, key)
    except (FileNotFoundError, subprocess.CalledProcessError, OSError):
        try:
            _generate_with_cryptography(cert_dir, crt, key)
        except ImportError as exc:
            raise RuntimeError(
                'TLS setup needs openssl on PATH or pip package "cryptography"'
            ) from exc

    try:
        key.chmod(0o640)
        crt.chmod(0o644)
    except OSError:
        pass
    return crt, key


def main() -> int:
    cert_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else tls_directory()
    crt, key = ensure_tls_certificates(cert_dir)
    print(str(crt))
    print(str(key))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
