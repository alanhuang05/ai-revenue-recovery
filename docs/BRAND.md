# Quorent brand and interface

Write **Quorent** in text, without additions such as AI or Labs. The lowercase `quorent` form is only for the drawn wordmark. It is pronounced KWOR-ent.

## Logo

The mark is a ring with a gap and a tail that crosses it: the difference between what was earned and what was billed. Its shapes, and the wordmark's, are in `src/components/brand/logo.tsx`. After changing them, run `npm run brand:build` to rewrite `public/brand` and the browser tab icon.

## Colour

All colours are tokens in `src/app/globals.css`. The eight Glacier foundation values are fixed. `tests/brand.test.ts` checks them, and checks contrast for every text and surface pair in use.

| Meaning | Colour | Use |
| --- | --- | --- |
| Brand and decisions made | Teal | Primary actions, selected items, confirmed records |
| Open question | Amber | Potential amounts, anything that needs review |
| Evidence gap | Blue | Insufficient evidence |
| Completed check | Green | A file was read, a quotation matches. Never an amount of money |
| Problem | Red | Errors, failed quotations, deletion |

On the soft tint, use `brand-hover` for text. The main teal does not have enough contrast there.

## Components

Use `src/components/ui.tsx` for structure, status, evidence and money, `form.tsx` for anything that submits, and `styles.ts` for buttons. Do not restyle these in a page.

## Motion

- Motion explains a step or confirms an action. Amounts count up only in the public demonstration, never in the workspace.
- Nothing may depend on motion. With reduced motion, the public demonstration shows its finished state.
- The public page gets its figures from `src/demo/showcase.ts`, which runs the real reconciliation engine over the demo fixtures. Do not type amounts into the page.
