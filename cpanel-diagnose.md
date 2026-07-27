# cPanel site diagnose

Commands to find why a cPanel site/subdomain is offline.  
Replace placeholders before running:

| Placeholder | Example |
|-------------|---------|
| `DOMAIN` | `omarprocessor.co.ke` |
| `HOST` | `a-a-pos.omarprocessor.co.ke` |
| `SHARED_IP` | from cPanel → General Information → Shared IP Address |
| `APEX_IP` | from `dig +short DOMAIN A` |

---

## 0. Gather facts from cPanel UI (no CLI)

1. **Home → General Information**
   - Shared IP Address
   - Primary Domain
   - Home Directory (e.g. `/home/USER`)
2. **Domains → manage `HOST`**
   - Document Root (e.g. `kidspos/public`)
3. **Zone Editor → `DOMAIN`**
   - A/AAAA/CNAME for `HOST` and `www.HOST`
4. **SSL/TLS Status**
   - Is AutoSSL green for `HOST`?

Write down Shared IP vs Zone Editor A record IP — they must match for the site to work.

---

## 1. Does the hostname resolve?

```bash
# Local resolver
dig +short HOST A
dig +short HOST AAAA
dig +short HOST CNAME

# Public resolvers
dig @1.1.1.1 +short HOST A
dig @8.8.8.8 +short HOST A

# Human-friendly
nslookup HOST
getent hosts HOST
```

**How to read it**

| Result | Meaning |
|--------|---------|
| IP returned | DNS works — go to HTTP tests |
| empty / `NXDOMAIN` | Name missing from public DNS — Zone Editor vs nameserver sync |
| wrong IP | Zone points elsewhere — compare to Shared IP |

---

## 2. Ask the authoritative nameservers (source of truth)

```bash
# Who serves DNS for this domain?
dig +short DOMAIN NS

# Query each NS directly (bypass cache)
dig @ns1.cloudoon.com HOST A +noall +answer +authority +comments
dig @ns2.cloudoon.net HOST A +short
dig @ns3.cloudoon.org HOST A +short

# Generic (replace NS with dig +short DOMAIN NS)
NS=$(dig +short DOMAIN NS | head -1)
dig @"$NS" HOST A +noall +answer +authority +comments
dig @"$NS" DOMAIN A +noall +answer
```

**Status codes in `+comments`**

| Status | Meaning |
|--------|---------|
| `NOERROR` + ANSWER | Record is live |
| `NXDOMAIN` | Name does not exist on auth NS (UI may still show it) |
| `NOERROR` + only SOA in AUTHORITY | No A/AAAA/CNAME for that name (NODATA) |

---

## 3. Zone change timeline (SOA serial)

```bash
dig DOMAIN SOA +noall +answer
dig @"$NS" DOMAIN SOA +noall +answer
```

cPanel-style serial `YYYYMMDDNN` (e.g. `2026072201`) = zone touched on that date.  
If the outage started the same day and you changed nothing → likely host-side republish/migration.

---

## 4. Apex vs subdomain vs Shared IP mismatch

```bash
echo "apex:   $(dig +short DOMAIN A)"
echo "host:   $(dig +short HOST A)"
echo "shared: SHARED_IP   # paste from cPanel"

# Reverse DNS — which server hostname owns each IP?
dig +short -x SHARED_IP
dig +short -x "$(dig +short DOMAIN A | head -1)"
```

**Red flags**

- Apex A ≠ Shared IP
- Host A ≠ Shared IP
- Zone Editor shows Host A, but auth NS returns NXDOMAIN

---

## 5. Is the app alive on the Shared IP? (bypass DNS)

Use Host header so the server selects the right vhost even when DNS is broken.

```bash
# HTTPS (ignore cert name mismatch when hitting by IP)
curl -sS -k --max-time 15 \
  -H "Host: HOST" \
  -o /tmp/cpanel-body.txt \
  -w "http=%{http_code} ip=%{remote_ip} time=%{time_total}\n" \
  "https://SHARED_IP/"

head -c 400 /tmp/cpanel-body.txt; echo

# Headers only
curl -sSI -k --max-time 15 -H "Host: HOST" "https://SHARED_IP/"

# API / health (adjust path)
curl -sS -k --max-time 15 -H "Host: HOST" "https://SHARED_IP/api/health"

# HTTP too
curl -sSI --max-time 15 -H "Host: HOST" "http://SHARED_IP/"
```

**How to read it**

| HTTP | Meaning |
|------|---------|
| `200` (+ expected HTML/JSON) | Files/vhost OK — problem is DNS or SSL hostname |
| `403` | Vhost missing, docroot perms, or domain not mapped on that IP |
| `404` | Reached server, wrong docroot / no index |
| `000` / timeout | Firewall, wrong IP, or server down |
| Default LiteSpeed/cPanel error page | Host header not matching a configured domain |

Compare apex IP vs shared IP the same way:

```bash
APEX_IP=$(dig +short DOMAIN A | head -1)
curl -sS -k --max-time 15 -o /dev/null -w "shared=%{http_code}\n" -H "Host: HOST" "https://SHARED_IP/"
curl -sS -k --max-time 15 -o /dev/null -w "apex=%{http_code}\n"   -H "Host: HOST" "https://$APEX_IP/"
```

If Shared IP = `200` and public DNS = NXDOMAIN → **DNS publish/sync bug** (open host ticket).

---

## 6. Public URL once DNS exists

```bash
curl -sS -o /tmp/site.txt -w "http=%{http_code} ssl=%{ssl_verify_result} ip=%{remote_ip}\n" \
  --max-time 20 -L "https://HOST/"
head -c 400 /tmp/site.txt; echo

curl -sSI --max-time 20 "https://HOST/"
curl -sS --max-time 20 "https://HOST/api/health"
```

`ssl_verify_result=0` means cert verified. Non-zero → AutoSSL / wrong cert / DNS not ready for issuance.

```bash
# Certificate details
echo | openssl s_client -servername HOST -connect HOST:443 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates -ext subjectAltName 2>/dev/null
```

---

## 7. Trace full DNS path

```bash
dig HOST A +trace +nodnssec
```

Shows root → TLD → your NS → final answer. Stops early / NXDOMAIN = break in that hop.

---

## 8. Propagation / cache check

```bash
dig +short HOST A
dig @1.1.1.1 +short HOST A
dig @8.8.8.8 +short HOST A
dig @"$NS" +short HOST A
```

Auth NS correct but public resolvers wrong → wait for TTL (often 14400 = 4h), or flush local DNS.

```bash
# Linux local cache (if systemd-resolved)
resolvectl flush-caches 2>/dev/null || true
```

---

## 9. SSH on the cPanel account (if you have shell)

```bash
# Landing
pwd
echo "$HOME"
whoami

# Docroot exists?
ls -la ~/kidspos/public
ls -la ~/kidspos/public/index.html

# Disk / inode
df -h ~
df -i ~

# Recent restarts / passenger
ls -la ~/kidspos/tmp/restart.txt 2>/dev/null
touch ~/kidspos/tmp/restart.txt 2>/dev/null

# PHP / error logs (paths vary)
tail -n 80 ~/logs/*error* 2>/dev/null
tail -n 80 ~/kidspos/logs/* 2>/dev/null
```

Confirm document root in cPanel matches the folder you listed.

---

## 10. Quick decision tree

```text
dig HOST → NXDOMAIN / empty?
  YES → Zone Editor has A record?
        NO  → Add A → SHARED_IP
        YES → Auth NS still NXDOMAIN? → Host ticket (zone not publishing)
  NO  → dig HOST IP == Shared IP?
        NO  → Fix A record to SHARED_IP
        YES → curl -k -H Host https://SHARED_IP/
              200 → DNS/SSL/client issue; check AutoSSL + curl https://HOST
              403/404 → docroot / domain mapping / deploy
              timeout → wrong IP or server down
```

---

## 11. One-shot script

Save as `diagnose-host.sh`, edit the three variables, run `bash diagnose-host.sh`.

```bash
#!/usr/bin/env bash
set -euo pipefail

DOMAIN="omarprocessor.co.ke"
HOST="a-a-pos.omarprocessor.co.ke"
SHARED_IP="198.244.209.74"   # cPanel → Shared IP Address
HEALTH_PATH="/api/health"

NS=$(dig +short "$DOMAIN" NS | head -1)
APEX_IP=$(dig +short "$DOMAIN" A | head -1)

echo "=== DNS ==="
echo "NS:        $NS"
echo "apex A:    $APEX_IP"
echo "shared IP: $SHARED_IP"
echo -n "host A (local): "; dig +short "$HOST" A || true
echo -n "host A (auth):  "; dig @"$NS" +short "$HOST" A || true
echo -n "host A (1.1.1.1): "; dig @1.1.1.1 +short "$HOST" A || true
echo
dig "$DOMAIN" SOA +noall +answer
echo
dig @"$NS" "$HOST" A +noall +answer +authority +comments | head -30
echo
echo "=== reverse ==="
dig +short -x "$SHARED_IP"
dig +short -x "$APEX_IP"
echo
echo "=== HTTP via Shared IP (Host header) ==="
curl -sS -k --max-time 15 -o /tmp/diag-body.txt -w "code=%{http_code}\n" \
  -H "Host: $HOST" "https://$SHARED_IP/" || echo "curl failed"
head -c 200 /tmp/diag-body.txt 2>/dev/null; echo
curl -sS -k --max-time 15 -H "Host: $HOST" "https://$SHARED_IP${HEALTH_PATH}" || true
echo
echo "=== HTTP via public hostname ==="
curl -sS --max-time 15 -o /dev/null -w "https://$HOST/ → %{http_code} ip=%{remote_ip}\n" \
  "https://$HOST/" || echo "public HTTPS failed (often DNS)"
```

---

## 12. What to paste in a Truehost / host ticket

```text
Domain: DOMAIN
Hostname: HOST
Shared IP (cPanel): SHARED_IP
Apex A (live): (paste dig +short DOMAIN A)
Host A on auth NS: (paste dig @NS HOST A +comments)
Zone Editor shows A → SHARED_IP: yes/no
curl -k -H "Host: HOST" https://SHARED_IP/ → HTTP code + health JSON
SOA serial: (paste dig DOMAIN SOA)
I did not change DNS; please republish zone / fix NS sync for HOST.
```

---

## Notes

- cPanel login URL IP (e.g. `:2083`) can differ from Shared IP — use **Shared IP** for site A records.
- TTL 14400 means caches can lag up to ~4 hours after a correct fix.
- Working Host-header response on Shared IP + NXDOMAIN publicly = DNS, not application code.
