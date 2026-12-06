/**
 * Insertion templates for the editor's Insert menu and the `/` trigger. One
 * per component registered in `packages/core/src/lib/mdx-components.ts`; the
 * author replaces the placeholder text. Keep every template valid MDX.
 */
export interface InsertTemplate {
  /** Component name, used as the search key. */
  name: string;
  /** What the template is for, shown under the name. */
  description: string;
  markdown: string;
}

export const insertTemplates: InsertTemplate[] = [
  {
    name: "Callout",
    description: "A caveat, tip, warning or breaking note.",
    markdown: `<Callout type="tip">

Texte du callout.

</Callout>`,
  },
  {
    name: "Quote",
    description: "A sentence someone else said, with the name under it.",
    markdown: `<Quote by="Auteur">

Une citation.

</Quote>`,
  },
  {
    name: "Verse",
    description: "A scripture quotation with its reference.",
    markdown: `<Verse reference="Jean 3:16">

Texte du verset.

</Verse>`,
  },
  {
    name: "Steps",
    description: "A numbered procedure with a title.",
    markdown: `<Steps title="ÉTAPES">
1. **Première étape**

   Explication.

2. *Deuxième étape*

   Explication.
</Steps>`,
  },
  {
    name: "Terminal",
    description: "A command and its output.",
    markdown: `<Terminal title="COMMANDES">
$ bun install
$ bun run dev
</Terminal>`,
  },
  {
    name: "Faq",
    description: "Questions and answers.",
    markdown: `<Faq>
### La question ?

La réponse.
</Faq>`,
  },
  {
    name: "Figure",
    description: "An image with a caption and an optional credit.",
    markdown: `<Figure
  src="/media/images/exemple.webp/"
  alt="Description de l'image"
  caption="Légende visible."
/>`,
  },
  {
    name: "GraphCompare",
    description: "Two options side by side, with check marks.",
    markdown: `<GraphCompare title="OPTION A / OPTION B">
| | Option A | Option B |
| --- | --- | --- |
| Critère | Oui | Non |
| Coût | Bas | Élevé |
</GraphCompare>`,
  },
  {
    name: "GraphStat",
    description: "Two to four large numbers.",
    markdown: `<GraphStat title="CHIFFRES">
- 12: premiers
- **860: retenus**
</GraphStat>`,
  },
  {
    name: "GraphTable",
    description: "Tabular data.",
    markdown: `<GraphTable title="TABLEAU">
| Colonne | Valeur |
| --- | --- |
| Ligne | Donnée |
</GraphTable>`,
  },
  {
    name: "GraphTimeline",
    description: "Dated events, one marked as current.",
    markdown: `<GraphTimeline title="CHRONOLOGIE">
- 70: premier événement
- **135: événement actuel**
- *200: événement suivant*
</GraphTimeline>`,
  },
  {
    name: "Stat",
    description: "One inline number, rendered at its final value.",
    markdown: `<Stat value={42} suffix=" %" />`,
  },
  {
    name: "Reveal",
    description: "An inline wrapper; renders its children as a plain span.",
    markdown: `<Reveal>Texte révélé.</Reveal>`,
  },
];
