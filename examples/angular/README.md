# Angular starter

A small plan in Angular: a Gantt and a Grid over one store, with a dialog that adds a task, undo and redo, and a switch for light and dark. An edit in one view shows in the other, and moving a task moves the ones that depend on it.

Copy this folder, then:

```sh
npm install
npm run dev
```

Open http://localhost:4200. `npm run build` checks the types and writes `dist/`.

| File | What is in it |
|---|---|
| `src/plan.ts` | the records, the working calendar, and the columns. Nothing here belongs to Angular |
| `src/app.ts` | the screen |
| `src/styles.css` | the layout. The components bring their own styles |

Next steps:

- Load your own records in `src/plan.ts`. `fields` and `columns` say where a name or a date is, so the records keep their shape.
- Save edits with `store.subscribe`, or connect a server as in [Server data](https://flowact-docs.vercel.app/guides/server-data/).
- Look up a component with `npx flowact mcp`, which gives a coding agent the documentation of the installed version.
