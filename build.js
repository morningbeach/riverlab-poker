const fs = require('node:fs')
const read = (name) => fs.readFileSync(name, 'utf8')
const html = read('index.html')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + read('style.css') + '</style>')
  .replace(
    /<script src="([^"]+)"><\/script>/g,
    (_, name) => '<script>' + read(name.split('?')[0]) + '</script>',
  )
fs.writeFileSync('Riverlab.html', html)
