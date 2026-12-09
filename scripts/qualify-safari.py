#!/usr/bin/env python3
"""Exercise real Safari on an isolated macOS GitHub runner."""
import base64
import contextlib
import json
import os
import plistlib
import signal
from pathlib import Path
import subprocess
import sys
import time
import urllib.error
import urllib.request


def run(*args):
    return subprocess.check_output(args, text=True, timeout=45).strip()


def webdriver(method, path, body=None):
    url = 'http://127.0.0.1:4444' + path
    request = urllib.request.Request(url, method=method, headers={'Content-Type': 'application/json'},
                                     data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(request, timeout=100 if path == '/session' else 45) as response:
            return json.load(response)['value']
    except urllib.error.HTTPError as error:
        message = error.read().decode()
        if method == 'DELETE' and error.code == 404 and json.loads(message)['value']['error'] == 'invalid session id':
            return
        raise RuntimeError(f'WebDriver {method} {path}: {message}') from error


@contextlib.contextmanager
def background(args, log):
    with log.open('w') as output:
        proc = subprocess.Popen(args, stdout=output, stderr=subprocess.STDOUT)
        try:
            yield proc
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()


def wait_for(check, process, description, timeout=30):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline and process.poll() is None:
        result = check()
        if result:
            return result
        time.sleep(0.25)
    raise RuntimeError(f'{description} unavailable (process exit {process.poll()})')


def driver_ready():
    try:
        return webdriver('GET', '/status').get('ready', True)
    except urllib.error.URLError:
        return False


def capture_inspector(root):
    # The WebDriver screenshot command captures web content only. Ask the macOS
    # accessibility service to select the actual Inspector tab, when permitted.
    try:
        window_id = run('osascript', '-l', 'JavaScript', 'scripts/safari/inspector.js')
        if not window_id.isdigit():
            raise ValueError('No visible Safari Inspector window')
        run('/usr/sbin/screencapture', '-x', '-l', window_id, root / 'inspector-network.png')
        status = 'Captured Safari window with Web Inspector Network tab selected. Review visible requests.'
    except (ValueError, subprocess.SubprocessError) as error:
        status = f'Inspector screenshot unavailable: {error}'
        try:
            window_id = run('osascript', '-l', 'JavaScript', 'scripts/safari/inspector.js', 'window')
            if window_id.isdigit():
                run('/usr/sbin/screencapture', '-x', '-l', window_id, root / 'safari-window-for-review.png')
        except subprocess.SubprocessError as snapshot_error:
            status += f'\nSafari window capture unavailable: {snapshot_error}'
    (root / 'inspector-status.txt').write_text(status + '\n')
    print(status)


def validate(root, expected):
    if os.environ.get('RUNNER_ENVIRONMENT') != 'github-hosted' or sys.platform != 'darwin':
        raise RuntimeError('Run this trust-changing fixture on a disposable GitHub-hosted macOS runner.')
    root.mkdir(parents=True, exist_ok=False)
    ca = root / 'ca.pem'
    keychain = '/Library/Keychains/System.keychain'
    curl = os.environ['SAFARI_CURL']
    version = run('/usr/libexec/PlistBuddy', '-c', 'Print :CFBundleShortVersionString',
                  '/Applications/Safari.app/Contents/Info.plist')
    metadata = {'revision': run('git', 'rev-parse', 'HEAD'), 'safari': version, 'macOS': run('sw_vers'),
                'driver': run('/usr/bin/safaridriver', '--version'), 'curl': run(curl, '--version')}
    (root / 'environment.json').write_text(json.dumps(metadata, indent=2))
    if version != expected:
        raise RuntimeError(f'Runner has Safari {version}; requested stable version {expected}')
    with contextlib.ExitStack() as stack:
        # runner-images #15262 documents this native preflight on macos-26 ARM.
        # Close only stable Safari processes owned by the disposable runner user.
        safari = Path('/Applications/Safari.app/Contents/MacOS/Safari').resolve()
        matches = subprocess.run(['pgrep', '-U', str(os.getuid()), '-x', 'Safari'], capture_output=True, text=True)
        if matches.returncode not in (0, 1):
            raise RuntimeError('Could not check runner Safari processes')
        for pid in matches.stdout.split():
            if Path(run('ps', '-ww', '-p', pid, '-o', 'comm=')).resolve() != safari:
                raise RuntimeError('Unexpected Safari executable')
            os.kill(int(pid), signal.SIGTERM)
            for _ in range(50):
                if subprocess.run(['ps', '-p', pid], stdout=subprocess.DEVNULL).returncode != 0:
                    break
                time.sleep(0.1)
            else:
                raise RuntimeError('Existing runner Safari did not exit')
        run('sudo', '-n', '/usr/bin/safaridriver', '--enable')
        # Show Safari's Develop menu for the optional Web Inspector capture.
        run('defaults', 'write', 'com.apple.Safari', 'IncludeDevelopMenu', '-bool', 'true')
        driver = stack.enter_context(background(['/usr/bin/safaridriver', '--port', '4444'], root / 'safaridriver.log'))
        wait_for(driver_ready, driver, 'SafariDriver')
        info = webdriver('POST', '/session', {'capabilities': {'alwaysMatch': {'browserName': 'safari'}}})
        session = '/session/' + info['sessionId']
        stack.callback(webdriver, 'DELETE', session)
        capabilities = info['capabilities']
        (root / 'capabilities.json').write_text(json.dumps(capabilities, indent=2))
        if capabilities.get('acceptInsecureCerts', False):
            raise RuntimeError('Safari unexpectedly accepts untrusted certificates')
        server = stack.enter_context(background(['node', 'scripts/safari/fixture.cjs', str(root)], root / 'server.log'))
        wait_for(lambda: (root / 'endpoint.txt').exists(), server, 'Loopback server')
        endpoint = (root / 'endpoint.txt').read_text()
        fingerprint = run('openssl', 'x509', '-in', ca, '-noout', '-sha1', '-fingerprint').split('=')[1].replace(':', '')
        (root / 'ca-sha256.txt').write_text(run('openssl', 'x509', '-in', ca, '-noout', '-sha256', '-fingerprint'))
        original = root.parent / 'safari-original-admin-trust.plist'
        current = root.parent / 'safari-current-admin-trust.plist'

        def export_trust(path):
            exported = subprocess.run(['security', 'trust-settings-export', '-d', path],
                                      capture_output=True, text=True, timeout=20)
            if exported.returncode:
                if 'no trust settings' not in (exported.stderr + exported.stdout).lower():
                    raise RuntimeError(f'Cannot inspect runner trust settings: {exported.stderr}')
                # Apple's security tool can create an empty external trust-settings document.
                run('security', 'add-trusted-cert', '-o', path)
            return plistlib.loads(path.read_bytes())['trustList']

        baseline = export_trust(original)
        if fingerprint in baseline:
            raise RuntimeError('Temporary certificate fingerprint already exists')

        def remove_trust():
            try:
                entries = export_trust(current)
                if entries != baseline:
                    entries.pop(fingerprint, None)
                    if entries != baseline:
                        raise RuntimeError('Another certificate changed during this isolated runner job')
                    run('sudo', '-n', 'security', 'trust-settings-import', '-d', original)
            finally:
                if fingerprint in run('security', 'find-certificate', '-a', '-Z', keychain):
                    run('sudo', '-n', 'security', 'delete-certificate', '-Z', fingerprint, keychain)
            if export_trust(current) != baseline or fingerprint in run('security', 'find-certificate', '-a', '-Z', keychain):
                raise RuntimeError('Temporary SSL trust or certificate remains')
            (root / 'trust-cleanup.txt').write_text('Verified original admin trust settings and deleted test certificate.\n')

        stack.callback(remove_trust)
        run('sudo', '-n', 'security', 'add-trusted-cert', '-d', '-r', 'trustRoot', '-p', 'ssl', '-k', keychain, ca)
        for mode, expected_protocol in [('http2', '2'), ('http3-only', '3')]:
            body = root / f'curl-{mode}.json'
            receipt = run(curl, '--' + mode, '--cacert', ca, '--fail', '-sS', '--max-time', '20',
                          '-D', root / f'curl-{mode}.headers', '-o', body, '-w', '%{http_version}',
                          endpoint + '/ping?token=curl')
            if receipt != expected_protocol or json.loads(body.read_text()) != {'token': 'curl'}:
                raise RuntimeError(f'Unexpected {mode} response: protocol {receipt}, body {body.read_text()}')
        previous = None
        for phase in ['initial', 'reload']:
            if phase == 'initial':
                webdriver('POST', session + '/url', {'url': endpoint})
            else:
                webdriver('POST', session + '/refresh', {})

            def read_result():
                result = webdriver('POST', session + '/execute/sync', {'script':
                    'return window.isSecureContext ? window.result || null : null;', 'args': []})
                return result if result and result['ok'] and result['ids'] == ['1', '2'] else None

            result = wait_for(read_result, driver, f'{phase} fetch and EventSource')
            if result['token'] == previous:
                raise RuntimeError('Reload did not create a fresh document')
            previous = result['token']
            (root / f'{phase}.json').write_text(json.dumps(result, indent=2))
            (root / f'{phase}.png').write_bytes(base64.b64decode(webdriver('GET', session + '/screenshot')))
            requests = [json.loads(line) for line in (root / 'requests.jsonl').read_text().splitlines()]
            for route, minimum in [('ping', 1), ('events', 2)]:
                path = f'/{route}?token={previous}'
                if sum(request['path'] == path for request in requests) < minimum:
                    raise RuntimeError(f'Missing server-side {phase} {route} evidence')
        capture_inspector(root)
    print('Passed real Safari fetch, EventSource reconnect, reload, curl H2/H3, and trust cleanup.')


if __name__ == '__main__':
    validate(Path(sys.argv[1]), sys.argv[2])
