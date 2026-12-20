/** 把渲染进程的静态资源（html/css）复制到编译产物目录，使 script 引用生效 */
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '../src/renderer');
const dst = path.join(__dirname, '../dist/renderer/renderer');

if (!fs.existsSync(dst)) fs.mkdirSync(dst, { recursive: true });

for (const f of fs.readdirSync(src)) {
  if (/\.(html|css)$/.test(f)) {
    fs.copyFileSync(path.join(src, f), path.join(dst, f));
    console.log('copied', f);
  }
}
