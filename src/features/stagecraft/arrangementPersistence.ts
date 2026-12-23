import { parseStoredDraft, type ArrangementDraft, type ArrangementVariant, type DraftScope } from './arrangementDraft';

export type SharedArrangement = { revision: number; draft: ArrangementDraft | null; updatedAt: string | null };
type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };
export type ArrangementRpc = (name: 'get_stagecraft_arrangement' | 'save_stagecraft_arrangement', args: Record<string, unknown>) => PromiseLike<RpcResult>;

export class ArrangementPersistenceError extends Error {
  constructor(public readonly kind: 'conflict' | 'forbidden' | 'not_deployed' | 'invalid_response' | 'failed', message: string) {
    super(message);
    this.name = 'ArrangementPersistenceError';
  }
}

function fail(error: NonNullable<RpcResult['error']>): never {
  const kind = error.code === '40001' ? 'conflict' : error.code === '42501' ? 'forbidden'
    : ['PGRST202','42883'].includes(error.code ?? '') ? 'not_deployed' : 'failed';
  throw new ArrangementPersistenceError(kind, error.message ?? 'Arrangement request failed');
}
export function decodeSharedArrangement(value: unknown, scope: DraftScope, variant: ArrangementVariant): SharedArrangement {
  const r = value as Partial<SharedArrangement> | null;
  if (!r || !Number.isSafeInteger(r.revision) || (r.revision as number) < 0)
    throw new ArrangementPersistenceError('invalid_response','Invalid arrangement revision');
  if (r.revision === 0 && r.draft === null && r.updatedAt === null) return { revision:0,draft:null,updatedAt:null };
  const draft = parseStoredDraft(JSON.stringify(r.draft) ?? null,scope,variant);
  if (!draft || r.revision === 0 || typeof r.updatedAt !== 'string' || !Number.isFinite(Date.parse(r.updatedAt)))
    throw new ArrangementPersistenceError('invalid_response','Invalid shared arrangement');
  return {revision:r.revision as number,draft,updatedAt:r.updatedAt};
}
export async function loadSharedArrangement(rpc: ArrangementRpc, scope: DraftScope, variant: ArrangementVariant): Promise<SharedArrangement> {
  const {data,error}=await rpc('get_stagecraft_arrangement',{p_song_id:scope.songId,p_variant:variant});
  if(error)fail(error);
  return decodeSharedArrangement(data,scope,variant);
}
export async function saveSharedArrangement(rpc: ArrangementRpc, scope: DraftScope, draft: ArrangementDraft, expectedRevision: number): Promise<SharedArrangement> {
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!parseStoredDraft(JSON.stringify(draft),scope,draft.variant)||!draft.plan.parts.length)
    throw new ArrangementPersistenceError('invalid_response','Invalid local arrangement or revision');
  const {data,error}=await rpc('save_stagecraft_arrangement',{p_song_id:scope.songId,p_variant:draft.variant,p_expected_revision:expectedRevision,p_draft:draft});
  if(error)fail(error);
  const saved=decodeSharedArrangement(data,scope,draft.variant);
  if(saved.revision!==expectedRevision+1||!saved.draft)
    throw new ArrangementPersistenceError('invalid_response','Unexpected saved revision');
  return saved;
}
