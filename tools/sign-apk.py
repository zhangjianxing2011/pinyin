"""Sign the two unsigned Gradle variants with the Ziji release certificate."""
import base64
import hashlib
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CERT = 'b98997713500b3b6c38e149adeeceb177cbb851676fe8b40342fb9063e578bc2'
LINEAGE = ROOT / 'android/app/ziji.lineage'


def main():
    if len(sys.argv) != 4:
        sys.exit('Usage: python tools/sign-apk.py BUILD_TOOLS_DIR UNSIGNED_DIR OUTPUT_DIR')
    tools, source, destination = (Path(arg).resolve() for arg in sys.argv[1:])
    signer = tools / ('apksigner.bat' if os.name == 'nt' else 'apksigner')
    version = re.search(r'versionName "([\d.]+)"', (ROOT / 'android/app/build.gradle').read_text('utf8'))[1]
    if os.environ.get('GITHUB_REF_NAME', 'v' + version) != 'v' + version:
        sys.exit('Tag does not match the Android version')
    data = os.environ.pop('ZIJI_KEYSTORE_BASE64', '')
    local = os.environ.get('ZIJI_STORE_FILE')
    if not os.environ.get('ZIJI_STORE_PASSWORD') or not (data or local):
        sys.exit('Missing release signing credentials. Refusing to use a debug key.')

    with tempfile.TemporaryDirectory() as temp:
        tmp = Path(temp)
        if data:
            store = tmp / 'release.p12'
            store.write_bytes(base64.b64decode(data, validate=True))
        else:
            store = Path(local).resolve()
        outputs = []
        for variant, suffix in [('release', ''), ('parallel', '-parallel')]:
            unsigned = source / variant / f'app-{variant}-unsigned.apk'
            apk = tmp / f'pinying-v{version}{suffix}.apk'
            # All supported devices use v3. The public proof of rotation lets
            # Android upgrade local pre-0.5.2 installs without the old key in CI.
            subprocess.run([
                signer, 'sign', '--ks', store, '--ks-key-alias', 'ziji',
                '--ks-pass', 'env:ZIJI_STORE_PASSWORD', '--lineage', LINEAGE,
                '--rotation-min-sdk-version', '28', '--v1-signing-enabled', 'false',
                '--v2-signing-enabled', 'false', '--v3-signing-enabled', 'true',
                '--v4-signing-enabled', 'false', '--out', apk, unsigned,
            ], check=True)
            result = subprocess.check_output(
                [signer, 'verify', '--print-certs', apk], text=True, errors='replace')
            if re.findall(r'Signer #\d+ certificate SHA-256 digest: ([0-9a-f]+)', result) != [CERT]:
                sys.exit('Unexpected APK signing certificate')
            outputs.append(apk)
        destination.mkdir(parents=True, exist_ok=True)
        for apk in outputs:
            content = apk.read_bytes()
            digest = hashlib.sha256(content).hexdigest()
            (destination / apk.name).write_bytes(content)
            (destination / (apk.name + '.sha256')).write_bytes(f'{digest}  {apk.name}\n'.encode())
            print(f'{apk.name} signed and verified: {digest}')


if __name__ == '__main__':
    main()
