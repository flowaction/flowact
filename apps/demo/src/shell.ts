/**
 * Demo page shell. The header, toolbar, and control classes live in the page HTML and
 * `controls.css`; this marks a page shown inside another page, such as a theme page pane. There the pane names the page,
 * so the header keeps its toolbar and drops the title.
 */
if (window.top !== window) document.documentElement.dataset.embedded = '';
export {};
