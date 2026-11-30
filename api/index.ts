import type { IncomingMessage, ServerResponse } from 'node:http';
import { getExamRatioApp } from '../server.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await getExamRatioApp();
  app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1]);
}
