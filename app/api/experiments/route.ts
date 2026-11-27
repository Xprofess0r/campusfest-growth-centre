import { route } from '@/lib/api/http';
import { listExperiments, listObservations } from '@/lib/data/repo';
export const GET = route({}, async ({ sb, ws }) => ({ experiments: await listExperiments(sb, ws), observations: await listObservations(sb, ws) }));
