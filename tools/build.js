// Builds dist/pencode.js: rs.js and pencode.js in one file that works as a <script> (window.PenCode) and with
// require() or a bundler (module.exports). Run: node tools/build.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const strip = src => src.replace(/^if \(typeof module !== 'undefined'\) module\.exports = \w+;\s*$/m, '');
const rs = strip(fs.readFileSync(path.join(root, 'rs.js'), 'utf8')), pc = strip(fs.readFileSync(path.join(root, 'pencode.js'), 'utf8'));
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const out = `/*! Pen code ${version} · a code you draw with a pen and a phone camera reads · MIT licence · see SPEC.md */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PenCode = factory();
})(typeof self !== 'undefined' ? self : this, function () {
${rs}
${pc}
PenCode.version = ${JSON.stringify(version)};
return PenCode;
});
`;
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'pencode.js'), out);
console.log('dist/pencode.js', (out.length / 1024).toFixed(1) + ' KB');
