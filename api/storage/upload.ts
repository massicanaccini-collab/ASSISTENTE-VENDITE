import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStorageUpload } from '../../server/gcsStorage.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleStorageUpload(req, res);
}
