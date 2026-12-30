import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { householdCommand, readHousehold, ApiError } from '../../../lib/household.mjs';

export const dynamic = 'force-dynamic';
const json = (data: unknown, status=200) => Response.json(data, {
  status, headers: {'Cache-Control':'no-store', 'Vary':'Cookie', 'X-Content-Type-Options':'nosniff'},
});

export async function GET() {
  try {
    const user = await getChatGPTUser();
    if (!user) return json({user:null, household:null});
    if (!env.DB) throw new Error('Database binding missing');
    return json({user:{id:user.userId,email:user.email,name:user.displayName}, household:await readHousehold(env.DB,user.userId)});
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get('origin');
    if (!origin || origin !== new URL(request.url).origin) return json({error:'Invalid request origin.'},403);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json({error:'JSON required.'},415);
    const user = await getChatGPTUser();
    if (!user) return json({error:'Sign in with ChatGPT first.'},401);
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > 2_100_000) return json({error:'List is too large.'},413);
    let command;
    try { command=JSON.parse(body); } catch { return json({error:'Invalid JSON.'},400); }
    if (!command || typeof command !== 'object') return json({error:'Invalid command.'},400);
    if (!env.DB) throw new Error('Database binding missing');
    return json(await householdCommand(env.DB,user.userId,command));
  } catch (error) { return failure(error); }
}

function failure(error: unknown) {
  if (error instanceof ApiError) return json({error:error.message},error.status);
  console.error('Household request failed', error);
  return json({error:'The shared list is temporarily unavailable. Your saved edits remain on this device.'},503);
}
