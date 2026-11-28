# -*- coding: utf-8 -*-
import os

filepath = os.path.join('src', 'core', 'smith', 'SMITHAgent.ts')
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

# Replace replacement characters \uFFFD
content = content.replace('\uFFFD', '')

with open(filepath, 'w', encoding='utf-8') as f:
    f.write(content)

print("Cleaned file saved successfully.")
