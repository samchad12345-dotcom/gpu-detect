#!/bin/sh
# GPU Detect for macOS.
# Reads the graphics information macOS already shows in System Information. It only reads:
# it does not install, change, download, or send anything, and it needs no administrator password.
#
# How to run:
#   1. Open Terminal.
#   2. Type:  sh   (with a space after sh), then drag this file into the Terminal window, then press Return.
# Running it with "sh" does not need execute permission. If macOS warns about a downloaded file,
# do not turn off Gatekeeper or any other protection. You can see the same information without any
# download: open About This Mac, or System Information > Graphics/Displays.
# Open the file in TextEdit first to read it; it only reads hardware information.

echo "GPU Detect for macOS"
echo "========================================="
echo
echo "Mac model, chip and memory"
system_profiler SPHardwareDataType 2>/dev/null | grep -E "Model Name|Model Identifier|Chip|Processor Name|Total Number of Cores|Memory" | sed 's/^ */  /'
echo
echo "Graphics and displays"
system_profiler SPDisplaysDataType 2>/dev/null | sed 's/^ */  /'
echo
echo "Notes"
echo "  - Apple Silicon Macs use unified memory shared by the CPU and GPU, so there is no separate VRAM size."
echo "  - Intel Macs with a separate graphics card usually list that card's VRAM under Graphics/Displays."
echo "  - macOS does not report clock speeds or GPU temperature here."
