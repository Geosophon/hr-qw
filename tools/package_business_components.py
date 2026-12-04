"""Package verified framework dist through public entries for standalone consumption."""
from pathlib import Path
import argparse, hashlib, io, json, re, tarfile, gzip

APP = Path(__file__).resolve().parents[1]

def build(source):
    dependencies = json.loads((APP / 'package.json').read_text())['dependencies']
    resolved = {}
    for key, version in dependencies.items():
        if version.startswith('file:'):
            with tarfile.open(APP / version[5:]) as archive:
                version = json.load(archive.extractfile('package/package.json'))['version']
        resolved[key] = version
    manifest = {'source': str(source), 'packages': []}
    for name in ['libs-base', 'base', 'platform']:
        package = source / 'libs/base' if name == 'libs-base' else source / 'packages' / name
        seen = set()
        for mapfile in (package / 'dist').rglob('*.js.map'):
            m = json.loads(mapfile.read_text())
            for relative, content in zip(m['sources'], m.get('sourcesContent', [])):
                f = (mapfile.parent / relative).resolve()
                if f.is_relative_to(package / 'src') and f.suffix in ['.vue', '.ts', '.js', '.css', '.scss']:
                    if not f.exists() or f.read_text() != content:
                        raise RuntimeError(f'Stale build: {f}')
                    seen.add(f)
        if not seen:
            raise RuntimeError(f'No verifiable source maps for {name}')
        original = json.loads((package / 'package.json').read_text())
        files = {str(f.relative_to(package)): f.read_bytes() for f in (package / 'dist').rglob('*') if f.is_file()}
        # Source platform build has declarations under an incorrect root and no public entry.
        # A portable public component declaration preserves the verified runtime exports.
        if name == 'platform':
            exports = re.findall(r'export const (\w+) =', (package / 'src/index.ts').read_text())
            declaration = "import type { App, Component } from 'vue'\n"
            declaration += ''.join(f'export declare const {x}: Component\n' for x in exports if x != 'installPackagePlatform')
            declaration += 'export declare const installPackagePlatform: (app: App) => void\n'
            files['dist/src/index.d.ts'] = declaration.encode()
        types_entry = 'dist/index.d.ts' if name == 'libs-base' else 'dist/src/index.d.ts'
        if types_entry not in files:
            raise RuntimeError('Missing public type entry')
        digest = hashlib.sha256()
        for path, data in sorted(files.items()):
            digest.update(path.encode()); digest.update(data)
        source_digest = digest.hexdigest()
        metadata = dict(original)
        metadata.pop('scripts', None)
        peers = metadata.get('peerDependencies', {})
        for key, value in peers.items():
            if value.startswith('workspace:'):
                if key not in dependencies:
                    raise RuntimeError(f'Unresolved peer {key}')
                peers[key] = resolved[key]
        if name != 'libs-base':
            metadata['main'] = './dist/index.umd.js'
            metadata['types'] = './dist/src/index.d.ts'
            metadata['exports']['.']['require'] = './dist/index.umd.js'
        digest.update(json.dumps(metadata, sort_keys=True).encode())
        suffix = digest.hexdigest()[:12]
        metadata['version'] = original['version'] + '-hr.20261011.' + suffix
        resolved[metadata['name']] = metadata['version']
        files['package.json'] = (json.dumps(metadata, ensure_ascii=False, indent=2)+'\n').encode()
        archive = APP / 'vendor' / f'skzz-{"libs-base" if name == "libs-base" else "packages-"+name}-{metadata["version"]}.tgz'
        with archive.open('wb') as out:
            with gzip.GzipFile(fileobj=out, mode='wb', filename='', mtime=0) as zipped:
                with tarfile.open(fileobj=zipped, mode='w') as tar:
                    for path, data in sorted(files.items()):
                        entry = tarfile.TarInfo('package/' + path)
                        entry.size = len(data); entry.mode = 0o644; entry.mtime = 0
                        tar.addfile(entry, io.BytesIO(data))
        manifest['packages'].append({'name': metadata['name'], 'version': metadata['version'],
            'archive': archive.name, 'sha256': hashlib.sha256(archive.read_bytes()).hexdigest(),
            'verifiedSourceFiles': len(seen), 'sourceDistSha256': source_digest,
            'packagingAdjustments': ['workspace peers resolved to HR dependency versions',
                *(['UMD public entry corrected to existing artifact'] if name != 'libs-base' else [])] + (['portable public component declaration'] if name == 'platform' else [])})
    (APP / 'vendor/manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n')
    print(json.dumps(manifest, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    build(parser.parse_args().source.resolve())
