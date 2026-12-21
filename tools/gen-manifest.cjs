'use strict';
// 重新生成 tools/files.json SHA-256 校验清单（自动排除私有数据与临时文件）
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const BINARY_RE = /\.(jpg|jpeg|webp|mp4|png|pdf|pptx)$/i;
const IGNORE_TOP = new Set(['.git', '.gitattributes', '.gitignore', 'README.md', 'student-export', 'node_modules']);
const IGNORE_NAMES = new Set(['.DS_Store', 'Thumbs.db', '__pycache__']);

function hashFile(fullPath) {
  const data = BINARY_RE.test(fullPath)
    ? fs.readFileSync(fullPath)
    : fs.readFileSync(fullPath, 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(data).digest('hex');
}

function walk(dir = '') {
  const entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  const out = [];
  for (const e of entries) {
    if (IGNORE_NAMES.has(e.name) || e.name.endsWith('.pyc')) continue;
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (!dir && IGNORE_TOP.has(e.name)) continue;
    if (rel === 'tools/files.json') continue;
    if (rel.startsWith('coach-app/data/') && rel !== 'coach-app/data/.gitignore') continue;
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) out.push(...walk(rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

const manifest = {};
for (const rel of walk()) {
  manifest[rel] = hashFile(path.join(root, rel));
}

const outPath = path.join(root, 'tools', 'files.json');
fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`已更新 tools/files.json，共 ${Object.keys(manifest).length} 个受控文件。`);
