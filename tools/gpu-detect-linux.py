#!/usr/bin/env python3
"""
GPU Detect for Linux.

Reads graphics hardware information that Linux already exposes in /sys and /proc,
and, if the NVIDIA driver installed it, asks nvidia-smi for NVIDIA details.
It only reads. It does not install, change, or send anything, and needs no administrator rights.

Data file: pci-ids-gpu.json (PCI ID Project pci.ids 2026.12.20, BSD-3-Clause option), in ../data/ or next to this file.

Run:            python3 gpu-detect-linux.py
Raw JSON:       python3 gpu-detect-linux.py --json
Save a report:  python3 gpu-detect-linux.py > gpu-report.txt
"""
import glob, json, os, platform, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = 'GPU Detect for Linux'

def read(path):
    try:
        with open(path, 'r', errors='replace') as f:
            return f.read().strip()
    except Exception:
        return None

def hexid(v):
    return v[2:].lower() if v and v.lower().startswith('0x') else (v or '').lower()

def load_db():
    p = None
    for cand in (os.path.join(HERE, 'pci-ids-gpu.json'), os.path.join(HERE, os.pardir, 'data', 'pci-ids-gpu.json')):
        if os.path.isfile(cand):
            p = cand
            break
    if p:
        try:
            with open(p, encoding='utf-8') as f:
                return json.load(f)
        except Exception:
            return None
    return None

def gb(n):
    return '%.1f GB' % (n / 1024**3) if n < 1024**3 or n % (1024**3) else '%d GB' % (n // 1024**3)

def board_info(db, vid, did, svid, sdid):
    """Board model and brand from PCI subsystem IDs, only when the database lists them."""
    info = {'board_model': None, 'card_brand': None, 'subsystem_id': None, 'board_note': None}
    if not svid or not sdid or svid in ('0000', 'ffff'):
        info['board_note'] = 'The card does not report a PCI subsystem ID, so the board model and brand are not identified.'
        return info
    info['subsystem_id'] = svid + ':' + sdid
    if db:
        exact = db.get('subsystems', {}).get(vid + ':' + did, {}).get(svid + ':' + sdid)
        if exact:
            info['board_model'] = exact
        if svid != vid:
            info['card_brand'] = db.get('vendors', {}).get(svid)
    if not info['board_model']:
        info['board_note'] = 'This subsystem ID is not listed in pci.ids, so the exact board model is not identified.'
    if svid == vid:
        info['board_note'] = ((info['board_note'] + ' ') if info['board_note'] else '') + 'The subsystem vendor is the chip maker, which is common for reference cards and laptops, so the board brand is not identified.'
    elif not info['card_brand']:
        info['board_note'] = ((info['board_note'] + ' ') if info['board_note'] else '') + 'The subsystem vendor ID ' + svid + ' is not in the vendor list.'
    return info

def hwmon_readings(dev):
    out = {}
    for h in sorted(glob.glob(os.path.join(dev, 'hwmon', 'hwmon*'))):
        for t in sorted(glob.glob(os.path.join(h, 'temp*_input'))):
            v = read(t)
            if v and v.lstrip('-').isdigit():
                label = read(t.replace('_input', '_label')) or os.path.basename(t).replace('_input', '')
                out.setdefault('temperatures', []).append('%s: %.0f C' % (label, int(v) / 1000))
    for name, label in (('freq1_input', 'GPU clock (current)'),):
        for f in sorted(glob.glob(os.path.join(dev, name))):
            v = read(f)
            if v and v.isdigit():
                out[label] = '%.0f MHz' % (int(v) / 1e6)
    return out

def nvidia_smi():
    if not shutil.which('nvidia-smi'):
        return None
    fields = 'name,memory.total,driver_version,pci.sub_device_id,clocks.gr,clocks.max.gr,clocks.mem,temperature.gpu,vbios_version'
    try:
        r = subprocess.run(['nvidia-smi', '--query-gpu=' + fields, '--format=csv,noheader,nounits'], capture_output=True, text=True, timeout=20)
        rows = []
        for line in r.stdout.splitlines():
            parts = [p.strip() for p in line.split(',')]
            if len(parts) >= 9:
                rows.append(dict(zip(fields.split(','), parts)))
        return rows or {'error': (r.stderr or 'no output').strip()}
    except Exception as e:
        return {'error': str(e)}

def main():
    db = load_db()
    report = {'tool': TOOL, 'system': platform.platform(), 'processor': None,
              'pci_database': 'pci-ids-gpu.json (pci.ids 2026.12.20)' if db else 'not found in ../data or next to this script; PCI IDs are shown without names',
              'graphics_devices': [], 'notes': []}
    try:
        for line in open('/proc/cpuinfo', errors='replace'):
            if line.lower().startswith('model name'):
                report['processor'] = line.split(':', 1)[1].strip(); break
    except Exception:
        pass

    nv = nvidia_smi()
    for d in sorted(glob.glob('/sys/bus/pci/devices/*')):
        cls = read(os.path.join(d, 'class')) or ''
        if not cls.lower().startswith('0x03'):
            continue
        vid, did = hexid(read(os.path.join(d, 'vendor'))), hexid(read(os.path.join(d, 'device')))
        svid, sdid = hexid(read(os.path.join(d, 'subsystem_vendor'))), hexid(read(os.path.join(d, 'subsystem_device')))
        try:
            drv = os.path.basename(os.readlink(os.path.join(d, 'driver')))
        except Exception:
            drv = None
        g = {'pci_address': os.path.basename(d), 'pci_id': vid + ':' + did,
             'chip_maker': (db or {}).get('vendors', {}).get(vid),
             'chip_name': (db or {}).get('devices', {}).get(vid, {}).get(did),
             'kernel_driver': drv}
        g.update(board_info(db, vid, did, svid, sdid))
        vt = read(os.path.join(d, 'mem_info_vram_total'))
        if vt and vt.isdigit():
            g['dedicated_video_memory'] = gb(int(vt))
        vbios = read(os.path.join(d, 'vbios_version'))
        if vbios:
            g['video_bios'] = vbios
        g.update(hwmon_readings(d))
        report['graphics_devices'].append(g)

    if isinstance(nv, list):
        report['nvidia_smi'] = nv
    elif nv:
        report['nvidia_smi_error'] = nv.get('error')

    if not report['graphics_devices']:
        report['notes'].append('No PCI display controller (class 03xx) was found. This computer or virtual machine has no graphics card visible to Linux.')
    report['notes'].append('Integrated Intel and AMD graphics use shared system memory, so they usually have no dedicated video memory value. The amount they can use depends on system memory and settings.')
    report['notes'].append('pci.ids chip names can cover more than one retail model. The board model is shown only when the subsystem ID is listed.')
    report['notes'].append('Clock speeds and temperatures are shown only when the driver exposes them, and they change with load and power settings.')

    if '--json' in sys.argv:
        print(json.dumps(report, indent=2, ensure_ascii=False)); return

    p = print
    p(TOOL)
    p('=' * len(TOOL))
    p('System: %s' % report['system'])
    if report['processor']:
        p('Processor: %s' % report['processor'])
    p('PCI name database: %s' % report['pci_database'])
    devs = report['graphics_devices']
    p('')
    p('Graphics devices found: %d' % len(devs))
    for i, g in enumerate(devs, 1):
        p('')
        p('Graphics device %d (PCI %s)' % (i, g['pci_address']))
        p('  Chip:                 %s' % (g['chip_name'] or 'not listed in pci.ids'))
        p('  Chip maker:           %s' % (g['chip_maker'] or 'unknown'))
        p('  PCI ID:               %s' % g['pci_id'])
        p('  Board model:          %s' % (g['board_model'] or 'not identified'))
        p('  Card brand:           %s' % (g['card_brand'] or 'not identified'))
        if g.get('subsystem_id'):
            p('  Subsystem ID:         %s' % g['subsystem_id'])
        if g.get('board_note'):
            p('  Note:                 %s' % g['board_note'])
        p('  Dedicated memory:     %s' % (g.get('dedicated_video_memory') or 'not reported by the driver (common for integrated graphics)'))
        p('  Kernel driver:        %s' % (g['kernel_driver'] or 'none loaded'))
        if g.get('video_bios'):
            p('  Video BIOS:           %s' % g['video_bios'])
        if g.get('GPU clock (current)'):
            p('  GPU clock (current):  %s' % g['GPU clock (current)'])
        for t in g.get('temperatures', []):
            p('  Temperature:          %s' % t)
    if isinstance(nv, list):
        p('')
        p('NVIDIA driver report (nvidia-smi)')
        for n in nv:
            p('  Name:                 %s' % n.get('name'))
            p('  Memory:               %s MiB' % n.get('memory.total'))
            p('  Driver version:       %s' % n.get('driver_version'))
            p('  Video BIOS:           %s' % n.get('vbios_version'))
            p('  GPU clock now / max:  %s / %s MHz' % (n.get('clocks.gr'), n.get('clocks.max.gr')))
            p('  Memory clock:         %s MHz' % n.get('clocks.mem'))
            p('  Temperature:          %s C' % n.get('temperature.gpu'))
    p('')
    p('Notes')
    for n in report['notes']:
        p('  - %s' % n)

if __name__ == '__main__':
    main()
