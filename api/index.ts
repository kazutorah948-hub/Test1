import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Request, Response } from 'express';
import { createApiApp } from '../server/app.ts';

// Reuse Express app instance across warm Vercel Serverless invocations (no app.listen()).
const app = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  app(req as Request, res as Response);
}
