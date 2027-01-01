import { LlmError, type LlmProvider, type LlmRequest } from "@/server/llm/types";
import { CONTRACTS, EVIDENCE, LINKS } from "./fixtures";
import manifest from "./manifest.json";

/** Stands in for the model on the shipped demo files only. Any other file is refused, never answered with demo data. */
export class FixtureProvider implements LlmProvider {
  readonly name = "Demo fixture";
  readonly model = "no model";
  readonly external = false;

  async generate(request: LlmRequest): Promise<unknown> {
    if (request.task === "links") {
      const find = (kinds: string[], ref: string) => request.linkItems?.find((i) => kinds.includes(i.kind) && i.ref === ref)?.alias;
      return {
        links: LINKS.flatMap(([ref, target, rationale]) => {
          const obligation = find(["obligation"], ref);
          const alias = find(["delivery", "acceptance", "invoice_line"], target);
          return obligation && alias ? [{ obligation, target: alias, allocated_amount: null, rationale }] : [];
        }),
      };
    }
    const filename = Object.entries(manifest).find(([, sha256]) => sha256 === request.documentSha256)?.[0];
    const answer = filename && (request.task === "contract" ? CONTRACTS[filename] : EVIDENCE[filename]);
    if (!answer) throw new LlmError("This file is not part of the demo, so no fixture result exists for it.");
    return structuredClone(answer);
  }
}
