// see docs for details; this comment has no URL
const re = /a\/\/b/; // regex with slashes
document.body.dataset.ok = String(re.test('a//b'));
