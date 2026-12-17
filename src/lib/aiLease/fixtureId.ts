import { listSyntheticFixtureIds } from './loadFixture';
const FIXTURE_ID_FROM_NAME = /(synthetic-lease-[a-z0-9-]+)/i;
export function resolveSyntheticFixtureId(fileName: string): string | null {
  const match = fileName.match(FIXTURE_ID_FROM_NAME);
  if (!match) return null;
  const id = match[1].toLowerCase();
  return listSyntheticFixtureIds().includes(id) ? id : null;
}
