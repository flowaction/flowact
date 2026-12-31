import { readFileSync } from 'node:fs';
import Link from 'next/link';
import { partOf, partsOf } from '../../../../index-of-parts.ts';
import { Frameworks } from '../../../../parts/frameworks.tsx';
import { DOCS, PRODUCT } from '../../../../name.ts';
import { Example } from '../../../../parts/example.tsx';
import { codeOf, VARIANTS } from '../../../../variants.ts';

type Props = { params: Promise<{ name: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => partsOf().map(({ name }) => ({ name }));
export const generateMetadata = async ({ params }: Props) => {
  const { name } = await params;
  return { title: name, description: `${partOf(name).text[0]} ${name} for React, Vue, Svelte, and Angular, with its code and its props.`, alternates: { canonical: `/components/${name}` } };
};

export default async function Page({ params }: Props) {
  const { name } = await params;
  const names = partsOf().map((part) => part.name);
  const next = names[(names.indexOf(name) + 1) % names.length]!;
  const { text, tables, code } = partOf(name);
  return (
    <div className="page">
      <p className="back"><Link href="/components">All components</Link> <Link href={`/components/${next}`}>Next: {next}</Link> <a href={`${DOCS}/reference/ui-react/${name.toLowerCase()}/`}>{name} docs</a></p>
      <h1>{name}</h1>
      {text.map((one) => <p key={one} className="lead">{one}</p>)}
      <div className="screens-run part-run"><Example name={name} /></div>
      <Frameworks code={code} />
      {VARIANTS.filter((one) => one.of === name).map((one) => (
        <section key={one.id} id={one.id} className="variant" aria-labelledby={`${one.id}-title`}>
          <h2 id={`${one.id}-title`}>{one.id.replace(/(?<=[a-z])(?=[A-Z])/g, ' ').toLowerCase().replace(/^./, (first) => first.toUpperCase())}</h2>
          <p>{one.text}</p>
          <div className="screens-run part-run"><Example name={one.id} /></div>
          <Frameworks code={{ React: readFileSync(`${process.cwd()}/src/variants/${one.id}.tsx`, 'utf8').replace('@flowact/ui-react', `${PRODUCT}/react`), ...codeOf(one, PRODUCT) }} />
        </section>
      ))}
      {tables.map(({ name: piece, props }) => (
        <section className="props" key={piece}>
          <h2>{piece === name ? 'Props' : <>Props of <code>{piece}</code></>}</h2>
          <dl>
            {props.map((prop) => (
              <div key={prop.name}>
                <dt><code>{prop.name}</code></dt>
                <dd><code>{prop.type}</code>{prop.first && <span>{prop.first === 'required' ? ', required' : `, ${prop.first} unless said`}</span>}<p>{prop.text}</p></dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
