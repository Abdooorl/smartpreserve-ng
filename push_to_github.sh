#!/bin/bash
git init
git add .
git commit -m "Initial commit of SmartPreserve-NG digital twin"
gh repo create smartpreserve-ng --public --source=. --remote=origin --push
