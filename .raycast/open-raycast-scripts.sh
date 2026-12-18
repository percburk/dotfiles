#!/bin/bash

# Required parameters:
# @raycast.schemaVersion 1
# @raycast.title Open Raycast Scripts
# @raycast.mode silent
#
# Optional parameters:
# @raycast.icon ⚙️
# @raycast.packageName KB Raycast Scripts

open -na Ghostty.app --args -e /opt/homebrew/bin/nvim -- "$HOME/.raycast"
