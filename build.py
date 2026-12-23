#!/usr/bin/env python3
"""Rebuild index.html from src/. Scripts are joined in this order; later files override earlier ones."""
import pathlib
SRC = pathlib.Path(__file__).parent / 'src'
ORDER = ['engine','app','zone','zoho','notion','workflow','outputs','ui','features','more','pdf','visual','last','ratings']
js = ''.join((SRC / f'{n}.js').read_text() for n in ORDER)
html = (SRC / 'template.html').read_text().replace('/*__STYLE__*/', (SRC / 'style.css').read_text(), 1).replace('/*__SCRIPT__*/', js, 1)
(pathlib.Path(__file__).parent / 'index.html').write_text(html)
print('index.html', len(html), 'bytes')
