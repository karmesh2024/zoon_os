/**
 * Mother Core browser-side mutation boundary.
 *
 * Privileged Mother Core mutations must be executed by authenticated,
 * server-side handlers that resolve the operator from Zoon Auth and verify
 * an authoritative Mother Core role. The legacy browser services do not
 * have that authority and must fail before touching Supabase.
 */
export function assertMotherCoreServerMutation(): never {
  throw new Error(
    'MOTHER_CORE_SERVER_AUTHORITY_REQUIRED: privileged Mother Core mutations are disabled in browser services until server-side operator authorization is implemented.'
  );
}

/**
 * Browser reads are also withheld until the Mother Core data exposure and
 * RLS policy boundary has been verified and moved behind an authorized API.
 */
export function assertMotherCoreServerRead(): never {
  throw new Error(
    'MOTHER_CORE_SERVER_AUTHORITY_REQUIRED: Mother Core browser reads are disabled until server-side operator authorization and data-scope enforcement are implemented.'
  );
}
