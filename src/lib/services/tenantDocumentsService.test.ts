import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteTenantDocument, uploadTenantDocument } from './tenantDocumentsService';

const mocks = vi.hoisted(() => {
  const query = { select: vi.fn(), eq: vi.fn(), update: vi.fn(), maybeSingle: vi.fn() };
  const storage = { upload: vi.fn(), remove: vi.fn() };
  const client = {
    auth: { getUser: vi.fn() },
    from: vi.fn(() => query),
    storage: { from: vi.fn(() => storage) },
    rpc: vi.fn(),
  };
  return { client, query, storage };
});

vi.mock('../supabase', () => ({ isSupabaseConfigured: true, supabase: mocks.client }));

const input = {
  tenantId: 'tenant',
  managerId: 'manager',
  requirementId: 'identity',
  file: new File(['synthetic'], 'test.pdf', { type: 'application/pdf' }),
};

describe('tenant document metadata permissions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.query.select.mockReturnValue(mocks.query);
    mocks.query.eq.mockReturnValue(mocks.query);
    mocks.query.update.mockReturnValue(mocks.query);
    mocks.query.maybeSingle.mockResolvedValue({ data: { manager_id: 'manager' }, error: null });
    mocks.client.auth.getUser.mockResolvedValue({ data: { user: { id: 'editor' } }, error: null });
    mocks.client.rpc.mockResolvedValue({ data: false, error: null });
  });

  it('denies shared editors before touching files, even with a supplied manager ID', async () => {
    await expect(uploadTenantDocument(input)).rejects.toMatchObject({ code: 'TENANT_DOC_WRITE_DENIED' });
    await expect(deleteTenantDocument(input)).rejects.toMatchObject({ code: 'TENANT_DOC_WRITE_DENIED' });
    expect(mocks.client.storage.from).not.toHaveBeenCalled();
    expect(mocks.query.update).not.toHaveBeenCalled();
  });

  it('reports a zero-row metadata update as a failed save', async () => {
    mocks.client.auth.getUser.mockResolvedValue({ data: { user: { id: 'manager' } }, error: null });
    mocks.storage.upload.mockResolvedValue({ error: null });
    mocks.query.maybeSingle
      .mockResolvedValueOnce({ data: { manager_id: 'manager' }, error: null })
      .mockResolvedValueOnce({ data: { notes: null }, error: null })
      .mockResolvedValueOnce({ data: { document_files: [] }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    await expect(uploadTenantDocument(input)).rejects.toMatchObject({ code: 'TENANT_DOC_WRITE_DENIED' });
  });
});
