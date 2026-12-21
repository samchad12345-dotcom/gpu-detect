# GPU Detect

See which GPU your browser reports and whether it can run Llama 3 or Flux locally.

**Live demo:** https://rentgpucom.com/test-your-gpu

## What it does

- Reads the GPU name your browser reports through WebGL and WebGPU, and lists the graphics details the browser shares.
- Decodes PCI vendor and device IDs (for example from a Windows `PCI\VEN_10DE&DEV_2684` string or PowerShell output) into chip, board and maker names.
- Checks the reported name against the open-source GPU database from [@pmndrs/detect-gpu](https://github.com/pmndrs/detect-gpu).
- Shows approximate VRAM needs for Llama 3 8B (~6–8 GB, 4-bit), Llama 3 70B (~40–48 GB, 4-bit) and Flux.1 (~12–24 GB), based on the typical VRAM of the detected or selected model.
- Lets you pick your GPU from a list if the browser hides or generalizes its name.
- Includes read-only helper scripts for Linux, macOS and Windows that read more detail from the operating system.

No build step is needed. It is plain HTML, CSS and JavaScript.

## Privacy

GPU Detect runs locally in your browser. Detected hardware details and anything you paste into the decoder are not sent anywhere or saved. After the page loads, it only reads files bundled in this repository and makes no external network requests. There are no analytics or tracking scripts.

## Limitations

- Browsers may hide or shorten GPU names for privacy. In that case, choose your model from the list.
- Browsers do not report VRAM, so the Llama 3 / Flux check uses the typical VRAM of the model, not your card's measured memory.
- Laptops with two GPUs may report only the one the browser uses.
- The Windows PowerShell script has not been tested on a Windows computer yet, the macOS script has not been tested on a Mac yet, and the Linux script has not been tested on real GPU hardware yet.

## Run locally

```bash
git clone https://github.com/<owner>/gpu-detect.git
cd gpu-detect
python3 -m http.server
```

Then open http://localhost:8000 in your browser. Opening `index.html` directly from disk does not work, because browsers block module and data loading from `file://` URLs; use a local server.

Any static host works, including GitHub Pages.

### Helper scripts

The scripts only read information. They install nothing, change nothing and send nothing.

**Linux**

```bash
python3 tools/gpu-detect-linux.py
python3 tools/gpu-detect-linux.py --json   # raw JSON
```

**macOS**

```bash
sh tools/gpu-detect-macos.sh
```

**Windows**

The easiest way on Windows needs no script file: run this read-only command in Windows PowerShell and paste the output into the "Paste Windows PowerShell output" box on the page:

```powershell
Get-CimInstance Win32_VideoController | Format-List Name, PNPDeviceID, DriverVersion, AdapterRAM, VideoProcessor
```

Or run the helper script:

```powershell
.\tools\gpu-detect-windows.ps1
```

The Linux and Windows scripts look for `pci-ids-gpu.json` in `data/` or next to the script. If Windows does not allow a downloaded script to run, do not change execution policy or turn off protection; use the PowerShell command above or Task Manager (Performance, then GPU) instead.

## Use it in your own page

Copy `index.html`, `src/`, `vendor/` and `data/` into your project, or embed the demo in an iframe:

```html
<iframe src="gpu-detect/index.html" title="GPU Detect" width="100%" height="900" style="border:0"></iframe>
```

The script looks for the element IDs used in `index.html` (`tyg-result`, `tyg-reported`, `tyg-webgpu`, `tyg-pci-dl`, `tyg-db-dl`, `tyg-select`, `tyg-funnel-card`, `tyg-paste-input` and others), so keep that markup if you reuse parts of the page. All asset paths are relative.

## Compare cloud GPU rental prices

https://rentgpucom.com

## License and credits

- GPU Detect code: [MIT License](LICENSE), Copyright (c) 2026 RentGPUcom.
- [@pmndrs/detect-gpu](https://github.com/pmndrs/detect-gpu): MIT License, Copyright (c) 2020 Tim van Scherpenzeel.
- PCI chip, board and vendor names: [PCI ID Project](https://pci-ids.ucw.cz/) `pci.ids`, used under the BSD 3-Clause option.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for details.
