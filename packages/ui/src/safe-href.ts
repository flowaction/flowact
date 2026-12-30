/**
 * An address from data as a link may hold it. One with the `javascript:` scheme would run as code on a press, so it comes
 * back as `unsafe:javascript:...`, which the browser does not follow, as Angular writes one. Any other address is
 * returned as it is. The browser drops tabs and line breaks anywhere and controls and spaces in front, so they do not
 * hide the scheme here either.
 */
export const safeHref = <T extends string | undefined>(href: T): T => (/^[\0- ]*javascript:/i.test(String(href).replace(/[\t\n\r]/g, '')) ? (`unsafe:${href}` as T) : href);
