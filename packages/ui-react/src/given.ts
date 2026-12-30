/** Leaves out what nobody set. The library tells an app that owns a value from one that does not by whether the prop is there. */
export const given = (props: object): object => Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));
