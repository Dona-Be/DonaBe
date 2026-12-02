export class FriendlyError extends Error {
  readonly httpStatus: number | null;

  constructor(message: string, httpStatus: number | null = null) {
    super(message);
    this.httpStatus = httpStatus;
  }
}

export function friendlyMessage(error: unknown): string {
  if (error instanceof FriendlyError) return error.message;
  return "Algo deu errado. Tente novamente.";
}

export function isConflict(error: unknown): boolean {
  return error instanceof FriendlyError && error.httpStatus === 409;
}
