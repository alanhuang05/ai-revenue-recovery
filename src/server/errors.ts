/** An error whose message is written for the operator and is safe to display. */
export class UserError extends Error {
  override name = "UserError";
}
export class NotFoundError extends UserError {
  override name = "NotFoundError";
  constructor(what: string) {
    super(`${what} was not found in this project.`);
  }
}
