/** Wird einmal beim Start des Next.js-Servers aufgerufen. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startup } = await import('./server/startup');
  startup();
}
