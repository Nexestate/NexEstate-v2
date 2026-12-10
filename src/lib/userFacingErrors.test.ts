import { describe, expect, it } from 'vitest';
import { toUserFacingError } from './userFacingErrors';
import { ServiceError } from './services/serviceHelpers';

describe('toUserFacingError', () => {
  it('hides postgres not-null details', () => {
    const face = toUserFacingError(
      new Error('null value in column "created_by" of relation "properties" violates not-null constraint'),
      { savedPartially: true },
    );
    expect(face.message).toContain('הפרטים שהזנתם נשמרו');
    expect(face.message).not.toMatch(/created_by|violates/i);
    expect(face.retryable).toBe(true);
  });

  it('maps auth service errors', () => {
    const face = toUserFacingError(new ServiceError('יש להתחבר', 'AUTH'));
    expect(face.message).toContain('התחברות');
  });
});