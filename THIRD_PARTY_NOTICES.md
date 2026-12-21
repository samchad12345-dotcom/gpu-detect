# Third-party notices

GPU Detect itself is released under the MIT License (see `LICENSE`). It bundles the
following third-party components, which keep their own licenses.

## @pmndrs/detect-gpu

- Files: `vendor/detect-gpu/index.mjs`, `vendor/detect-gpu/benchmarks/*.json`
- Project: https://github.com/pmndrs/detect-gpu
- License: MIT
- Change made: the library's default `benchmarksURL` pointed at the unpkg.com CDN. It was
  changed to the bundled `./vendor/detect-gpu/benchmarks` folder so the tool never loads
  data from an external server. No other changes.

The full license text is in `vendor/detect-gpu/LICENSE`:

```
MIT License

Copyright (c) 2020 Tim van Scherpenzeel

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## PCI ID Project `pci.ids`

- Files: `data/gpu-pci-ids.json`, `data/pci-ids-gpu.json`
- Project: https://pci-ids.ucw.cz/
- License: dual-licensed GPL (version 2 or higher) or BSD 3-Clause; used here under the
  BSD 3-Clause option.
- Content: subsets of `pci.ids` version 2026.12.20 (device entries for vendors 8086 Intel,
  10de NVIDIA and 1002 AMD, plus vendor and subsystem names). Copyright Martin Mares and
  Albert Pool.

See `data/LICENSE-BSD-3-Clause.txt` and `data/PCI-IDS-NOTICE.txt` for the full texts.
