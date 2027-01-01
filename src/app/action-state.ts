export type ActionState = { ok: true; message?: string } | { ok: false; error: string } | null;
export type FormAction = (state: ActionState, data: FormData) => Promise<ActionState>;
