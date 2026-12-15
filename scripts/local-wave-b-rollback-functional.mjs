#!/usr/bin/env node
/**
 * Synthetic invite operations during rollback acceptance (local Supabase only).
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { assertLocalSupabaseTarget } from './lib/sql-target-guard.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_URL = 'http://127.0.0.1:54421';
const LOCAL_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const LOCAL_SERVICE =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const PASSWORD = 'LocalTest!2026Aa';

const phase = process.argv[2];
if (!phase || !['broken', 'restored'].includes(phase)) {
  console.error('Usage: local-wave-b-rollback-functional.mjs broken|restored');
  process.exit(1);
}

assertLocalSupabaseTarget({ apiUrl: LOCAL_URL, label: 'rollback-functional' });

const statePath = join(root, '.local-wave-b-rollback-state.json');
const tag = randomBytes(4).toString('hex');
const admin = createClient(LOCAL_URL, LOCAL_SERVICE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function createBroker(label) {
  const email = `rb-${label}-${tag}@test.local`;
  const anon = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
  const su = await anon.auth.signUp({
    email,
    password: PASSWORD,
    options: { data: { full_name: `RB ${label}`, role: 'broker' } },
  });
  if (su.error && !su.error.message.includes('already registered')) throw su.error;
  const si = await anon.auth.signInWithPassword({ email, password: PASSWORD });
  if (si.error) throw si.error;
  const id = si.data.user.id;
  await admin.from('profiles').upsert({ id, email, full_name: `RB ${label}`, role: 'broker' });
  return { id, client: anon };
}

async function tableCount(table) {
  const { count, error } = await admin.from(table).select('*', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

if (phase === 'broken') {
  const owner = await createBroker('own');
  const invitee = await createBroker('inv');
  await admin.from('broker_public_profiles').insert({
    user_id: invitee.id,
    slug: `rb-inv-${tag}`,
    trade_name: 'Invitee',
    is_published: true,
    published_at: new Date().toISOString(),
  });
  const membersBefore = await tableCount('agency_public_broker_members');
  const notifBefore = await tableCount('notifications');

  const { data: agency, error: aErr } = await admin
    .from('agency_public_profiles')
    .insert({
      owner_user_id: owner.id,
      slug: `rb-ag-${tag}`,
      agency_name: `RB ${tag}`,
      is_published: true,
      published_at: new Date().toISOString(),
    })
    .select('id')
    .single();
  if (aErr) throw aErr;

  const { error: invErr } = await owner.client.rpc('invite_agency_member', {
    p_agency_profile_id: agency.id,
    p_broker_slug: `rb-inv-${tag}`,
    p_role: 'agent',
  });

  const membersAfter = await tableCount('agency_public_broker_members');
  const notifAfter = await tableCount('notifications');

  if (invErr) {
    // Production-like enum: whole transaction rolls back.
    if (membersAfter !== membersBefore || notifAfter !== notifBefore) {
      console.error('FAIL failed invite must not persist rows', membersBefore, membersAfter, notifBefore, notifAfter);
      process.exit(1);
    }
  } else {
    // Local text column: invite succeeds but must enqueue agency_invite (invalid on production enum).
    const { data: lastN } = await admin
      .from('notifications')
      .select('type, user_id')
      .eq('user_id', invitee.id)
      .order('created_at', { ascending: false })
      .limit(1);
    if (lastN?.[0]?.type !== 'agency_invite') {
      console.error('FAIL broken RPC should enqueue agency_invite notification');
      process.exit(1);
    }
    if (membersAfter !== membersBefore + 1) {
      console.error('FAIL expected membership row on broken path (local text type)');
      process.exit(1);
    }
  }

  const fs = await import('node:fs');
  fs.writeFileSync(
    statePath,
    JSON.stringify({
      tag,
      agencyId: agency.id,
      ownerId: owner.id,
      inviteeId: invitee.id,
      membersBefore,
      notifBefore,
    }),
    'utf8',
  );
  console.log('PASS broken prod RPC — enum rollback or agency_invite enqueue verified');
  process.exit(0);
}

const state = JSON.parse(readFileSync(statePath, 'utf8'));

const ownerClient = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
await ownerClient.auth.signInWithPassword({
  email: `rb-own-${state.tag}@test.local`,
  password: PASSWORD,
});
const inviteeClient = createClient(LOCAL_URL, LOCAL_ANON, { auth: { persistSession: false } });
await inviteeClient.auth.signInWithPassword({
  email: `rb-inv-${state.tag}@test.local`,
  password: PASSWORD,
});

// Second broker for post-rollback invite (first may already be invited from broken phase).
const extra = await createBroker('extra');
await admin.from('broker_public_profiles').insert({
  user_id: extra.id,
  slug: `rb-extra-${state.tag}`,
  trade_name: 'Extra',
  is_published: true,
  published_at: new Date().toISOString(),
});

const { error: invOk } = await ownerClient.rpc('invite_agency_member', {
  p_agency_profile_id: state.agencyId,
  p_broker_slug: `rb-extra-${state.tag}`,
  p_role: 'agent',
});
if (invOk) {
  console.error('FAIL invite after rollback', invOk.message);
  process.exit(1);
}

const notifBeforeExtra = await tableCount('notifications');
const { data: newNotifs } = await admin
  .from('notifications')
  .select('type')
  .eq('user_id', extra.id)
  .gte('created_at', new Date(Date.now() - 60_000).toISOString());
if ((newNotifs ?? []).some((n) => n.type === 'agency_invite')) {
  console.error('FAIL rollback still sends agency_invite notifications');
  process.exit(1);
}
void notifBeforeExtra;

const extraClient = extra.client;
const { error: accErr } = await extraClient.rpc('respond_agency_invite', {
  p_agency_profile_id: state.agencyId,
  p_accept: true,
  p_display_on_profile: true,
});
if (accErr) {
  console.error('FAIL accept invite', accErr.message);
  process.exit(1);
}

const { data: ownerNotifs } = await ownerClient.from('notifications').select('id');
const { data: inviteeNotifs } = await inviteeClient.from('notifications').select('id, user_id');
if ((ownerNotifs ?? []).some((n) => (inviteeNotifs ?? []).find((x) => x.id === n.id))) {
  console.error('FAIL notification leakage across accounts');
  process.exit(1);
}

const membersNow = await tableCount('agency_public_broker_members');
  const notifNow = await tableCount('notifications');
if (membersNow < state.membersBefore + 2) {
  console.error('FAIL expected membership rows after broken + rollback invites');
  process.exit(1);
}
if (notifNow < state.notifBefore) {
  console.error('FAIL rollback deleted notifications');
  process.exit(1);
}

console.log('PASS restored invite + accept; isolation; no row deletion');
process.exit(0);